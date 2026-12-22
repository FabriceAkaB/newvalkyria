import { randomBytes } from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import { fundProject, normalizeIdeas, TOURNAMENTS_IDEA, TRIP_PROJECT, type FundIdea, type FundProject } from "@/lib/fundraising";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { byDue, type TeamTaskStatus } from "@/lib/team-tasks-core";
import { computeTrip } from "@/lib/trip-plan";
import { getTrip } from "@/lib/trip-plan-repo";

/** Suivis de Christine (elle, 22 déc. 2026 : « j'aime bien avoir une liste de tâches sur le site pour faire mes suivis ») :
 *  les mêmes tâches confiées (`team_tasks`), avec un fil de nouvelles datées. JP les lit, sans courriel à chaque nouvelle. */

const db = () => getSupabaseAdminClient() as any;
export const FOLLOW_UP_NAME = "Christine";
const MAIL = "Christinedurand.2@hotmail.com";
const COLS = "id, title, details, due, status, notes, assignee, done_at, created_at";

export interface FollowNote {
  at: string;
  by: string;
  text: string;
}
export interface FollowUp {
  id: string;
  title: string;
  details: string | null;
  due: string | null;
  status: TeamTaskStatus;
  notes: FollowNote[];
  doneAt: string | null;
}

const norm = (r: any): FollowUp => ({ id: r.id, title: r.title, details: r.details, due: r.due ? String(r.due).slice(0, 10) : null, status: r.status, notes: Array.isArray(r.notes) ? r.notes : [], doneAt: r.done_at });

export async function getFollowUps(): Promise<{ open: FollowUp[]; done: FollowUp[] }> {
  const { data, error } = await db().from("team_tasks").select(COLS).eq("club_id", CLUB_ID).ilike("assignee", `${FOLLOW_UP_NAME}%`).in("status", ["a_faire", "en_cours", "fait"]).order("created_at", { ascending: false }).limit(300);
  if (error) throw new Error(error.message);
  const all = ((data ?? []) as any[]).map(norm);
  return { open: all.filter((t) => t.status !== "fait").sort(byDue), done: all.filter((t) => t.status === "fait").sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt))).slice(0, 15) };
}

/** Seulement une tâche de Christine : la gérante ne peut pas toucher à celles de JP ou d'un éducateur. */
async function own(id: string): Promise<FollowUp> {
  const { data } = await db().from("team_tasks").select(COLS).eq("club_id", CLUB_ID).eq("id", id).ilike("assignee", `${FOLLOW_UP_NAME}%`).maybeSingle();
  if (!data || data.status === "abandonne") throw new Error("Ce suivi n'existe plus : recharge la page.");
  return norm(data);
}

/** Aucun courriel ici : le suivi paraît dans sa liste et dans Aujourd'hui, et le rappel de la veille part comme d'habitude. */
export async function addFollowUp(input: { title: string; details?: string | null; due?: string | null; by: string; ref?: string | null }): Promise<string | null> {
  if (input.ref) {
    const { data: had } = await db().from("team_tasks").select("id").eq("club_id", CLUB_ID).eq("ref", input.ref).limit(1);
    if (had?.length) return null;
  }
  const { data, error } = await db()
    .from("team_tasks")
    .insert({ club_id: CLUB_ID, title: input.title, details: input.details || null, due: input.due || null, assignee: FOLLOW_UP_NAME, assignee_email: MAIL, created_by: input.by, token: randomBytes(15).toString("base64url"), ref: input.ref ?? null })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function updateFollowUp(id: string, x: { note?: string; due?: string | null; done?: boolean; by: string }): Promise<void> {
  const t = await own(id);
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  if (x.note) patch.notes = [{ at: now, by: x.by, text: x.note }, ...t.notes].slice(0, 100);
  if (x.due !== undefined) Object.assign(patch, { due: x.due, reminded_at: null });
  if (x.done !== undefined) Object.assign(patch, x.done ? { status: "fait", done_at: now } : { status: "a_faire", done_at: null });
  else if (x.note && t.status === "a_faire") patch.status = "en_cours";
  const { error } = await db().from("team_tasks").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

const IDEAS = "financement_idees";
export async function getFundIdeas(): Promise<FundIdea[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", IDEAS).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeIdeas(data?.value ? (typeof data.value === "string" ? JSON.parse(data.value) : data.value) : []);
}

/** Les idées et le voyage qu'elles paient. Le montant des tournois vient du plan du voyage, jamais recopié. */
export async function getFunding(): Promise<{ ideas: FundIdea[]; trip: FundProject }> {
  const [ideas, trip] = await Promise.all([getFundIdeas(), getTrip()]);
  const c = trip ? computeTrip(trip.plan) : null;
  const linked = c?.girls ? ideas.map((x) => (x.id === TOURNAMENTS_IDEA ? { ...x, girls: c.girls, perGirlCents: Math.max(0, Math.round(c.tournamentsCents / c.girls)), costCents: 0 } : x)) : ideas;
  return { ideas: linked, trip: fundProject(TRIP_PROJECT, linked, c?.girls ?? 0) };
}

async function writeIdeas(next: FundIdea[]): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: IDEAS, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function addGift(ideaId: string, g: { cents: number; on: string; note: string; by: string }): Promise<void> {
  const all = await getFundIdeas();
  if (!all.some((x) => x.id === ideaId)) throw new Error("Cette idée n'existe plus : recharge la page.");
  await writeIdeas(all.map((x) => (x.id === ideaId ? { ...x, gifts: [{ id: randomBytes(6).toString("hex"), ...g }, ...x.gifts] } : x)));
}

export async function removeGift(ideaId: string, giftId: string): Promise<void> {
  await writeIdeas((await getFundIdeas()).map((x) => (x.id === ideaId ? { ...x, gifts: x.gifts.filter((g) => g.id !== giftId) } : x)));
}

/** Une idée à la fois : JP et Christine peuvent écrire en même temps sans s'effacer. L'argent ramassé ne passe que par
 *  `addGift` et `removeGift` : une page ouverte depuis longtemps ne peut pas l'effacer. */
export async function saveFundIdea(raw: unknown): Promise<void> {
  const [idea] = normalizeIdeas([raw]);
  if (!idea) throw new Error("Donne un nom à l'idée.");
  const all = await getFundIdeas();
  const next = all.some((x) => x.id === idea.id) ? all.map((x) => (x.id === idea.id ? { ...idea, gifts: x.gifts } : x)) : [...all, { ...idea, gifts: [] }];
  await writeIdeas(next);
}

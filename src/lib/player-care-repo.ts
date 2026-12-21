import { CLUB_ID } from "@/lib/club";
import { loadRosterSources, toRosterPlayer } from "@/lib/coach-portal-repo";
import { careWindow, cleanText, type CareEntry, type CareUpdate } from "@/lib/player-care";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Table coach_player_care : une fille, un coach de référence par saison. Lu par toute l'équipe, écrit par son coach. */

const db = () => getSupabaseAdminClient() as any;
const COLS = "id, coach_id, registration_id, goals, wants_to_work, would_like, my_plan, updates, updated_at, coach:coaches(first_name)";

export type CareRow = CareEntry & { updatedAt: string };

const map = (r: any): CareRow => ({
  id: r.id,
  coachId: r.coach_id,
  coachName: r.coach?.first_name ?? "Coach",
  registrationId: r.registration_id,
  goals: r.goals ?? "",
  wantsToWork: r.wants_to_work ?? "",
  wouldLike: r.would_like ?? "",
  myPlan: r.my_plan ?? "",
  updates: Array.isArray(r.updates) ? (r.updates as CareUpdate[]) : [],
  updatedAt: r.updated_at
});

export async function listCare(seasonId: string = SEASON_DB_ID): Promise<CareRow[]> {
  const { data, error } = await db().from("coach_player_care").select(COLS).eq("club_id", CLUB_ID).eq("season_id", seasonId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map(map);
}

export async function getCareFor(registrationId: string): Promise<CareRow | null> {
  const { data, error } = await db().from("coach_player_care").select(COLS).eq("club_id", CLUB_ID).eq("registration_id", registrationId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? map(data) : null;
}

export interface CareGirl {
  registrationId: string;
  name: string;
  group: string;
  photoUrl: string | null;
}

export async function getCareBoard(today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })) {
  const [entries, { regs }, { data: season }] = await Promise.all([listCare(), loadRosterSources(), db().from("seasons").select("starts_on").eq("id", SEASON_DB_ID).maybeSingle()]);
  const girls: CareGirl[] = regs
    .filter((r) => ["paid", "confirmed"].includes(r.status) && !r.is_trial)
    .map(toRosterPlayer)
    .map((p) => ({ registrationId: p.registrationId, name: `${p.firstName} ${p.lastName}`.trim(), group: p.birthYear ?? "", photoUrl: p.photoUrl }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return { today, entries, girls, window: careWindow(today, season?.starts_on ? String(season.starts_on).slice(0, 10) : null) };
}

/** Prendre une fille en charge. Déjà suivie par quelqu'un d'autre : refusé, en disant par qui. */
export async function takeCare(coachId: string, registrationId: string): Promise<void> {
  const { girls, entries } = await getCareBoard();
  if (!girls.some((g) => g.registrationId === registrationId)) throw new Error("Cette fille n'est pas dans la saison en cours.");
  const taken = entries.find((e) => e.registrationId === registrationId);
  if (taken) {
    if (taken.coachId === coachId) return;
    throw new Error(`${taken.coachName} la suit déjà.`);
  }
  const { error } = await db().from("coach_player_care").insert({ club_id: CLUB_ID, season_id: SEASON_DB_ID, coach_id: coachId, registration_id: registrationId });
  if (error) throw new Error(error.code === "23505" ? "Un autre coach vient de la prendre en charge." : error.message);
}

export async function saveCare(coachId: string, id: string, input: Record<string, unknown>): Promise<void> {
  const patch = { goals: cleanText(input.goals), wants_to_work: cleanText(input.wantsToWork), would_like: cleanText(input.wouldLike), my_plan: cleanText(input.myPlan), updated_at: new Date().toISOString() };
  const { data, error } = await db().from("coach_player_care").update(patch).eq("id", id).eq("coach_id", coachId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Seul son coach de référence peut écrire ici.");
}

export async function addCareUpdate(coachId: string, id: string, text: string): Promise<void> {
  const clean = cleanText(text);
  if (!clean) throw new Error("Écris quelques mots.");
  const { data, error } = await db().from("coach_player_care").select("updates").eq("id", id).eq("coach_id", coachId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Seul son coach de référence peut écrire ici.");
  const now = new Date().toISOString();
  const { error: e2 } = await db().from("coach_player_care").update({ updates: [...(data.updates ?? []), { at: now, text: clean }], updated_at: now }).eq("id", id);
  if (e2) throw new Error(e2.message);
}

/** Rendre une fille disponible : seulement tant que rien n'est écrit, pour ne jamais perdre des notes. */
export async function releaseCare(coachId: string, id: string): Promise<void> {
  const { data, error } = await db().from("coach_player_care").select(COLS).eq("id", id).eq("coach_id", coachId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return;
  const c = map(data);
  if (c.goals || c.wantsToWork || c.wouldLike || c.myPlan || c.updates.length) throw new Error("Tu as déjà des notes sur elle : parles-en à JP pour changer de coach.");
  const { error: e2 } = await db().from("coach_player_care").delete().eq("id", id);
  if (e2) throw new Error(e2.message);
}

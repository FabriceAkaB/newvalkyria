import { randomBytes } from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import { normalizeTournament, publicView, resolve, type PublicView, type Score, type Side, type Tournament } from "@/lib/hosted-tournament";
import { getLogoFinder } from "@/lib/club-logos";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Les tournois qu'on organise, côté base. Règles : hosted-tournament.ts. */

const db = () => getSupabaseAdminClient() as any;
const token = () => randomBytes(12).toString("hex");
export class TournamentConflict extends Error {}

export interface TournamentRecord {
  id: string;
  rev: number;
  token: string;
  scoreToken: string;
  t: Tournament;
  scores: Score[];
}
const toScore = (r: any): Score => ({ matchId: r.match_id, a: r.a, b: r.b, pa: r.pa ?? null, pb: r.pb ?? null, done: r.done === true });
async function scoresOf(id: string): Promise<Score[]> {
  const { data, error } = await db().from("hosted_tournament_scores").select("*").eq("tournament_id", id);
  if (error) throw new Error(error.message);
  return (data as any[]).map(toScore);
}
const toRecord = async (r: any): Promise<TournamentRecord> => ({ id: r.id, rev: r.rev, token: r.token, scoreToken: r.score_token, t: normalizeTournament(r.data), scores: await scoresOf(r.id) });

export async function listHosted(): Promise<{ id: string; t: Tournament; scored: number }[]> {
  const [{ data, error }, { data: s, error: e2 }] = await Promise.all([db().from("hosted_tournaments").select("id, data").eq("club_id", CLUB_ID).limit(200), db().from("hosted_tournament_scores").select("tournament_id").eq("done", true).limit(5000)]);
  if (error || e2) throw new Error((error ?? e2).message);
  return (data as any[]).map((r) => ({ id: r.id, t: normalizeTournament(r.data), scored: (s as any[]).filter((x) => x.tournament_id === r.id).length })).sort((a, b) => b.t.date.localeCompare(a.t.date));
}
export async function getHosted(id: string): Promise<TournamentRecord | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("hosted_tournaments").select("*").eq("id", id).eq("club_id", CLUB_ID).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRecord(data) : null;
}
async function byToken(column: "token" | "score_token", value: string): Promise<TournamentRecord | null> {
  if (!/^[0-9a-f]{24}$/.test(value)) return null;
  const { data, error } = await db().from("hosted_tournaments").select("*").eq(column, value).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRecord(data) : null;
}

/** Un nouveau tournoi, ou une copie : mêmes catégories, terrains, prix et coûts, sans équipes ni horaire. */
export async function createHosted(i: { name: string; date: string; place: string }, from: string | null): Promise<string> {
  const model = from ? (await getHosted(from))?.t : null;
  const base = model ?? normalizeTournament({ categories: [{ id: "c1", name: "Filles 2016-2017", years: "2016-2017", size: 7, finish: "demi" }, { id: "c2", name: "Filles 2014-2015", years: "2014-2015", size: 7, finish: "demi" }], fields: ["Terrain 1", "Terrain 2"] });
  const data: Tournament = { ...base, name: i.name, date: i.date, place: i.place || base.place, teams: [], volunteers: [], matches: [], scheduledFor: "", open: false };
  const { data: row, error } = await db().from("hosted_tournaments").insert({ club_id: CLUB_ID, data: normalizeTournament(data), token: token(), score_token: token() }).select("id").single();
  if (error) throw new Error(error.message);
  return row.id;
}
const pair = (a: Side, b: Side) => JSON.stringify([a, b]);
/** Enregistre tout le tournoi. Quelqu'un d'autre a écrit entre-temps, ou un score existe pour un match changé : refusé. */
export async function saveHosted(id: string, rev: number, raw: unknown, clearScores: boolean): Promise<{ rev: number }> {
  const now = await getHosted(id);
  if (!now) throw new Error("Ce tournoi n'existe plus.");
  if (now.rev !== rev) throw new TournamentConflict("Quelqu'un d'autre a modifié ce tournoi. Recharge la page.");
  const next = normalizeTournament(raw);
  const byId = new Map(next.matches.map((m) => [m.id, pair(m.a, m.b)]));
  const lost = now.scores.filter((s) => byId.get(s.matchId) !== pair(...(((m) => [m?.a ?? { team: "" }, m?.b ?? { team: "" }]) as (m: Tournament["matches"][number] | undefined) => [Side, Side])(now.t.matches.find((m) => m.id === s.matchId))));
  if (lost.length && !clearScores) throw new Error("Des scores sont déjà entrés pour ces matchs. Refaire l'horaire les efface.");
  const { data, error } = await db().from("hosted_tournaments").update({ data: next, rev: rev + 1, updated_at: new Date().toISOString() }).eq("id", id).eq("rev", rev).select("rev").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new TournamentConflict("Quelqu'un d'autre a modifié ce tournoi. Recharge la page.");
  if (lost.length) await db().from("hosted_tournament_scores").delete().eq("tournament_id", id).in("match_id", lost.map((s) => s.matchId));
  return { rev: data.rev };
}
export async function deleteHosted(id: string): Promise<void> {
  const { error } = await db().from("hosted_tournaments").delete().eq("id", id).eq("club_id", CLUB_ID);
  if (error) throw new Error(error.message);
}

/** Un score, entré par l'admin ou par une table. Les deux équipes doivent être connues. */
export async function putScore(rec: TournamentRecord, matchId: string, s: Omit<Score, "matchId"> | null, by: string): Promise<void> {
  const m = rec.t.matches.find((x) => x.id === matchId);
  if (!m) throw new Error("Ce match n'est plus à l'horaire.");
  if (!s) {
    const { error } = await db().from("hosted_tournament_scores").delete().eq("tournament_id", rec.id).eq("match_id", matchId);
    if (error) throw new Error(error.message);
    return;
  }
  const scores = new Map(rec.scores.map((x) => [x.matchId, x]));
  if (!resolve(rec.t, m.categoryId, m.a, scores) || !resolve(rec.t, m.categoryId, m.b, scores)) throw new Error("On ne sait pas encore qui joue ce match : finis les matchs d'avant.");
  if (s.done && m.phase !== "poule" && s.a === s.b && (s.pa === null || s.pb === null || s.pa === s.pb)) throw new Error("Égalité : entre les tirs au but.");
  const { error } = await db().from("hosted_tournament_scores").upsert({ tournament_id: rec.id, match_id: matchId, a: s.a, b: s.b, pa: m.phase === "poule" ? null : s.pa, pb: m.phase === "poule" ? null : s.pb, done: s.done, written_by: by.slice(0, 60), updated_at: new Date().toISOString() }, { onConflict: "tournament_id,match_id" });
  if (error) throw new Error(error.message);
}

/** Le blason de chaque équipe, retrouvé par le nom de son club (même carnet que les matchs). */
async function view(r: TournamentRecord): Promise<PublicView> {
  const logoOf = await getLogoFinder().catch(() => () => null);
  return publicView(r.t, r.scores, logoOf);
}
/** La page des parents : seulement si JP l'a ouverte (ou si c'est lui qui regarde). */
export async function getFollow(value: string, admin: boolean): Promise<PublicView | null> {
  const r = await byToken("token", value);
  return r && (r.t.open || admin) ? view(r) : null;
}
/** Le pointage des tables : ouvert la veille, le jour même et le lendemain, sauf pour JP et Christine. */
export async function getScoring(value: string, admin: boolean): Promise<{ rec: TournamentRecord; view: PublicView; openNow: boolean } | null> {
  const r = await byToken("score_token", value);
  if (!r) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const gap = r.t.date ? Math.abs(Date.parse(r.t.date) - Date.parse(today)) / 86_400_000 : 99;
  return { rec: r, view: await view(r), openNow: admin || gap <= 1 };
}

export interface KnownClub {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  years: number[];
  girls: boolean;
  blocked: boolean;
  key: string;
  logo: string | null;
}
/** Le carnet des clubs : tout club qu'on connaît est une équipe possible. */
export async function knownClubs(): Promise<KnownClub[]> {
  const { getClubs } = await import("@/lib/match-opponents-repo");
  return (await getClubs()).filter((c) => !c.archived && !c.name.startsWith("DÉMO")).map((c) => ({
    name: c.name, contactName: c.contact.name, email: c.contact.email, phone: c.contact.phone,
    years: [...new Set(c.teams.filter((x) => x.team_gender !== "garcons").flatMap((x) => (x.team_birth_year ? Array.from({ length: Math.min(4, Math.max(1, (x.team_birth_year_to ?? x.team_birth_year) - x.team_birth_year + 1)) }, (_, i) => x.team_birth_year! + i) : [])))],
    girls: c.teams.some((x) => x.team_gender !== "garcons"), blocked: c.status === "ne-plus-inviter", key: c.key, logo: c.logo
  }));
}
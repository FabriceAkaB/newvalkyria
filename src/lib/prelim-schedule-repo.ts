import { randomUUID } from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import { getLogoFinder } from "@/lib/club-logos";
import { projectIsLive } from "@/lib/launch-calculator";
import { projectsForSeason } from "@/lib/launch-clients";
import { listScenarios, patchScenario } from "@/lib/launch-scenarios-repo";
import { minutesOf } from "@/lib/launch-schedule";
import { clubName, CLUBS, TIER_LABEL, type ClubGirl, type TeamWeek, type Tier } from "@/lib/player-clubs";
import { getClubWeeks, getEveryGirl } from "@/lib/player-clubs-repo";
import type { PlayProgram } from "@/lib/prelim-play";
import { cleanSlabs, programFor, readSchedules, type SeasonSchedules, type Slab, type Version } from "@/lib/prelim-schedule";
import { girlKey, NOTED_KEY, readNoted } from "@/lib/return-intents";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Horaire préliminaire d'une saison à venir : nos filles d'aujourd'hui, les soirs de leurs clubs, les votes des parents,
 *  et les versions gardées (`app_settings` « horaire_preliminaire:<saison> »). */

const db = () => getSupabaseAdminClient() as any;
const keyOf = (season: string) => `horaire_preliminaire:${season}`;
const SHIELDS = "ecussons_clubs";
/** Groupe (ou club) choisi à la main pour une fille ; il passe avant le calcul, et il vaut pour toutes les saisons. */
const PICKS = "horaire_rangement_filles";

async function setting(key: string): Promise<unknown> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  try {
    return typeof data?.value === "string" ? JSON.parse(data.value) : (data?.value ?? null);
  } catch {
    return null;
  }
}
async function store(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

/** Les plages d'été choisies par chaque famille dans le sondage du bulletin (la réponse la plus récente). */
async function votesByEmail(): Promise<{ votes: Map<string, string[]>; answered: Set<string> }> {
  const [{ data: answers, error }, { data: invites, error: e2 }] = await Promise.all([
    db().from("survey_responses").select("invite_id, answers, created_at").or("answers->ete_plage.not.is.null,answers->retour.not.is.null").order("created_at").limit(5000),
    db().from("survey_invites").select("id, parent_email").limit(20000)
  ]);
  if (error || e2) throw new Error((error ?? e2).message);
  const email = new Map(((invites ?? []) as any[]).map((i) => [i.id, String(i.parent_email ?? "").trim().toLowerCase()]));
  const out = new Map<string, string[]>();
  const answered = new Set<string>();
  for (const a of (answers ?? []) as any[]) {
    const mail = email.get(a.invite_id);
    if (mail) answered.add(mail);
    if (mail && Array.isArray(a.answers?.ete_plage)) out.set(mail, a.answers.ete_plage.map(String));
  }
  return { votes: out, answered };
}

/** Écusson de chaque club : celui du carnet, sinon celui rangé pour l'horaire ; absent = initiales. */
export async function getShields(clubs: string[]): Promise<Record<string, string>> {
  const [find, raw] = await Promise.all([getLogoFinder(), setting(SHIELDS)]);
  const own = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(clubs.flatMap((c) => {
    const url = own[c] ?? find(c);
    return typeof url === "string" && url.startsWith("https://") ? [[c, url]] : [];
  }));
}

export type PrelimProgram = PlayProgram;
export interface PrelimBoard {
  season: string;
  girls: ClubGirl[];
  weeks: Record<string, TeamWeek>;
  shields: Record<string, string>;
  programs: PrelimProgram[];
  schedules: SeasonSchedules;
}

/** `withMoney` : prix et coûts des fiches, pour JP seulement. */
export async function getPrelimBoard(season: string, withMoney = false): Promise<PrelimBoard> {
  const seasonId = await getActiveSeasonId();
  const [girls, weeks, scenarios, schedules, { votes, answered }, picks, noted] = await Promise.all([getEveryGirl(seasonId), getClubWeeks(), listScenarios(), setting(keyOf(season)), votesByEmail(), setting(PICKS), setting(NOTED_KEY)]);
  const chosen = (picks && typeof picks === "object" ? picks : {}) as Record<string, { tier?: Tier; club?: string }>;
  // Une réponse de vive voix notée par JP compte autant qu'un sondage ; une ancienne qui a dit non n'est plus à ramener.
  const said = new Map(readNoted(noted).filter((x) => x.project === projectsForSeason(season)[0]).map((x) => [x.key, x.bucket]));
  // Les courriels servent à relier les votes ; ils ne partent jamais au navigateur.
  const withVotes: ClubGirl[] = girls.filter((g) => !(g.link && said.get(girlKey(g.name)) === "non")).map(({ emails, ...g }) => {
    const p = chosen[g.playerId];
    return { ...g, answered: emails.some((e) => answered.has(e)) || said.has(girlKey(g.name)), votes: emails.map((e) => votes.get(e)).find(Boolean), club: clubName(p?.club) ?? g.club, ...(p?.tier && p.tier in TIER_LABEL ? { tier: p.tier } : {}) };
  });
  const clubs = [...new Set([...CLUBS, ...withVotes.flatMap((g) => (g.club ? [g.club] : []))])];
  return {
    season,
    girls: withVotes,
    weeks,
    shields: await getShields(clubs),
    programs: scenarios.filter((s) => s.inputs.season === season && s.inputs.format !== "camp" && projectIsLive(s.inputs)).map((s) => ({ id: s.id, name: s.name, capacity: s.inputs.capacity, ...(withMoney ? { money: { priceCents: s.inputs.priceCents, sessions: s.inputs.sessions, fieldHourlyCents: s.inputs.fieldHourlyCents, coachHourlyCents: s.inputs.coachLines.reduce((n, c) => n + c.hourlyCents, 0) || s.inputs.coachCount * s.inputs.coachHourlyCents } } : {}) })),
    schedules: readSchedules(schedules)
  };
}

export async function saveVersion(season: string, input: { id?: unknown; name?: unknown; slabs?: unknown }): Promise<{ schedules: SeasonSchedules; id: string }> {
  const slabs = cleanSlabs(input.slabs);
  if (!slabs.length) throw new Error("Cet horaire est vide.");
  const all = readSchedules(await setting(keyOf(season)));
  const old = all.versions.find((v) => v.id === input.id);
  const v: Version = { id: old?.id ?? randomUUID(), name: (typeof input.name === "string" && input.name.trim().slice(0, 60)) || old?.name || "Mon horaire", slabs, updatedAt: new Date().toISOString() };
  if (!old && all.versions.length >= 12) throw new Error("Il y a déjà 12 horaires gardés : efface-en un d'abord.");
  const schedules = { ...all, versions: old ? all.versions.map((x) => (x.id === v.id ? v : x)) : [...all.versions, v] };
  await store(keyOf(season), schedules);
  return { schedules, id: v.id };
}

export async function chooseVersion(season: string, id: string | null): Promise<SeasonSchedules> {
  const all = readSchedules(await setting(keyOf(season)));
  if (id && !all.versions.some((v) => v.id === id)) throw new Error("Horaire introuvable. Recharge la page.");
  const schedules = { ...all, chosen: id };
  await store(keyOf(season), schedules);
  return schedules;
}

export async function deleteVersion(season: string, id: string): Promise<SeasonSchedules> {
  const all = readSchedules(await setting(keyOf(season)));
  const schedules = { ...all, versions: all.versions.filter((v) => v.id !== id), chosen: all.chosen === id ? null : all.chosen };
  await store(keyOf(season), schedules);
  return schedules;
}

/** Places voulues et maximum d'un lieu ; un champ vide revient au point de départ. */
export async function savePlace(season: string, place: string, raw: unknown): Promise<SeasonSchedules> {
  const name = place.trim().slice(0, 60);
  if (!name) throw new Error("Lieu inconnu.");
  const all = readSchedules(await setting(keyOf(season)));
  const schedules = readSchedules({ ...all, places: { ...all.places, [name]: raw } });
  await store(keyOf(season), schedules);
  return schedules;
}

/** Met les jours, les heures et le lieu de l'horaire retenu dans les programmes du lancement ; rien d'autre ne change. */
export async function applyToPrograms(season: string): Promise<{ name: string; slabs: Slab[] }[]> {
  const all = readSchedules(await setting(keyOf(season)));
  const chosen = all.versions.find((v) => v.id === all.chosen);
  if (!chosen) throw new Error("Choisis d'abord un horaire.");
  const programs = (await listScenarios()).filter((s) => s.inputs.season === season && s.inputs.format !== "camp" && projectIsLive(s.inputs));
  const done: { name: string; slabs: Slab[] }[] = [];
  for (const p of programs) {
    const slabs = chosen.slabs.filter((s) => programFor(s, programs) === p.id);
    if (!slabs.length) continue;
    const start = slabs.map((s) => s.start).sort()[0];
    const end = slabs.map((s) => s.end).sort((a, b) => minutesOf(a)! - minutesOf(b)!).at(-1)!;
    await patchScenario(p.id, { inputs: { ...p.inputs, days: [...new Set(slabs.map((s) => s.day + 1))].sort(), startTime: start, endTime: end, location: [...new Set(slabs.map((s) => s.place))].join(" et ") } });
    done.push({ name: p.name, slabs });
  }
  if (!done.length) throw new Error("Aucun programme du lancement ne correspond à cet horaire.");
  return done;
}

/** Change une fille de groupe ; `null` = revenir au calcul. */
export async function setGirlTier(playerId: string, tier: unknown): Promise<void> {
  if (!/^[\w:-]{1,120}$/.test(playerId) || (tier !== null && !(typeof tier === "string" && tier in TIER_LABEL))) throw new Error("Groupe inconnu.");
  const raw = await setting(PICKS);
  const all = { ...((raw && typeof raw === "object" ? raw : {}) as Record<string, { tier?: string; club?: string }>) };
  const { tier: _old, ...rest } = all[playerId] ?? {};
  if (tier) all[playerId] = { ...rest, tier: tier as string };
  else if (rest.club) all[playerId] = rest;
  else delete all[playerId];
  await store(PICKS, all);
}

import { createHash } from "node:crypto";

import { getActivity } from "@/lib/coaches-repo";
import { cleanCriteria, scoreOn10 } from "@/lib/match-evaluation";
import { bulletinMatches, formationSlots, minuteSegments, parseGameState, summarizeGame, type BulletinMatch, type GameState, type GameSummary } from "@/lib/match-game";
import { getConvocations, getMatchEvaluations, getMatchRoster, getRosterPlayersByIds, saveMatchEvaluation, setConvocation } from "@/lib/match-repo";
import { signedPhotoUrl } from "@/lib/player-photos";
import { createActivityFor, todayIso } from "@/lib/practices-repo";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le match du jour sur la borne (JP, 29 nov. 2026) : « Gestion du match » (temps de jeu, match-game.ts) et
 *  « Évaluation du match » (fiche en 10 points, match-evaluation.ts), avec le même code de borne.
 *  Le match vient de MonClubSportif (`mcs_events` de type Match d'une équipe de match) ; son activité du site est
 *  trouvée ou créée (la même que le robot retrouve le soir pour les convocations). La partie et son sommaire vivent
 *  dans `match_details.game` / `game_summary` ; à la fin, le temps de jeu va aussi dans `match_playtime_segments`. */

function db() {
  return getSupabaseAdminClient() as any;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const nice = (s: string) => s.trim().toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());

const mcsExpectedOf = (activity: unknown): string[] => {
  const v = (activity as { mcs_expected?: unknown } | null)?.mcs_expected;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};

export interface KioskMatch {
  activityId: string;
  date: string;
  start: string;
  end: string | null;
  location: string;
  team: string;
  opponent: string | null;
}

/** L'activité du site d'un match MonClubSportif : même jour, à 15 min près, de type Match ou Tournoi. */
async function matchActivityFor(e: { date: string; start: string; end: string | null; location: string; team: string; opponent: string | null }): Promise<string> {
  const { data } = await db().from("coach_activities").select("id, start_time, activity_type, title, category, organization").eq("activity_date", e.date).in("activity_type", ["Match", "Tournoi"]);
  const hits = ((data ?? []) as any[]).filter((a) => !a.organization && Math.abs(toMin(String(a.start_time)) - toMin(e.start)) <= 15);
  const hit = hits.find((a) => String(a.category ?? a.title ?? "").includes(e.team)) ?? hits[0];
  const id = hit ? (hit.id as string) : await createActivityFor({ date: e.date, start: e.start, end: e.end, location: e.location, group: e.team, type: "Match" });
  const { data: details } = await db().from("match_details").select("activity_id").eq("activity_id", id).maybeSingle();
  if (!details) await db().from("match_details").insert({ activity_id: id, opponent_name: e.opponent || "Adversaire", home_away: "home" });
  return id;
}

/** Les matchs de nos équipes aujourd'hui (MonClubSportif fait foi), chacun avec son activité du site. */
export async function getKioskMatches(date = todayIso()): Promise<KioskMatch[]> {
  const { data } = await db()
    .from("mcs_events")
    .select("event_date, start_time, end_time, location, type, opponent, title, team:mcs_teams(name, kind)")
    .eq("event_date", date)
    .in("type", ["Match", "Tournoi"])
    .order("start_time");
  const out: KioskMatch[] = [];
  for (const e of (data ?? []) as any[]) {
    if (!e.team?.name || /annul/i.test(String(e.title ?? ""))) continue;
    const m = { date, start: String(e.start_time).slice(0, 5), end: e.end_time ? String(e.end_time).slice(0, 5) : null, location: String(e.location ?? ""), team: String(e.team.name), opponent: e.opponent ?? null };
    const activityId = await matchActivityFor(m).catch(() => null);
    if (activityId && !out.some((x) => x.activityId === activityId)) out.push({ activityId, ...m });
  }
  return out;
}

export interface KioskMatchPlayer {
  id: string;
  firstName: string;
  lastName: string;
  /** Prénom affiché (initiale du nom si deux filles ont le même prénom). */
  name: string;
  photo: string | null;
  /** Empreinte de la photo du dossier : change quand on ajoute ou remplace la photo dans le site. */
  photoKey: string | null;
  convocation: string | null;
  /** Assignée au match dans MonClubSportif (MCS fait foi pour qui est au match). */
  inMcs: boolean;
}

export interface KioskMatchCoach {
  id: string;
  name: string;
  role: string | null;
}

export interface KioskMatchContext {
  activityId: string;
  title: string;
  team: string;
  opponent: string | null;
  when: string;
  location: string;
  players: KioskMatchPlayer[];
  /** MonClubSportif a été lu pour ce match (sinon : toute l'équipe, à cocher à la main). */
  mcsRead: boolean;
  coaches: KioskMatchCoach[];
  /** Les fiches déjà enregistrées, par éducateur puis par joueuse. */
  evaluations: Record<string, Record<string, { positionCode: string | null; criteria: Record<string, number>; strengths: string; toImprove: string; comment: string }>>;
  game: GameState | null;
  summary: GameSummary | null;
}

/** Les éducateurs qui peuvent évaluer : ceux du match, puis ceux des pratiques du jour, puis JP ; sinon toute l'équipe active. */
async function matchCoaches(activityId: string, date: string): Promise<KioskMatchCoach[]> {
  const [{ data: acts }, { data: admin }] = await Promise.all([
    db().from("coach_activities").select("id").eq("activity_date", date).is("organization", null),
    db().from("app_settings").select("value").eq("key", "coach_admin_id").maybeSingle()
  ]);
  const ids = [...new Set([activityId, ...((acts ?? []) as any[]).map((a) => a.id as string)])];
  const { data: asg } = await db().from("coach_assignments").select("coach_id, activity_id, status").in("activity_id", ids);
  const order = new Map<string, number>();
  for (const a of (asg ?? []) as any[]) if (a.status !== "absent") order.set(a.coach_id, Math.min(order.get(a.coach_id) ?? 9, a.activity_id === activityId ? 0 : 1));
  const adminId = typeof admin?.value === "string" ? admin.value : null;
  if (adminId && !order.has(adminId)) order.set(adminId, 2);
  const { data: coaches } = await db().from("coaches").select("id, first_name, last_name, role, status").eq("status", "active");
  const all = ((coaches ?? []) as any[]).map((c) => ({ id: c.id as string, name: `${String(c.first_name ?? "").trim()} ${String(c.last_name ?? "").trim()}`.trim(), role: (c.role ?? null) as string | null }));
  const picked = all.filter((c) => order.has(c.id)).sort((a, b) => (order.get(a.id)! - order.get(b.id)!) || a.name.localeCompare(b.name, "fr"));
  return picked.length >= 2 ? picked : all.sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Les joueuses du match (équipe, assignées dans MCS, convoquées ou évaluées) avec le chemin de leur photo. */
async function matchRows(activityId: string, category: string | null, date: string, mcsExpected: string[]) {
  const [roster, convocations, evaluations] = await Promise.all([getMatchRoster(SEASON_DB_ID, category, date).catch(() => []), getConvocations(activityId).catch(() => []), getMatchEvaluations(activityId).catch(() => [])]);
  const known = new Set(roster.map((r) => r.registrationId));
  // Les filles assignées au match dans MonClubSportif (remplaçantes et invitées d'un autre groupe comprises).
  const extraIds = [...new Set([...mcsExpected, ...convocations.map((c) => c.registration_id), ...evaluations.map((e) => e.registration_id)])].filter((x) => !known.has(x));
  const extras = await getRosterPlayersByIds(extraIds).catch(() => []);
  const list = [...roster, ...extras].filter((r, i, arr) => arr.findIndex((x) => x.registrationId === r.registrationId) === i);
  return { list, convocations };
}

/** Une empreinte courte de la photo (jamais son chemin) : la borne voit qu'une photo a été ajoutée ou changée. */
const photoKeyOf = (url: string | null | undefined) => (url ? createHash("sha1").update(url).digest("base64url").slice(0, 12) : null);

async function matchPlayers(activityId: string, category: string | null, date: string, mcsExpected: string[] = []): Promise<KioskMatchPlayer[]> {
  const { list, convocations } = await matchRows(activityId, category, date, mcsExpected);
  const firsts = list.map((r) => nice(r.firstName));
  // La borne s'ouvre avec une clé, sans connexion : photos du stockage privé par liens signés de 6 heures (Loi 25).
  const photos = await Promise.all(list.map((r) => signedPhotoUrl(r.photoUrl, 6 * 3600).catch(() => null)));
  return list
    .map((r, i) => {
      const twin = firsts.filter((f) => f === firsts[i]).length > 1;
      return {
        id: r.registrationId,
        firstName: nice(r.firstName),
        lastName: nice(r.lastName),
        name: twin ? `${firsts[i]} ${r.lastName.trim().charAt(0).toUpperCase()}.` : firsts[i],
        photo: photos[i] ?? null,
        photoKey: photoKeyOf(list[i].photoUrl),
        convocation: convocations.find((c) => c.registration_id === r.registrationId)?.status ?? null,
        inMcs: mcsExpected.includes(r.registrationId)
      };
    })
    .sort((a, b) => Number(b.inMcs) - Number(a.inMcs) || a.name.localeCompare(b.name, "fr"));
}

export async function getMatchKioskContext(activityId: string): Promise<KioskMatchContext | null> {
  const activity = await getActivity(activityId);
  if (!activity || (activity.activity_type !== "Match" && activity.activity_type !== "Tournoi")) return null;
  const date = String(activity.activity_date).slice(0, 10);
  const [{ data: details }, players, coaches, evaluations] = await Promise.all([
    db().from("match_details").select("opponent_name, game, game_summary").eq("activity_id", activityId).maybeSingle(),
    matchPlayers(activityId, activity.category ?? activity.title ?? null, date, mcsExpectedOf(activity)),
    matchCoaches(activityId, date),
    getMatchEvaluations(activityId).catch(() => [])
  ]);
  const evals: KioskMatchContext["evaluations"] = {};
  for (const e of evaluations) {
    (evals[e.coach_id] ??= {})[e.registration_id] = { positionCode: e.position_code, criteria: cleanCriteria(e.criteria), strengths: e.strengths ?? "", toImprove: e.to_improve ?? "", comment: e.comment ?? "" };
  }
  const team = String(activity.category || activity.title || "Notre équipe");
  const when = `${new Date(`${date}T12:00:00`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" })} · ${String(activity.start_time).slice(0, 5).replace(":", " h ")}`;
  return {
    activityId,
    title: `${team}${details?.opponent_name ? ` contre ${details.opponent_name}` : ""}`,
    team,
    opponent: details?.opponent_name ?? null,
    when,
    location: String(activity.location ?? ""),
    players,
    mcsRead: mcsExpectedOf(activity).length > 0,
    coaches,
    evaluations: evals,
    game: parseGameState(details?.game ?? null, new Set(players.map((p) => p.id))),
    summary: (details?.game_summary ?? null) as GameSummary | null
  };
}

/** Enregistre la partie telle qu'elle est sur l'appareil (la plus récente gagne). À la fin du match : sommaire,
 *  score final, statut « terminé » et temps de jeu en minutes dans `match_playtime_segments`. */
export async function saveMatchGame(activityId: string, raw: unknown, by: string): Promise<{ game: GameState; summary: GameSummary | null; kept: boolean }> {
  const activity = await getActivity(activityId);
  if (!activity || (activity.activity_type !== "Match" && activity.activity_type !== "Tournoi")) throw new Error("Match introuvable.");
  const date = String(activity.activity_date).slice(0, 10);
  const players = await matchPlayers(activityId, activity.category ?? activity.title ?? null, date, mcsExpectedOf(activity));
  const game = parseGameState((raw as { game?: unknown } | null)?.game, new Set(players.map((p) => p.id)));
  if (!game) throw new Error("Partie illisible.");
  const { data: row } = await db().from("match_details").select("activity_id, game, opponent_name").eq("activity_id", activityId).maybeSingle();
  const before = parseGameState(row?.game ?? null);
  // Une partie plus récente déjà enregistrée (autre appareil) n'est jamais écrasée par une plus vieille.
  if (before && before.rev > game.rev) return { game: before, summary: null, kept: true };
  const names = Object.fromEntries(players.map((p) => [p.id, p.lastName ? `${p.firstName} ${p.lastName.charAt(0)}.` : p.firstName]));
  const now = Date.now();
  const summary = game.started ? summarizeGame(game, names, now) : null;
  const patch: Record<string, unknown> = {
    game,
    game_summary: summary,
    game_updated_at: new Date().toISOString(),
    game_updated_by: by,
    formation: game.settings.formation,
    updated_at: new Date().toISOString()
  };
  if (game.started) Object.assign(patch, { status: game.finished ? "completed" : "live", final_score_us: game.score.us, final_score_them: game.score.them });
  const { error } = row
    ? await db().from("match_details").update(patch).eq("activity_id", activityId)
    : await db().from("match_details").insert({ activity_id: activityId, opponent_name: "Adversaire", home_away: "home", ...patch });
  if (error) throw new Error(error.message);
  if (game.finished) {
    // Le temps de jeu de la fin du match remplace celui de l'ancien chrono (une ligne par passage sur le terrain).
    await db().from("match_playtime_segments").delete().eq("activity_id", activityId);
    const segs = minuteSegments(game).map((x) => ({ activity_id: activityId, registration_id: x.playerId, minute_in: x.minuteIn, minute_out: x.minuteOut }));
    if (segs.length) await db().from("match_playtime_segments").insert(segs);
    // Les joueuses qui ont joué étaient là : leur convocation devient « confirmée » (MonClubSportif la corrige le soir s'il le faut).
    for (const id of new Set(game.stints.map((x) => x.playerId))) await setConvocation(activityId, id, "confirmed").catch(() => null);
  }
  return { game, summary, kept: false };
}

/** « Nouvelle partie » : efface la partie en cours (le sommaire d'un match fini reste tant qu'on n'en finit pas un autre). */
export async function resetMatchGame(activityId: string): Promise<void> {
  const { error } = await db().from("match_details").update({ game: null, game_updated_at: new Date().toISOString() }).eq("activity_id", activityId);
  if (error) throw new Error(error.message);
}

/** Une fiche d'évaluation envoyée par la borne : l'éducateur choisi doit être actif. */
export async function saveKioskEvaluation(activityId: string, body: Record<string, unknown> | null): Promise<string | null> {
  const coachId = typeof body?.coachId === "string" ? body.coachId : null;
  const registrationId = typeof body?.registrationId === "string" ? body.registrationId : null;
  if (!coachId || !registrationId) return "Éducateur ou joueuse manquant.";
  const { data: coach } = await db().from("coaches").select("id, status").eq("id", coachId).maybeSingle();
  if (!coach || coach.status !== "active") return "Éducateur inconnu.";
  const activity = await getActivity(activityId);
  if (!activity || (activity.activity_type !== "Match" && activity.activity_type !== "Tournoi")) return "Match introuvable.";
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 2000) : null);
  if (body?.present === false) {
    await setConvocation(activityId, registrationId, "absent");
    return null;
  }
  const criteria = cleanCriteria(body?.criteria);
  await setConvocation(activityId, registrationId, "confirmed");
  await saveMatchEvaluation({
    activityId,
    registrationId,
    coachId,
    positionCode: typeof body?.positionCode === "string" && body.positionCode ? body.positionCode : null,
    scale: 10,
    score: scoreOn10(criteria),
    comment: text(body?.comment),
    criteria,
    strengths: text(body?.strengths),
    toImprove: text(body?.toImprove)
  });
  return null;
}

/** La partie seule (sans les photos) : les autres appareils (évaluateurs) suivent la disposition du terrain. */
export async function getMatchGame(activityId: string): Promise<GameState | null> {
  const { data } = await db().from("match_details").select("game").eq("activity_id", activityId).maybeSingle();
  return parseGameState(data?.game ?? null);
}

/** Le sommaire du temps de jeu d'un match, pour la fiche admin du match. */
export async function getGameSummary(activityId: string): Promise<GameSummary | null> {
  const { data } = await db().from("match_details").select("game_summary").eq("activity_id", activityId).maybeSingle();
  return (data?.game_summary ?? null) as GameSummary | null;
}

export const slotCount = (g: GameState) => formationSlots(g.settings.formation).length;

/** Les matchs d'une joueuse sur une période (bulletin, dossier) : temps de jeu de la gestion du match et fiches des éducateurs. */
export async function getPlayerMatches(registrationId: string, from: string, to: string): Promise<BulletinMatch[]> {
  const [{ data: evals }, { data: acts }] = await Promise.all([
    db()
      .from("match_player_evaluations")
      .select("activity_id, score, strengths, to_improve, comment, coach:coaches(first_name, last_name), activity:coach_activities!inner(activity_date)")
      .eq("registration_id", registrationId)
      .gte("activity.activity_date", from)
      .lte("activity.activity_date", to),
    db().from("coach_activities").select("id, activity_date").in("activity_type", ["Match", "Tournoi"]).gte("activity_date", from).lte("activity_date", to).limit(500)
  ]);
  const ids = [...new Set([...((acts ?? []) as any[]).map((a) => a.id as string), ...((evals ?? []) as any[]).map((e) => e.activity_id as string)])];
  if (!ids.length) return [];
  const { data: details } = await db().from("match_details").select("activity_id, opponent_name, game_summary").in("activity_id", ids);
  const dateOf = new Map<string, string>([
    ...((acts ?? []) as any[]).map((a) => [a.id as string, String(a.activity_date).slice(0, 10)] as [string, string]),
    ...((evals ?? []) as any[]).map((e) => [e.activity_id as string, String(e.activity?.activity_date ?? "").slice(0, 10)] as [string, string])
  ]);
  const det = new Map(((details ?? []) as any[]).map((d) => [d.activity_id as string, d]));
  return bulletinMatches(registrationId, {
    matches: ids.map((id) => ({ activityId: id, date: dateOf.get(id) ?? "", opponent: det.get(id)?.opponent_name ?? null, summary: (det.get(id)?.game_summary ?? null) as GameSummary | null })),
    evaluations: ((evals ?? []) as any[]).map((e) => ({
      activityId: e.activity_id,
      coach: `${String(e.coach?.first_name ?? "").trim()} ${String(e.coach?.last_name ?? "").trim().charAt(0)}.`.trim(),
      score: e.score == null ? null : Number(e.score),
      strengths: e.strengths ?? null,
      toImprove: e.to_improve ?? null,
      comment: e.comment ?? null
    })),
    from,
    to
  });
}

/** Les photos ajoutées ou changées dans le site depuis l'ouverture de la borne (JP, 29 nov. 2026 : elles arrivent au
 *  match tout de suite). `known` = empreinte connue par la borne pour chaque joueuse ; seules les photos différentes
 *  sont renvoyées, en liens signés de 6 heures, et seulement pour les joueuses de ce match (Loi 25). */
export async function getChangedMatchPhotos(activityId: string, known: Record<string, string | null>): Promise<Record<string, { photo: string | null; photoKey: string | null }>> {
  const activity = await getActivity(activityId);
  if (!activity || (activity.activity_type !== "Match" && activity.activity_type !== "Tournoi")) return {};
  const { list } = await matchRows(activityId, activity.category ?? activity.title ?? null, String(activity.activity_date).slice(0, 10), mcsExpectedOf(activity));
  const out: Record<string, { photo: string | null; photoKey: string | null }> = {};
  await Promise.all(
    list.map(async (r) => {
      if (!(r.registrationId in known)) return;
      const key = photoKeyOf(r.photoUrl);
      if (key === (known[r.registrationId] ?? null)) return;
      out[r.registrationId] = { photo: r.photoUrl ? await signedPhotoUrl(r.photoUrl, 6 * 3600).catch(() => null) : null, photoKey: key };
    })
  );
  return out;
}

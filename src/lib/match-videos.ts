/** Matchs et pratiques filmés avec la caméra Veo (demande de JP, 7 nov. 2026).
 *
 *  On garde le lien du fichier 1080p chez Veo, l'image d'aperçu, les périodes et les temps forts (buts, tirs… détectés
 *  par Veo) pour un lecteur où l'on saute directement au moment. Chaque vidéo est aussi téléchargée dans le stockage
 *  privé du site (video-archive.ts) : Veo efface ses enregistrements après environ un an, la copie de l'académie reste.
 *  - Match : dans l'espace client des familles de l'équipe et des joueuses présentes (`/compte/matchs`).
 *  - Pratique : seulement les éducateurs assignés, sur la page de l'activité du portail (le jour de l'évaluation).
 *  - Les administrateurs voient tout dans `/admin/matchs/videos`.
 *  Seuls les enregistrements Veo dont le titre commence par « Newval » sont rangés (robot : veo-robot.ts).
 *  Règles pures : match-videos-core.ts. */

import { CLUB_ID } from "@/lib/club";
import { classifyRecording, dateFromTitle, familyHighlights, highlightsFromVeo, isNewvalRecording, isPracticeRecording, isShowable, montrealParts, periodsFromVeo, type VideoCandidate, type VideoHighlight, type VideoPeriod } from "@/lib/match-videos-core";
import { familyReason, type GirlAccess } from "@/lib/family-access";
import { girlsOfParent, loadAccessBase, loadMatchEvents, matchEventIdsOf, type AccessBase } from "@/lib/family-access-repo";
import { loadTeamTargets, openRobotSession } from "@/lib/mcs-robot-runner";
import { personKey } from "@/lib/mcs-rules";
import { getVerifiedParentEmail } from "@/lib/parent-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { archiveSignedUrl, removeArchive } from "@/lib/video-archive";

function db() {
  return getSupabaseAdminClient() as any;
}

export interface MatchVideo {
  id: string;
  kind: "match" | "pratique";
  activity_id: string | null;
  team_id: string | null;
  mcs_event_id: number | null;
  match_date: string | null;
  title: string;
  veo_title: string | null;
  veo_slug: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  status: "pret" | "a-classer" | "erreur" | "importation" | "traitement";
  duration_s: number | null;
  error: string | null;
  published: boolean;
  participant_keys: string[];
  periods: VideoPeriod[];
  highlights: VideoHighlight[];
  created_at: string;
  archive_status: "a-faire" | "en-cours" | "fait" | "erreur";
  archive_path: string | null;
  archive_thumb_path: string | null;
  archive_size: number | null;
  archive_bytes: number | null;
  archive_error: string | null;
  veo_expired: boolean;
}

const COLS = "id, kind, activity_id, team_id, mcs_event_id, match_date, title, veo_title, veo_slug, video_url, thumbnail_url, status, duration_s, error, published, participant_keys, periods, highlights, created_at, archive_status, archive_path, archive_thumb_path, archive_size, archive_bytes, archive_error, veo_expired";
const norm = (r: any): MatchVideo => ({ ...r, match_date: r.match_date ? String(r.match_date).slice(0, 10) : null, participant_keys: r.participant_keys ?? [], periods: r.periods ?? [], highlights: r.highlights ?? [] });

export async function listMatchVideos(): Promise<(MatchVideo & { teamName: string | null })[]> {
  const [teams, { data }] = await Promise.all([loadTeamTargets(), db().from("match_videos").select(COLS).eq("club_id", CLUB_ID).order("match_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false })]);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  return ((data ?? []) as any[]).map((r) => ({ ...norm(r), teamName: r.team_id ? name.get(r.team_id) ?? null : null }));
}

const toMin = (t: string | null | undefined) => {
  const [h, m] = String(t ?? "").split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : null;
};

/** Les activités d'un jour : matchs et pratiques des équipes (MonClubSportif) et pratiques du portail (site). */
export async function candidatesOn(date: string): Promise<VideoCandidate[]> {
  const [teams, { data: evs }, { data: times }, { data: acts }] = await Promise.all([
    loadTeamTargets(),
    db().from("delivery_events").select("team_id, mcs_event_id, title, kind, cancelled").eq("club_id", CLUB_ID).eq("event_date", date).is("removed_at", null),
    db().from("mcs_events").select("key, start_time").eq("event_date", date),
    db().from("coach_activities").select("id, start_time, title, category, activity_type, organization").eq("activity_date", date)
  ]);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  const startOf = new Map<number, number>();
  for (const e of (times ?? []) as any[]) {
    const id = Number(String(e.key).match(/^(?:event|game)-(\d+)@/)?.[1]);
    const m = toMin(e.start_time);
    if (id && m !== null) startOf.set(id, m);
  }
  const fromMcs: VideoCandidate[] = ((evs ?? []) as any[])
    .filter((e) => !e.cancelled && name.has(e.team_id) && (e.kind === "match" || e.kind === "pratique"))
    .map((e) => ({ kind: e.kind, teamId: e.team_id, teamName: name.get(e.team_id)!, mcsEventId: Number(e.mcs_event_id), activityId: null, title: String(e.title ?? ""), startMin: startOf.get(Number(e.mcs_event_id)) ?? null }));
  const fromSite: VideoCandidate[] = ((acts ?? []) as any[])
    .filter((a) => !a.organization)
    .map((a) => ({ kind: a.activity_type === "Match" ? "match" : "pratique", teamId: null, teamName: String(a.title ?? a.category ?? "Pratique"), mcsEventId: null, activityId: a.id, title: String(a.activity_type ?? ""), startMin: toMin(a.start_time) }));
  return [...fromMcs, ...fromSite];
}

/** Joueuses présentes au match d'après MonClubSportif (clés de nom) ; vide si la grille ne montre pas ce match. */
async function participantsFromMcs(teamId: string | null, eventId: number | null): Promise<string[]> {
  if (!teamId || !eventId) return [];
  const team = (await loadTeamTargets()).find((t) => t.id === teamId);
  if (!team?.mcs_team_id || !team.mcs_season_id) return [];
  try {
    const s = await openRobotSession();
    if (!s) return [];
    const grid = await s.presencesAll(team.mcs_team_id, team.mcs_season_id);
    if (!grid.events.some((e) => e.id === eventId)) return [];
    return grid.rows.filter((r) => r.states[eventId] === "present" || r.states[eventId] === "late").map((r) => personKey(r.name, ""));
  } catch {
    return [];
  }
}

const placeTitle = (c: Pick<VideoCandidate, "teamName" | "kind">) => `${c.teamName} — ${c.kind === "match" ? "match" : "pratique"}`;

/** Ce que la ligne devient une fois rangée : un match est tout de suite dans l'espace client des familles. */
async function placement(c: Pick<VideoCandidate, "kind" | "teamId" | "teamName" | "mcsEventId" | "activityId">) {
  return {
    kind: c.kind,
    team_id: c.teamId,
    mcs_event_id: c.mcsEventId,
    activity_id: c.activityId,
    title: placeTitle(c),
    status: "pret",
    error: null,
    published: c.kind === "match",
    published_at: c.kind === "match" ? new Date().toISOString() : null,
    participant_keys: c.kind === "match" ? await participantsFromMcs(c.teamId, c.mcsEventId) : []
  };
}

/* ── Veo ─────────────────────────────────────────────────────────────────── */

export interface VeoRecording {
  slug: string;
  title: string;
  /** Début de l'enregistrement (ISO, avec fuseau). */
  start: string;
  durationS: number | null;
  /** Fichier vidéo 1080p (c.veocdn.com/…/video.mp4), null si Veo le prépare encore. */
  mp4: string | null;
  thumbnail: string | null;
  periods: unknown;
  highlights: unknown;
}

export interface VeoImportResult {
  title: string;
  date: string;
  outcome: "rangee" | "deja" | "a-classer" | "ignoree" | "en-preparation" | "erreur";
  where?: string;
  reason?: string;
}

/** Range les enregistrements Veo « Newval » : match → familles de l'équipe, pratique → éducateurs. Un enregistrement
 *  déjà connu garde sa place ; seuls ses temps forts, périodes et liens sont remis à jour (Veo en ajoute après coup). */
export async function importVeoRecordings(recs: VeoRecording[], opts: { dryRun?: boolean; anyTitle?: boolean } = {}): Promise<VeoImportResult[]> {
  const { data: existing } = await db().from("match_videos").select("id, veo_slug, title, status").eq("club_id", CLUB_ID).not("veo_slug", "is", null);
  const known = new Map(((existing ?? []) as any[]).map((r) => [String(r.veo_slug), r]));
  const out: VeoImportResult[] = [];
  for (const r of recs) {
    const parts = montrealParts(r.start);
    // Pratique nommée par la date (« Practique du Nov 19, 2026 ») : la date du titre fait foi, l'heure de Veo est celle du téléversement.
    const titled = isPracticeRecording(r.title) ? dateFromTitle(r.title) : null;
    const date = titled ?? parts.date;
    const startMin = titled ? null : parts.startMin;
    // Un lien collé par JP est rangé même sans « Newval » dans le titre (JP, 15 déc. 2026), jamais un match de garçons.
    if (!isNewvalRecording(r.title) && !(opts.anyTitle && !/gar[cç]on/i.test(String(r.title ?? "")))) {
      out.push({ title: r.title, date, outcome: "ignoree", reason: "Le titre ne commence pas par « Newval »." });
      continue;
    }
    if (!r.mp4) {
      out.push({ title: r.title, date, outcome: "en-preparation", reason: "Veo prépare encore la vidéo : elle sera rangée au prochain passage." });
      continue;
    }
    const media = { video_url: r.mp4, thumbnail_url: r.thumbnail, periods: periodsFromVeo(r.periods), highlights: highlightsFromVeo(r.highlights), duration_s: r.durationS ? Math.round(r.durationS) : null, veo_title: r.title.trim(), updated_at: new Date().toISOString() };
    const prev = known.get(r.slug);
    if (prev) {
      if (!opts.dryRun) await db().from("match_videos").update(media).eq("id", prev.id);
      out.push({ title: r.title, date, outcome: prev.status === "a-classer" ? "a-classer" : "deja", where: prev.status === "a-classer" ? undefined : prev.title });
      continue;
    }
    const candidates = await candidatesOn(date);
    const { candidate, reason } = classifyRecording({ title: r.title, startMin }, candidates);
    const row = { club_id: CLUB_ID, source: "veo", source_url: `https://app.veo.co/matches/${r.slug}/`, veo_slug: r.slug, match_date: date, created_by: "veo", ...media };
    // La vidéo de la soirée (JP, 25 nov. 2026) : une pratique des filles filmée d'un bout à l'autre couvre tous les
    // blocs du jour ; elle va à toutes les pratiques des filles de ce jour-là (jamais vue par les familles).
    const evening = !candidate && isPracticeRecording(r.title) && candidates.some((c) => c.kind === "pratique" && c.activityId);
    if (evening) {
      if (!opts.dryRun) {
        const { error } = await db().from("match_videos").insert({ ...row, kind: "pratique", activity_id: null, team_id: null, mcs_event_id: null, title: `Pratiques des filles du ${date}`, status: "pret", error: null, published: false, participant_keys: [] });
        if (error) {
          out.push({ title: r.title, date, outcome: "erreur", reason: error.message });
          continue;
        }
      }
      out.push({ title: r.title, date, outcome: "rangee", where: `Pratiques des filles du ${date} (tous les blocs)` });
      continue;
    }
    if (!opts.dryRun) {
      const insert = candidate ? { ...row, ...(await placement(candidate)) } : { ...row, kind: /pratique|practique|practice|entrainement/i.test(r.title) ? "pratique" : "match", title: r.title.trim(), status: "a-classer", error: reason, published: false };
      const { error } = await db().from("match_videos").insert(insert);
      if (error) {
        out.push({ title: r.title, date, outcome: "erreur", reason: error.message });
        continue;
      }
    }
    out.push(candidate ? { title: r.title, date, outcome: "rangee", where: placeTitle(candidate) } : { title: r.title, date, outcome: "a-classer", reason });
  }
  return out;
}

/* ── Admin ───────────────────────────────────────────────────────────────── */

/** Ranger à la main une vidéo « à classer » (ou la déplacer) : une activité de ce jour-là, ou une équipe. */
export async function assignVideo(id: string, target: { kind: "match" | "pratique"; teamId: string | null; mcsEventId: number | null; activityId: string | null; teamName: string }): Promise<void> {
  const { error } = await db().from("match_videos").update({ ...(await placement(target)), updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setVideoPublished(id: string, published: boolean): Promise<void> {
  const { error } = await db().from("match_videos").update({ published, published_at: published ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", id).eq("kind", "match");
  if (error) throw new Error(error.message);
}

/** Retirer du site, copie de l'académie comprise (la vidéo reste dans Veo tant que Veo la garde). */
export async function deleteVideo(id: string): Promise<void> {
  const { data } = await db().from("match_videos").select("archive_path, archive_thumb_path").eq("id", id).maybeSingle();
  const { error } = await db().from("match_videos").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (data) await removeArchive([data.archive_path, data.archive_thumb_path]).catch(() => null);
}

export interface PlayerData {
  title: string;
  date: string | null;
  url: string;
  poster: string | null;
  duration_s: number | null;
  periods: VideoPeriod[];
  highlights: VideoHighlight[];
}

/** Tant que Veo répond, on lit chez Veo ; ensuite la copie de l'académie (lien signé, privé). */
const ownCopy = (v: MatchVideo) => v.archive_status === "fait" && (v.veo_expired || !v.video_url);

/** L'aperçu à montrer : celui de Veo, ou celui gardé par l'académie quand Veo a effacé la vidéo. */
export async function posterOf(v: MatchVideo): Promise<string | null> {
  return v.veo_expired || !v.thumbnail_url ? archiveSignedUrl(v.archive_thumb_path, 24 * 3600) : v.thumbnail_url;
}

async function toPlayer(v: MatchVideo): Promise<PlayerData | null> {
  const url = ownCopy(v) ? await archiveSignedUrl(v.archive_path) : v.veo_expired ? null : v.video_url;
  return url ? { title: v.title, date: v.match_date, url, poster: await posterOf(v), duration_s: v.duration_s, periods: v.periods, highlights: v.highlights } : null;
}

async function getVideo(id: string): Promise<MatchVideo | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await db().from("match_videos").select(COLS).eq("id", id).maybeSingle();
  return data ? norm(data) : null;
}

export async function adminPlayerData(id: string): Promise<PlayerData | null> {
  const v = await getVideo(id);
  return v ? toPlayer(v) : null;
}

/* ── Familles ───────────────────────────────────────────────────────────── */

/** Pourquoi cette famille voit cette vidéo (null = elle n'y a pas droit) : sa fille joue dans l'équipe d'après
 *  MonClubSportif, y était invitée, ou était présente. Jamais d'après le programme payé (JP, 30 nov. 2026 : une famille
 *  recevait les matchs d'une équipe qui n'est pas celle de sa fille). */
export function videoReason(v: MatchVideo, girls: GirlAccess[], base: Pick<AccessBase, "known" | "matchEvents">) {
  const eventId = v.mcs_event_id === null ? null : Number(v.mcs_event_id);
  return isShowable(v) ? familyReason(girls, { teamId: v.team_id, eventId, participantKeys: v.participant_keys, when: "passe", matchEventIds: matchEventIdsOf(base.matchEvents, v.activity_id, eventId) }, base.known) : null;
}

export interface FamilyVideo {
  id: string;
  date: string | null;
  title: string;
  teamName: string | null;
  duration_s: number | null;
  poster: string | null;
  goals: number;
  activityId?: string | null;
  opponent?: string | null;
  /** Pourquoi la famille voit ce match (« Dalie joue dans l'équipe 2016-2017 AV »). */
  because?: string;
}

export async function videosForParent(userId: string): Promise<{ verified: boolean; videos: FamilyVideo[] }> {
  const verified = Boolean(await getVerifiedParentEmail(userId));
  if (!verified) return { verified, videos: [] };
  const [base, all] = await Promise.all([loadAccessBase(), listMatchVideos()]);
  const girls = await girlsOfParent(userId, base);
  return {
    verified,
    videos: await Promise.all(all.map((v) => ({ v, r: videoReason(v, girls, base) })).filter((x) => x.r).map(async ({ v, r }) => ({ because: r!.text, id: v.id, activityId: v.activity_id, opponent: (v as { opponent?: string | null }).opponent ?? null, date: v.match_date, title: v.title, teamName: v.teamName, duration_s: v.duration_s, poster: await posterOf(v), goals: v.highlights.filter((h) => h.type === "goal").length })))
  };
}

/** Le lecteur pour cette famille, ou null si elle n'y a pas droit. Chaque ouverture est notée (qui a vu quoi). */
export async function playerDataForParent(userId: string, videoId: string): Promise<PlayerData | null> {
  const [base, v] = await Promise.all([loadAccessBase(), getVideo(videoId)]);
  if (!v || !videoReason(v, await girlsOfParent(userId, base), base)) return null;
  const { isPreviewSession } = await import("@/lib/video-views-repo");
  if (!(await isPreviewSession().catch(() => false))) await db().from("match_video_views").insert({ video_id: videoId, parent_user_id: userId });
  const data = await toPlayer(v);
  return data ? { ...data, highlights: familyHighlights(data.highlights) } : null;
}

/* ── Éducateurs : les pratiques (et matchs) de leurs activités ─────────────── */

/** Les vidéos rangées d'une activité du portail, pour sa page (étape « Après », le jour de l'évaluation). */
export async function videosForActivity(activityId: string): Promise<{ id: string; title: string }[]> {
  const { data } = await db().from("match_videos").select("id, title").eq("activity_id", activityId).eq("status", "pret").order("created_at");
  const own = (data ?? []) as any[];
  // La vidéo de la soirée : une pratique des filles de ce jour-là, sans activité précise (tous les blocs).
  const { data: act } = await db().from("coach_activities").select("activity_date, activity_type, organization").eq("id", activityId).maybeSingle();
  if (!act || act.activity_type === "Match" || act.organization) return own;
  const { data: evening } = await db().from("match_videos").select("id, title").eq("kind", "pratique").is("activity_id", null).eq("status", "pret").eq("match_date", String(act.activity_date).slice(0, 10)).order("created_at");
  return [...own, ...((evening ?? []) as any[]).filter((v) => !own.some((o) => o.id === v.id))];
}

/** Vidéos des pratiques : ouvertes aux éducateurs pendant 30 jours après la pratique, puis fermées (JP, 18 nov. 2026 ;
 *  30 jours au lieu de 14 depuis le 27 nov. 2026).
 *  Les matchs, eux, restent ouverts aux éducateurs en tout temps. */
export const PRACTICE_VIDEO_DAYS = 30;

const practiceOpen = (v: MatchVideo, now = Date.now()) => {
  const d = v.match_date ?? String(v.created_at).slice(0, 10);
  return now - Date.parse(`${d}T12:00:00Z`) <= PRACTICE_VIDEO_DAYS * 86_400_000;
};

/** Lecteur pour un éducateur : tous les matchs ; une pratique pendant 30 jours (l'appelant donne aussi ses activités). */
export async function playerDataForCoach(videoId: string, allowedActivityIds: string[]): Promise<PlayerData | null> {
  const v = await getVideo(videoId);
  if (!v || v.status !== "pret") return null;
  if (v.kind === "match") return toPlayer(v);
  if (!practiceOpen(v) && !(v.activity_id && allowedActivityIds.includes(v.activity_id) && practiceOpen(v))) return null;
  return toPlayer(v);
}

/** Lecteur du consultant : toutes les vidéos prêtes, sans limite de 30 jours. */
export async function playerDataForConsultant(videoId: string): Promise<PlayerData | null> {
  const v = await getVideo(videoId);
  return v && v.status === "pret" ? toPlayer(v) : null;
}

/** La vidéothèque du portail des éducateurs : tous les matchs, et les pratiques des 30 derniers jours. */
export async function videosForCoach(opts: { allPractices?: boolean } = {}): Promise<(FamilyVideo & { kind: "match" | "pratique"; closesOn: string | null })[]> {
  const all = await listMatchVideos();
  const open = all.filter((v) => v.status === "pret" && (v.kind === "match" || opts.allPractices || practiceOpen(v)));
  return Promise.all(
    open.map(async (v) => {
      const d = v.match_date ?? String(v.created_at).slice(0, 10);
      return { id: v.id, activityId: v.activity_id, opponent: (v as { opponent?: string | null }).opponent ?? null, kind: v.kind, date: v.match_date, title: v.title, teamName: v.teamName, duration_s: v.duration_s, poster: await posterOf(v), goals: v.highlights.filter((h) => h.type === "goal").length, closesOn: v.kind === "pratique" && !opts.allPractices ? new Date(Date.parse(`${d}T12:00:00Z`) + PRACTICE_VIDEO_DAYS * 86_400_000).toISOString().slice(0, 10) : null };
    })
  );
}

/** Toutes les heures : chaque vidéo répond-elle encore chez Veo ? Un fichier effacé chez Veo est lu dans la copie de
 *  l'académie ; s'il n'a pas été téléchargé à temps, la vidéo passe en « erreur » (plus montrée) et JP le voit dans l'admin. */
export async function checkVideoFiles(): Promise<{ checked: number; broken: number; back: number }> {
  const { data } = await db().from("match_videos").select("id, status, video_url, error, veo_expired, archive_status").eq("club_id", CLUB_ID).not("video_url", "is", null);
  let broken = 0;
  let back = 0;
  const LOST = "Le fichier n'est plus disponible chez Veo et n'a pas été téléchargé à temps.";
  const now = () => new Date().toISOString();
  for (const r of (data ?? []) as any[]) {
    const ok = await fetch(r.video_url, { method: "HEAD", cache: "no-store" }).then((x) => x.ok).catch(() => null);
    if (ok === null) continue; // réseau : on revérifie à l'heure suivante
    if (!ok && !r.veo_expired) {
      broken++;
      const kept = r.archive_status === "fait";
      await db().from("match_videos").update({ veo_expired: true, ...(kept || r.status !== "pret" ? {} : { status: "erreur", error: LOST }), updated_at: now() }).eq("id", r.id);
    } else if (ok && r.veo_expired) {
      back++;
      await db().from("match_videos").update({ veo_expired: false, ...(r.status === "erreur" && r.error === LOST ? { status: "pret", error: null } : {}), updated_at: now() }).eq("id", r.id);
    }
  }
  return { checked: (data ?? []).length, broken, back };
}

/* ── Familles : les matchs de l'équipe de leur fille (calendrier MonClubSportif) ─────────────── */

export interface FamilyMatch {
  id: string;
  date: string;
  start: string | null;
  teamName: string;
  opponent: string | null;
  logo: string | null;
  location: string | null;
  because: string;
  /** À venir : son adversaire est confirmé. Sinon : joué. */
  upcoming: boolean;
  /** Les vidéos de ce match que la famille peut ouvrir (aucune = pas filmé). */
  videos: { id: string; title: string; poster: string | null; duration_s: number | null }[];
}

/** Les matchs d'une famille (JP, 1er déc. 2026) : les matchs joués, et à venir seulement ceux dont l'adversaire est
 *  confirmé (les autres peuvent changer) ; jamais le pointage. Du plus récent au plus ancien : ceux de l'équipe de sa fille ou ceux où elle était, d'après
 *  MonClubSportif (`familyReason`), avec leurs vidéos. */
export async function matchesForGirls(girls: GirlAccess[], base: AccessBase): Promise<FamilyMatch[]> {
  const { listMatchCards } = await import("@/lib/match-results");
  const { clubPart, isUnknownOpponent, teamKey } = await import("@/lib/match-faces-core");
  const now = new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const hm = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Toronto" });
  const [cards, all, { data: convs }] = await Promise.all([listMatchCards(), listMatchVideos(), db().from("match_convocations").select("activity_id, status, registration:registrations(player_first_name, player_last_name)").eq("status", "confirmed")]);
  const shown = all.map((v) => ({ v, r: videoReason(v, girls, base) })).filter((x) => x.r);
  const team = new Map(base.teams.map((t) => [teamKey(t.name), t]));
  const present = new Map<string, string[]>();
  for (const c of (convs ?? []) as any[]) if (c.registration) present.set(c.activity_id, [...(present.get(c.activity_id) ?? []), personKey(c.registration.player_first_name, c.registration.player_last_name)]);
  const used = new Set<string>();
  const video = async (v: MatchVideo) => ({ id: v.id, title: v.title, poster: await posterOf(v), duration_s: v.duration_s });
  const out: FamilyMatch[] = [];
  for (const c of cards) {
    const over = c.date < today || (c.date === today && Boolean(c.end) && c.end! <= hm);
    if (!over || c.organization || c.status === "cancelled") continue;
    const mine = shown.filter((x) => (c.filmed ?? []).some((f) => f.id === x.v.id));
    const r = mine[0]?.r ?? familyReason(girls, { teamId: team.get(teamKey(c.category))?.id ?? null, eventId: null, participantKeys: (c.activityId && present.get(c.activityId)) || [], when: "passe", matchEventIds: matchEventIdsOf(base.matchEvents, c.activityId) }, base.known);
    if (!r) continue;
    mine.forEach((x) => used.add(x.v.id));
    out.push({ id: c.id, date: c.date, start: c.start, teamName: team.get(teamKey(c.category))?.name ?? c.category ?? "", opponent: isUnknownOpponent(c.opponent) ? null : clubPart(c.opponent), logo: c.opponentLogo, location: c.location, because: r.text, upcoming: false, videos: await Promise.all(mine.map((x) => video(x.v))) });
  }
  // Une vidéo publiée dont le match n'a pas de fiche : elle reste visible.
  for (const { v, r } of shown) if (!used.has(v.id)) out.push({ id: v.id, date: v.match_date ?? String(v.created_at).slice(0, 10), start: null, teamName: v.teamName ?? v.title, opponent: null, logo: null, location: null, because: r!.text, upcoming: false, videos: [await video(v)] });
  const { getLogoFinder } = await import("@/lib/club-logos");
  const logoOf = await getLogoFinder().catch(() => () => null);
  const name = new Map(base.teams.map((t) => [t.id, t.name]));
  const limit = new Date(Date.parse(`${today}T12:00:00Z`) + 62 * 86_400_000).toISOString().slice(0, 10);
  for (const e of await loadMatchEvents([...new Set(girls.flatMap((g) => g.memberships.map((m) => m.teamId)))], today, limit)) {
    if (isUnknownOpponent(e.opponent) || out.some((m) => m.date === e.date && teamKey(m.teamName) === teamKey(name.get(e.teamId)))) continue;
    const r = familyReason(girls, { teamId: e.teamId, eventId: e.eventId, when: "a-venir" }, base.known);
    if (r) out.push({ id: `${e.teamId}-${e.date}-${e.start}`, date: e.date, start: e.start, teamName: name.get(e.teamId) ?? "", opponent: clubPart(e.opponent), logo: logoOf(e.opponent), location: e.location, because: r.text, upcoming: true, videos: [] });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || String(b.start ?? "").localeCompare(String(a.start ?? "")));
}

export async function matchesForParent(userId: string): Promise<FamilyMatch[]> {
  const base = await loadAccessBase();
  return matchesForGirls(await girlsOfParent(userId, base), base);
}

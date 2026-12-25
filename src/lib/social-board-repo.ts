import { CLUB_ID } from "@/lib/club";
import { localDay, type ChannelStatRow } from "@/lib/marketing-posts-core";
import { listChannelStats } from "@/lib/marketing-posts";
import {
  CONNECTIONS,
  connectionTask,
  linkCandidates,
  parseUsernames,
  reusesToFill,
  taskRef,
  torontoDay,
  type BoardPost,
  type ImportedPost,
  type PlanRow,
  type ReferencePost
} from "@/lib/social-board-core";
import { connectionStatuses, readConnection, type ConnectionStatus } from "@/lib/social-connect";
import { scopeAccount, scopeId, type SocialScope } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { isJpCoachDetail, type FamilyForm } from "@/lib/social-publications";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Tableau de bord du contenu (JP, 9 déc. 2026) : la lecture du matin (cron « reseaux ») range les publications des
 *  réseaux branchés dans marketing_posts et les abonnés du jour dans marketing_channel_stats ; relie chaque publication
 *  au calendrier 90 jours (jp_video_shoots.post_group_id) ; garde ce qui cartonne chez les comptes de référence.
 *  Calculs : social-board-core.ts. */

function db() {
  return getSupabaseAdminClient() as any;
}

const AUTO_NOTE = "Lu automatiquement";
const REFERENCES_KEY = "reseaux_references";
const REFERENCES_CACHE_KEY = "reseaux_references_lus";
/** Comptes de référence par défaut, du plus utile au moins utile (docs/concurrence/reseaux-soccer-feminin-2026-12.md,
 *  relevé du 10 déc. 2026) ; JP en ajoute ou en retire dans le tableau de bord. */
export const DEFAULT_REFERENCES = ["alexramostraining", "coervercoaching", "fitsoccerqueen", "girlssoccernetwork", "footie.elite", "rosesmtlfc"];

/** Pour JP Coach : des entraîneurs qui parlent face caméra, déjà relevés dans la même étude. */
export const DEFAULT_REFERENCES_PERSO = ["alexramostraining", "coervercoaching"];

const BOARD_COLUMNS =
  "id, group_id, network, format, paid, posted_on, url, title, theme, views, likes, comments, shares, saves, followers_gained, spend_cents, leads, registrations, note, stats_updated_at, created_at, external_id, source, caption, thumbnail_url, duration_seconds, avg_watch_seconds, retention_pct, reach, posted_at";

const numOrNull = (x: unknown) => (x === null || x === undefined ? null : Number(x));

export async function listBoardPosts(scope: SocialScope = "academie"): Promise<BoardPost[]> {
  const { data, error } = await db().from("marketing_posts").select(BOARD_COLUMNS).eq("club_id", scopeId(scope)).order("posted_on", { ascending: false }).order("id", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    ...r,
    id: Number(r.id),
    posted_on: String(r.posted_on).slice(0, 10),
    duration_seconds: numOrNull(r.duration_seconds),
    avg_watch_seconds: numOrNull(r.avg_watch_seconds),
    retention_pct: numOrNull(r.retention_pct)
  }));
}

/** Les publications du calendrier (compte New Valkyria, ou JP Coach pour la marque de JP, avec une date de publication). */
export async function listPlanRows(scope: SocialScope = "academie"): Promise<PlanRow[]> {
  const { data, error } = await db()
    .from("jp_video_shoots")
    .select("id, title, hook, publish_on, status, funnel, content_family, networks, post_group_id")
    .eq("club_id", CLUB_ID)
    .eq("account", scopeAccount(scope))
    .not("publish_on", "is", null)
    .order("publish_on")
    .order("sort_order");
  if (error) throw error;
  return (data ?? []).map((r: any) => ({
    id: r.id,
    title: r.title,
    hook: r.hook ?? null,
    publishOn: r.publish_on ? String(r.publish_on).slice(0, 10) : null,
    status: r.status,
    funnel: r.funnel ?? null,
    family: r.content_family ?? null,
    networks: r.networks ?? [],
    postGroupId: r.post_group_id ?? null
  }));
}

/* ── Comptes de référence ─────────────────────────────────────────────── */

async function setting(key: string, scope: SocialScope): Promise<{ value: string; updated_at: string } | null> {
  const { data } = await db().from("app_settings").select("value, updated_at").eq("club_id", scopeId(scope)).eq("key", key).maybeSingle();
  return data ?? null;
}

async function putSetting(key: string, value: string, scope: SocialScope): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: scopeId(scope), key, value, updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function getReferenceUsernames(scope: SocialScope = "academie"): Promise<string[]> {
  const s = await setting(REFERENCES_KEY, scope);
  return s ? parseUsernames(s.value) : scope === "perso" ? DEFAULT_REFERENCES_PERSO : DEFAULT_REFERENCES;
}

export async function saveReferenceUsernames(input: string, scope: SocialScope = "academie"): Promise<string[]> {
  const list = parseUsernames(input);
  await putSetting(REFERENCES_KEY, list.join(" "), scope);
  return list;
}

async function getReferencePosts(scope: SocialScope): Promise<{ at: string | null; posts: ReferencePost[] }> {
  const s = await setting(REFERENCES_CACHE_KEY, scope);
  if (!s) return { at: null, posts: [] };
  try {
    return { at: s.updated_at, posts: JSON.parse(s.value) as ReferencePost[] };
  } catch {
    return { at: null, posts: [] };
  }
}

/* ── Lecture du matin ─────────────────────────────────────────────────── */

/** Une publication lue : mise à jour si on l'a déjà (le titre, le thème et le lien au calendrier restent), sinon ajoutée. */
async function upsertPost(p: ImportedPost, scope: SocialScope): Promise<"added" | "updated"> {
  const stats = {
    views: p.views,
    likes: p.likes,
    comments: p.comments,
    shares: p.shares,
    saves: p.saves,
    reach: p.reach,
    caption: p.caption?.slice(0, 2000) ?? null,
    thumbnail_url: p.thumbnailUrl,
    duration_seconds: p.durationSeconds,
    avg_watch_seconds: p.avgWatchSeconds,
    retention_pct: p.retentionPct,
    url: p.url,
    stats_updated_at: new Date().toISOString()
  };
  const { data: found } = await db().from("marketing_posts").select("id").eq("club_id", scopeId(scope)).eq("network", p.network).eq("external_id", p.externalId).maybeSingle();
  if (found) {
    const { error } = await db().from("marketing_posts").update({ ...stats, updated_at: new Date().toISOString() }).eq("id", found.id);
    if (error) throw error;
    return "updated";
  }
  const { error } = await db()
    .from("marketing_posts")
    .insert({
      club_id: scopeId(scope),
      group_id: crypto.randomUUID(),
      network: p.network,
      format: p.format,
      paid: false,
      posted_on: torontoDay(p.postedAt),
      posted_at: p.postedAt,
      external_id: p.externalId,
      source: "api",
      ...stats
    });
  if (error) throw error;
  return "added";
}

/** Abonnés du jour d'un réseau : un seul relevé automatique par jour (refait si la lecture repasse). */
async function putReading(r: { network: string; followers: number | null; posts?: number | null; views?: number | null }, day: string, scope: SocialScope): Promise<void> {
  if (r.followers === null) return;
  await db().from("marketing_channel_stats").delete().eq("club_id", scopeId(scope)).eq("channel", r.network).eq("measured_at", day).eq("note", AUTO_NOTE);
  const { error } = await db()
    .from("marketing_channel_stats")
    .insert({ club_id: scopeId(scope), channel: r.network, measured_at: day, followers: r.followers, posts: r.posts ?? null, views: r.views ?? null, note: AUTO_NOTE });
  if (error) throw error;
}

/** Une tâche de JP par réseau pas encore branché ; cochée toute seule une fois branché. */
export async function syncConnectionTasks(statuses?: ConnectionStatus[]): Promise<void> {
  const list = statuses ?? (await connectionStatuses());
  for (const c of CONNECTIONS) {
    const s = list.find((x) => x.id === c.id);
    if (s?.connected) await syncRefTask(taskRef(c.id), { title: connectionTask(c).title, done: true, doneNote: `Branché : ${s.account ?? c.label}` });
    else await syncRefTask(taskRef(c.id), { ...connectionTask(c), skipIfDone: true });
  }
}

/** Marque personnelle : une seule tâche, la plateforme principale de JP (TikTok) ; les autres se branchent quand il veut. */
export async function syncPersoTask(statuses?: ConnectionStatus[]): Promise<void> {
  const s = (statuses ?? (await connectionStatuses("perso"))).find((x) => x.id === "tiktok");
  const title = "Brancher ton TikTok personnel à « Ma marque »";
  if (s?.connected) await syncRefTask("reseaux-perso:tiktok", { title, done: true, doneNote: `Branché : ${s.account ?? "TikTok"}` });
  else
    await syncRefTask("reseaux-perso:tiktok", {
      title,
      details: "Espace JP › Ma marque › Branchements. En attendant, tes abonnés et tes vidéos s'entrent à la main sur la page. Aucun mot de passe ne se donne au site : tu te connectes toi-même chez TikTok.",
      due: "2027-01-10",
      skipIfDone: true
    });
}

/** Relie au calendrier, toutes seules, les publications lues dont le crochet se retrouve dans la légende. */
async function autoLink(scope: SocialScope): Promise<number> {
  const [posts, rows] = await Promise.all([listBoardPosts(scope), listPlanRows(scope)]);
  const usedGroups = new Set(rows.map((r) => r.postGroupId).filter(Boolean));
  let linked = 0;
  for (const p of posts) {
    if (p.source !== "api" || usedGroups.has(p.group_id)) continue;
    const { auto } = linkCandidates(p, rows);
    if (!auto) continue;
    await linkPost(p.id, auto.id, scope);
    linked++;
    const fresh = await listPlanRows(scope);
    rows.splice(0, rows.length, ...fresh);
    for (const r of fresh) if (r.postGroupId) usedGroups.add(r.postGroupId);
  }
  return linked;
}

export interface SyncReport {
  read: string[];
  added: number;
  updated: number;
  linked: number;
  references: number;
  errors: string[];
}

/** La lecture du matin (cron « reseaux », 7 h) et le bouton « Actualiser maintenant ». */
export async function syncSocial(scope: SocialScope = "academie"): Promise<SyncReport> {
  const report: SyncReport = { read: [], added: 0, updated: 0, linked: 0, references: 0, errors: [] };
  const day = localDay(new Date());
  const statuses = await connectionStatuses(scope);
  // Les comptes de référence, plus les comptes étrangers de la vigie internationale (lus de la même façon).
  const watch = scope === "perso" ? [] : await (await import("@/lib/content-agents-repo")).getWatchAccounts().catch(() => []);
  const refs = [...new Set([...(await getReferenceUsernames(scope)), ...watch.map((a) => a.username)])];
  for (const s of statuses) {
    if (!s.connected) continue;
    try {
      const res = await readConnection(s.id, { references: s.id === "meta" ? refs : [], scope });
      if (!res) continue;
      report.read.push(s.id);
      for (const r of res.readings) await putReading(r, day, scope);
      for (const p of res.posts) report[(await upsertPost(p, scope)) === "added" ? "added" : "updated"]++;
      if (s.id === "meta") {
        await putSetting(REFERENCES_CACHE_KEY, JSON.stringify(res.references), scope);
        report.references = res.references.length;
      }
      report.errors.push(...res.warnings);
    } catch (e) {
      report.errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  report.linked = await autoLink(scope).catch(() => 0);
  await snapshot72h(new Date(), scope).catch((e) => report.errors.push(e instanceof Error ? e.message : String(e)));
  if (scope === "perso") await syncPersoTask(await connectionStatuses("perso"));
  else await syncConnectionTasks(await connectionStatuses());
  return report;
}

/** Garde les mesures de chaque publication lue 72 h après sa sortie (verdicts du labo des formats). Lue plus tard
 *  (après 96 h), le relevé est marqué « en retard ». */
export async function snapshot72h(now = new Date(), scope: SocialScope = "academie"): Promise<number> {
  const { retentionOf } = await import("@/lib/social-board-core");
  const { snapshotDue } = await import("@/lib/labo-formats");
  const { data } = await db().from("marketing_posts").select("id, posted_at, views, shares, saves, retention_pct, avg_watch_seconds, duration_seconds").eq("club_id", scopeId(scope)).is("metrics_72h", null).not("posted_at", "is", null).gte("posted_at", new Date(now.getTime() - 60 * 86_400_000).toISOString());
  let n = 0;
  for (const p of (data ?? []) as any[]) {
    if (!snapshotDue(p.posted_at, now)) continue;
    const late = now.getTime() - Date.parse(p.posted_at) > 96 * 3_600_000;
    const metrics = { views: p.views ?? null, shares: p.shares ?? null, saves: p.saves ?? null, retention: retentionOf(p), read_at: now.toISOString(), late };
    await db().from("marketing_posts").update({ metrics_72h: metrics }).eq("id", p.id);
    n++;
  }
  return n;
}

/** Les résultats du labo des formats : chaque essai publié, relié à sa publication Instagram, lu à 72 h. */
export async function getLaboResults(): Promise<{ verdicts: ReturnType<typeof import("@/lib/labo-formats").laboVerdicts>; published: number; late: number }> {
  const { laboVerdicts, LABO_SERIES, LABO_FORMATS } = await import("@/lib/labo-formats");
  const { data: rows } = await db().from("jp_video_shoots").select("id, inspiration, post_group_id, publish_state").eq("club_id", CLUB_ID).eq("series", LABO_SERIES);
  // Les concepts de la vigie internationale ajoutés au labo (V1, V2…).
  const { data: concepts } = await db().from("content_watch").select("labo_format, concept, country, account").eq("club_id", CLUB_ID).eq("status", "retenu").not("labo_format", "is", null);
  const formats = [
    ...LABO_FORMATS,
    ...((concepts ?? []) as any[]).map((c) => ({ ...LABO_FORMATS[0], id: String(c.labo_format), name: String(c.concept?.name ?? c.account), what: String(c.concept?.what ?? ""), why: "Concept de la vigie internationale.", proof: undefined, hooks: (c.concept?.hooks ?? ["", "", ""]) as [string, string, string] }))
  ];
  const laboFormat = (id: string | undefined) => formats.find((f) => f.id === id) ?? null;
  const groups = ((rows ?? []) as any[]).map((r) => r.post_group_id).filter(Boolean);
  const { data: posts } = groups.length ? await db().from("marketing_posts").select("group_id, network, metrics_72h").eq("club_id", CLUB_ID).eq("network", "instagram").in("group_id", groups) : { data: [] };
  let late = 0;
  const trials = ((rows ?? []) as any[])
    .filter((r) => laboFormat(r.inspiration?.labo?.format))
    .map((r) => {
      const m = ((posts ?? []) as any[]).find((p) => p.group_id && p.group_id === r.post_group_id)?.metrics_72h ?? null;
      if (m?.late) late++;
      return { format: r.inspiration.labo.format, metrics: m ? { views: m.views ?? null, retention: m.retention ?? null, shares: m.shares ?? null, saves: m.saves ?? null } : null };
    });
  return { verdicts: laboVerdicts(trials, formats), published: ((rows ?? []) as any[]).filter((r) => r.publish_state === "publie").length, late };
}

/* ── Gestes du tableau de bord ────────────────────────────────────────── */

/** Relie une publication (un réseau) à une publication du calendrier, ou la détache (planRowId null).
 *  Les publications d'un même contenu sur plusieurs réseaux partagent le group_id de la ligne du calendrier. */
export async function linkPost(postId: number, planRowId: string | null, scope: SocialScope = "academie"): Promise<void> {
  const { data: post } = await db().from("marketing_posts").select("id, group_id").eq("club_id", scopeId(scope)).eq("id", postId).maybeSingle();
  if (!post) throw new Error("Publication introuvable.");
  if (!planRowId) {
    await db().from("marketing_posts").update({ group_id: crypto.randomUUID(), updated_at: new Date().toISOString() }).eq("id", postId);
    return;
  }
  const { data: row } = await db().from("jp_video_shoots").select("id, post_group_id").eq("club_id", CLUB_ID).eq("account", scopeAccount(scope)).eq("id", planRowId).maybeSingle();
  if (!row) throw new Error("Publication du calendrier introuvable.");
  if (row.post_group_id) {
    await db().from("marketing_posts").update({ group_id: row.post_group_id, updated_at: new Date().toISOString() }).eq("id", postId);
  } else {
    // Le groupe de la publication devient celui de la ligne, sauf s'il est déjà pris par une autre ligne.
    const { data: taken } = await db().from("jp_video_shoots").select("id").eq("club_id", CLUB_ID).eq("post_group_id", post.group_id).limit(1);
    const group = taken?.length ? crypto.randomUUID() : post.group_id;
    if (group !== post.group_id) await db().from("marketing_posts").update({ group_id: group }).eq("id", postId);
    await db().from("jp_video_shoots").update({ post_group_id: group, updated_at: new Date().toISOString() }).eq("id", planRowId);
  }
  // Publiée = la ligne du calendrier passe à « publié ».
  await db().from("jp_video_shoots").update({ status: "publie" }).eq("id", planRowId).neq("status", "publie");
}

/** Inscrit le crochet gagnant dans les reprises du gagnant de la semaine qui commence `monday`. */
export async function applyWinner(planRowId: string, monday: string): Promise<number> {
  const rows = await listPlanRows();
  const winner = rows.find((r) => r.id === planRowId);
  if (!winner?.hook) throw new Error("Ce test n'a pas de crochet écrit.");
  const targets = reusesToFill(rows, monday);
  for (const t of targets) await db().from("jp_video_shoots").update({ hook: winner.hook, updated_at: new Date().toISOString() }).eq("id", t.id);
  return targets.length;
}

/* ── Le tableau de bord ───────────────────────────────────────────────── */

/** Formulaires des 6 derniers mois avec leur réponse « Comment nous avez-vous connus ? » (essais filles et garçons,
 *  inscriptions de la saison, programmes à dates fixes, Sport-Études) : pour savoir ce que chaque réseau rapporte. */
export async function listFamilyForms(since: string): Promise<FamilyForm[]> {
  const cols = "parent_email, status, created_at, acquisition_source, acquisition_detail";
  const read = async (table: string, extra = "") => {
    const { data, error } = await db().from(table).select(cols + extra).gte("created_at", since).not("acquisition_source", "is", null).limit(5000);
    if (error) throw error;
    return (data ?? []) as any[];
  };
  const [regs, boys, sp, se] = await Promise.all([read("registrations", ", is_trial"), read("boys_trials"), read("session_program_registrations"), read("sport_etudes_registrations")]);
  const form = (r: any, kind: FamilyForm["kind"]): FamilyForm => ({
    day: torontoDay(r.created_at),
    source: r.acquisition_source ?? null,
    detail: r.acquisition_detail ?? null,
    kind,
    family: String(r.parent_email ?? "").trim().toLowerCase() || `sans-courriel-${r.created_at}`
  });
  const paid = (r: any) => r.status === "paid";
  return [
    ...regs.map((r) => form(r, r.is_trial ? "essai" : paid(r) ? "inscription" : "autre")),
    ...boys.map((r) => form(r, "essai")),
    ...sp.map((r) => form(r, paid(r) ? "inscription" : "autre")),
    ...se.map((r) => form(r, paid(r) ? "inscription" : "autre"))
  ];
}

export interface SocialBoardData {
  today: string;
  posts: BoardPost[];
  stats: ChannelStatRow[];
  rows: PlanRow[];
  statuses: ConnectionStatus[];
  references: { usernames: string[]; at: string | null; posts: ReferencePost[] };
  lastSync: string | null;
  /** null : lecture impossible (on montre « — », jamais 0). */
  forms: FamilyForm[] | null;
}

export async function getSocialBoard(scope: SocialScope = "academie"): Promise<SocialBoardData> {
  const today = localDay(new Date());
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - 183 * 86_400_000).toISOString();
  const [posts, stats, rows, statuses, usernames, refPosts, forms] = await Promise.all([
    listBoardPosts(scope),
    listChannelStats(scope),
    listPlanRows(scope),
    connectionStatuses(scope),
    getReferenceUsernames(scope),
    getReferencePosts(scope),
    listFamilyForms(since)
      .then((all) => all.filter((f) => isJpCoachDetail(f.detail) === (scope === "perso")))
      .catch(() => null)
  ]);
  const lastSync = statuses.map((s) => s.lastSyncAt).filter((x): x is string => !!x).sort().at(-1) ?? null;
  return { today, posts, stats, rows, statuses, references: { usernames, ...refPosts }, lastSync, forms };
}


/* ── Saisie à la main (marque personnelle, tant qu'un réseau n'est pas branché) ─────────────────────────────── */

/** Relie toute une publication (même vidéo sur plusieurs réseaux) à la vidéo du calendrier. */
export async function linkGroup(groupId: string, planRowId: string, scope: SocialScope): Promise<void> {
  const { data } = await db().from("marketing_posts").select("id").eq("club_id", scopeId(scope)).eq("group_id", groupId);
  for (const p of (data ?? []) as { id: number }[]) await linkPost(Number(p.id), planRowId, scope);
}

/** Met à jour seulement les chiffres d'une publication entrée à la main (jamais une publication lue chez le réseau). */
export async function setManualStats(id: number, stats: Record<"views" | "likes" | "comments" | "shares" | "saves" | "followers_gained", number | null>, scope: SocialScope): Promise<void> {
  const now = new Date().toISOString();
  const { data, error } = await db().from("marketing_posts").update({ ...stats, stats_updated_at: now, updated_at: now }).eq("club_id", scopeId(scope)).eq("id", id).is("external_id", null).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Cette publication est lue chez le réseau : ses chiffres se mettent à jour tout seuls.");
}

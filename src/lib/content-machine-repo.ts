import { CLUB_ID } from "@/lib/club";
import {
  addDays,
  buildDailyContacts,
  CONTACT_COOLDOWN_DAYS,
  contactMessage,
  draftScripts,
  emailKey,
  HOME_ROUTINE,
  isRegistered,
  learnFrom,
  CONSENT_RULE,
  CONSENT_SHOTS,
  MAGNET_TITLE,
  normalizeMagnet,
  personKey,
  publishBlockers,
  replyIntent,
  sanitizeDraft,
  SCRIPT_SERIES,
  suggestReply,
  torontoDay,
  type ContactCandidate,
  type ContentAgentId,
  type DailyContact,
  type HookIdea,
  type LearnRow,
  type Learnings,
  type MagnetInput,
  type PracticeIdea,
  type ReferenceIdea,
  type ScriptContext,
  type HundredKind,
  type ScriptDraft
} from "@/lib/content-machine";
import { hookIdOf, planResults, referenceHits, type ReferencePost } from "@/lib/social-board-core";
import { linkPost, listBoardPosts, listPlanRows } from "@/lib/social-board-repo";
import {
  connectionStatuses,
  containerStatus,
  createReelContainer,
  publishContainer,
  readInbox,
  sendInboxReply,
  type TrialStrategy
} from "@/lib/social-connect";
import type { SocialScope } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Base de la machine à contenu et à premiers clients (règles : content-machine.ts). Pour le serveur seulement :
 *  pages de l'admin, routes, cron horaire et scripts des tâches programmées de l'app Claude (scripts/agents/). */

function db() {
  return getSupabaseAdminClient() as any;
}

export const REELS_BUCKET = "reels-a-publier";
const CHRISTINE = "Christinedurand.2@hotmail.com";

/* ── Réglages, passages et leçons (app_settings) ──────────────────────── */

export interface MachineSettings {
  /** Permission de publier sur Instagram : JP l'active lui-même. */
  publish: boolean;
  publishBy: string | null;
  publishAt: string | null;
  /** Lire et répondre aux commentaires et messages. */
  community: boolean;
  communityBy: string | null;
  communityAt: string | null;
  /** Agents arrêtés (le bouton Arrêter de chaque agent). */
  paused: Partial<Record<ContentAgentId, boolean>>;
  /** Publier aussi sur Facebook, YouTube et TikTok après le même clic (un interrupteur par réseau, JP seulement). */
  networks: { facebook: boolean; youtube: boolean; tiktok: boolean };
  /** L'app TikTok est vérifiée par TikTok : publication directe (sinon brouillon dans l'appli TikTok). */
  tiktokDirect: boolean;
}

const DEFAULT_SETTINGS: MachineSettings = { publish: false, publishBy: null, publishAt: null, community: false, communityBy: null, communityAt: null, paused: {}, networks: { facebook: false, youtube: false, tiktok: false }, tiktokDirect: false };

export async function readJson<T>(key: string): Promise<{ value: T; at: string } | null> {
  const { data } = await db().from("app_settings").select("value, updated_at").eq("club_id", CLUB_ID).eq("key", key).maybeSingle();
  if (!data?.value) return null;
  try {
    return { value: JSON.parse(data.value) as T, at: data.updated_at };
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function getMachineSettings(): Promise<MachineSettings> {
  const s = await readJson<Partial<MachineSettings>>("machine_contenu");
  return { ...DEFAULT_SETTINGS, ...(s?.value ?? {}), paused: { ...(s?.value?.paused ?? {}) }, networks: { ...DEFAULT_SETTINGS.networks, ...(s?.value?.networks ?? {}) } };
}

export async function setMachineSetting(patch: { publish?: boolean; community?: boolean; pause?: { agent: ContentAgentId; paused: boolean }; network?: { id: "facebook" | "youtube" | "tiktok"; on: boolean }; tiktokDirect?: boolean }, by: string): Promise<MachineSettings> {
  const cur = await getMachineSettings();
  const now = new Date().toISOString();
  const next: MachineSettings = { ...cur, paused: { ...cur.paused }, networks: { ...cur.networks } };
  if (patch.network) next.networks[patch.network.id] = patch.network.on;
  if (patch.tiktokDirect !== undefined) next.tiktokDirect = patch.tiktokDirect;
  if (patch.publish !== undefined) Object.assign(next, { publish: patch.publish, publishBy: by, publishAt: now });
  if (patch.community !== undefined) Object.assign(next, { community: patch.community, communityBy: by, communityAt: now });
  if (patch.pause) next.paused[patch.pause.agent] = patch.pause.paused;
  await writeJson("machine_contenu", next);
  return next;
}

export type AgentRuns = Partial<Record<ContentAgentId, { at: string; summary: string }>>;

export async function getAgentRuns(): Promise<AgentRuns> {
  return (await readJson<AgentRuns>("machine_contenu_passages"))?.value ?? {};
}

export async function recordRun(agent: ContentAgentId, summary: string): Promise<void> {
  const runs = await getAgentRuns();
  runs[agent] = { at: new Date().toISOString(), summary: summary.slice(0, 400) };
  await writeJson("machine_contenu_passages", runs);
}

export async function getLearnings(): Promise<Learnings | null> {
  return (await readJson<Learnings>("agent_apprentissage"))?.value ?? null;
}

/** Les permissions de plus demandées à chaque « Brancher » (JP, 25 déc. 2026 : « que tu sois capable de publier sur mes
 *  différents réseaux ») : publier est demandé d'avance, pour ne pas tout rebrancher plus tard. Une permission ne publie
 *  rien : l'interrupteur de chaque réseau reste éteint et chaque vidéo attend le clic de JP (publishBlockers,
 *  networkBlockers). Répondre aux gens n'est demandé que si JP l'a activé, et jamais pour ses comptes personnels. */
export async function extraScopesFor(id: "meta" | "youtube" | "tiktok", scope: SocialScope = "academie"): Promise<string[]> {
  const { META_COMMUNITY_SCOPES } = await import("@/lib/social-connect");
  const { publishScopesOf } = await import("@/lib/content-agents-core");
  const community = id === "meta" && scope === "academie" && (await getMachineSettings()).community;
  return [...publishScopesOf(id), ...(community ? META_COMMUNITY_SCOPES : [])];
}

/* ── Le scénariste ────────────────────────────────────────────────────── */

export interface ScriptRow {
  id: string;
  title: string;
  hook: string | null;
  message: string | null;
  shots: string | null;
  angle: string | null;
  cta: string | null;
  caption: string | null;
  status: string;
  shootOn: string | null;
  publishOn: string | null;
  publishAt: string | null;
  publishState: string | null;
  trialReel: boolean;
  trialStrategy: TrialStrategy;
  videoPath: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  consentCheckedAt: string | null;
  publishedAt: string | null;
  publishError: string | null;
  igMediaId: string | null;
  postGroupId: string | null;
  family: string | null;
  funnel: string | null;
  inspiration: ScriptDraft["inspiration"] & { faceless?: string; day?: string; by?: string; avatar?: string | null };
  createdAt: string;
  /** Réseaux prévus et état de la publication sur Facebook, YouTube et TikTok (publicateur multi-réseaux). */
  networks: string[];
  networkPosts: Record<string, { state: string; url?: string | null; error?: string | null; privateOnly?: boolean }>;
}

const SCRIPT_COLS =
  "id, title, hook, message, shots, angle, cta, caption, status, shoot_on, publish_on, publish_at, publish_state, trial_reel, trial_strategy, video_path, approved_by, approved_at, consent_checked_at, published_at, publish_error, ig_media_id, ig_container_id, post_group_id, content_family, funnel, inspiration, created_at, networks, network_posts";

/** Les agents dont les scripts passent par la file de publication : le scénariste et le studio avant-après. */
/** Les lignes qui passent par la file des agents (approbation de JP, case d'autorisation, publicateur). */
export const MACHINE_AGENTS = ["scenariste", "avant-apres", "labo", "monteur", "recycleur"];

const toScript = (r: any): ScriptRow => ({
  id: r.id,
  title: r.title,
  hook: r.hook ?? null,
  message: r.message ?? null,
  shots: r.shots ?? null,
  angle: r.angle ?? null,
  cta: r.cta ?? null,
  caption: r.caption ?? null,
  status: r.status,
  shootOn: r.shoot_on ? String(r.shoot_on).slice(0, 10) : null,
  publishOn: r.publish_on ? String(r.publish_on).slice(0, 10) : null,
  publishAt: r.publish_at ?? null,
  publishState: r.publish_state ?? null,
  trialReel: r.trial_reel !== false,
  trialStrategy: r.trial_strategy === "MANUAL" ? "MANUAL" : "SS_PERFORMANCE",
  videoPath: r.video_path ?? null,
  approvedBy: r.approved_by ?? null,
  approvedAt: r.approved_at ?? null,
  consentCheckedAt: r.consent_checked_at ?? null,
  publishedAt: r.published_at ?? null,
  publishError: r.publish_error ?? null,
  igMediaId: r.ig_media_id ?? null,
  postGroupId: r.post_group_id ?? null,
  family: r.content_family ?? null,
  funnel: r.funnel ?? null,
  inspiration: (r.inspiration ?? null) as ScriptRow["inspiration"],
  createdAt: r.created_at,
  networks: r.networks ?? ["instagram"],
  networkPosts: r.network_posts ?? {}
});

export async function listScripts(sinceDays = 21): Promise<ScriptRow[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const { data, error } = await db()
    .from("jp_video_shoots")
    .select(SCRIPT_COLS)
    .eq("club_id", CLUB_ID)
    .in("agent", MACHINE_AGENTS)
    .or(`created_at.gte.${since},publish_state.not.is.null,publish_on.gte.${since.slice(0, 10)}`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toScript);
}

/** La pratique du jour du site (sinon la prochaine dans les 3 jours) : son groupe, son thème et ses exercices. */
async function practiceIdea(): Promise<PracticeIdea | null> {
  const { getKioskPractices, getKioskPlan } = await import("@/lib/kiosk-practice-repo");
  const practices = await getKioskPractices().catch(() => []);
  for (const p of practices) {
    if (!p.activityId) continue;
    const plan = await getKioskPlan(p.activityId).catch(() => null);
    if (!plan) continue;
    const exercises = [...new Set(plan.blocks.map((b) => b.title).filter((t) => t && !/accueil|retour|eau|fin/i.test(t)))];
    if (plan.theme || exercises.length) return { group: p.label, theme: plan.theme?.theme ?? null, exercises: exercises.slice(0, 6) };
  }
  return null;
}

/** Combien de filles ont l'autorisation photo (`players.image_consent`) : presque aucune, d'où les formats sans visage. */
export async function getPhotoConsentCount(): Promise<{ withConsent: number; total: number } | null> {
  const [a, b] = await Promise.all([
    db().from("players").select("id", { count: "exact", head: true }).eq("image_consent", true),
    db().from("players").select("id", { count: "exact", head: true })
  ]);
  if (a.error || b.error || a.count == null || b.count == null) return null;
  return { withConsent: a.count, total: b.count };
}

/** La règle de l'autorisation photo telle que le scénariste la reçoit. */
export async function consentBrief(): Promise<string> {
  const c = await getPhotoConsentCount();
  const n = c ? `${c.withConsent} filles sur ${c.total} ont l'autorisation photo` : "Presque aucune fille n'a l'autorisation photo";
  return `${n} : écris pour des plans où aucune fille n'est reconnaissable (${CONSENT_SHOTS}). ${CONSENT_RULE}`;
}

/** Tout ce que le scénariste reçoit le matin (aussi donné en JSON à la tâche programmée de l'app Claude). */
export async function getScriptContext(now = new Date()): Promise<ScriptContext & { exampleHooks: HookIdea[] }> {
  const day = torontoDay(now);
  const [rows, refs, practice, learnings, used, avatar] = await Promise.all([
    listPlanRows(),
    readJson<ReferencePost[]>("reseaux_references_lus"),
    practiceIdea(),
    getLearnings(),
    listScripts(120).catch(() => []),
    // L'avatar vivant (avatar-repo.ts) : les douleurs les plus nommées par les parents, dans leurs mots.
    import("@/lib/avatar-repo").then((m) => m.getAvatarBrief()).catch(() => null)
  ]);
  const usedHooks = new Set(used.map((s) => (s.title.match(/crochet (C\d{3})/)?.[1] ?? null)).filter(Boolean));
  const upcoming = rows
    .filter((r) => r.publishOn && r.publishOn >= day && hookIdOf(r.title) && r.hook)
    .sort((a, b) => (a.publishOn ?? "").localeCompare(b.publishOn ?? ""));
  const seen = new Set<string>();
  const hooks: HookIdea[] = [];
  for (const r of upcoming) {
    const id = hookIdOf(r.title)!;
    if (seen.has(id) || usedHooks.has(id)) continue;
    seen.add(id);
    hooks.push({ hookId: id, text: r.hook!, family: r.family, funnel: r.funnel });
  }
  const references: ReferenceIdea[] = referenceHits(refs?.value ?? [], 2, 12).map((h) => ({ username: h.username, permalink: h.permalink, caption: h.caption, mediaType: h.mediaType, times: h.times, metric: h.metric }));
  return { day, hooks: hooks.slice(0, 3), exampleHooks: hooks.slice(0, 9), references, practice, learnings, avatar: avatar ? { who: avatar.who, targets: avatar.targets } : null };
}

/** Prochain jour de tournage du calendrier (lundi ou jeudi, SHOOT_DAYS) : aujourd'hui si c'en est un. */
const nextShootDay = (day: string) => {
  let d = day;
  for (let i = 0; i < 7; i++) {
    const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (dow === 1 || dow === 4) return d;
    d = addDays(d, 1);
  }
  return d;
};

/** Le scénariste du matin. `drafts` : les scripts écrits par la tâche programmée de l'app Claude (sinon, les scripts
 *  sans IA de draftScripts). Une seule fournée par jour : refaite seulement si personne n'y a encore touché. */
export async function runScenariste(opts: { drafts?: unknown[]; by?: string; now?: Date; fillOnly?: boolean } = {}): Promise<{ created: number; replaced: number; skipped: boolean; scripts: ScriptDraft[] }> {
  const settings = await getMachineSettings();
  if (settings.paused.scenariste) return { created: 0, replaced: 0, skipped: true, scripts: [] };
  const ctx = await getScriptContext(opts.now);
  const base = draftScripts(ctx);
  const scripts = opts.drafts?.length ? base.map((b, i) => sanitizeDraft(opts.drafts![i], b)) : base;
  const { data: today } = await db().from("jp_video_shoots").select("id, status, publish_state, video_path").eq("club_id", CLUB_ID).eq("agent", "scenariste").filter("inspiration->>day", "eq", ctx.day);
  const untouched = ((today ?? []) as any[]).filter((r) => r.status === "idee" && !r.publish_state && !r.video_path);
  if ((today ?? []).length && untouched.length !== (today ?? []).length) return { created: 0, replaced: 0, skipped: true, scripts };
  // Le secours sans IA (cron reseaux, vers 7 h 20) ne remplit qu'un jour vide : il ne remplace jamais les scripts que
  // Claude a écrits à 7 h (avant le 16 déc. 2026, il les aurait effacés parce qu'ils étaient « intacts »).
  if (opts.fillOnly && (today ?? []).length) return { created: 0, replaced: 0, skipped: true, scripts };
  if (untouched.length) await db().from("jp_video_shoots").delete().in("id", untouched.map((r) => r.id));
  const shootOn = nextShootDay(ctx.day);
  const rows = scripts.map((s, i) => ({
    club_id: CLUB_ID,
    account: "newvalkyria",
    series: SCRIPT_SERIES,
    agent: "scenariste",
    status: "idee",
    title: s.title,
    hook: s.hook,
    message: s.body,
    shots: s.shots,
    angle: s.angle,
    cta: s.cta,
    caption: s.caption,
    format: "reel30",
    post_kind: "essai",
    funnel: s.funnel,
    content_family: s.family,
    networks: ["instagram"],
    shoot_on: shootOn,
    people: "Personne à l'écran (sans visage) ; filles seulement avec l'autorisation de la famille",
    sort_order: i,
    trial_reel: true,
    inspiration: { ...(s.inspiration ?? {}), faceless: s.format, day: ctx.day, by: opts.by ?? "Scénariste (sans IA)", avatar: s.target }
  }));
  const { error } = await db().from("jp_video_shoots").insert(rows);
  if (error) throw new Error(error.message);
  await recordRun("scenariste", `${rows.length} scripts pour le tournage du ${shootOn}${opts.drafts?.length ? " (réécrits par Claude)" : ""}.`);
  return { created: rows.length, replaced: untouched.length, skipped: false, scripts };
}

export async function updateScript(id: string, patch: { title?: string; hook?: string; message?: string; shots?: string; caption?: string; cta?: string; status?: string }): Promise<void> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) row[k] = v;
  const { error } = await db().from("jp_video_shoots").update(row).eq("club_id", CLUB_ID).eq("id", id).in("agent", MACHINE_AGENTS);
  if (error) throw new Error(error.message);
}

export async function deleteScript(id: string): Promise<void> {
  const { data } = await db().from("jp_video_shoots").select("publish_state").eq("club_id", CLUB_ID).eq("id", id).in("agent", MACHINE_AGENTS).maybeSingle();
  if (data?.publish_state === "publie" || data?.publish_state === "en_traitement") throw new Error("Ce reel est déjà parti chez Instagram.");
  await db().from("jp_video_shoots").delete().eq("club_id", CLUB_ID).eq("id", id).in("agent", MACHINE_AGENTS);
}

/* ── Le publicateur ───────────────────────────────────────────────────── */

async function getScript(id: string): Promise<(ScriptRow & { igContainerId: string | null }) | null> {
  const { data } = await db().from("jp_video_shoots").select(SCRIPT_COLS).eq("club_id", CLUB_ID).eq("id", id).in("agent", MACHINE_AGENTS).maybeSingle();
  return data ? { ...toScript(data), igContainerId: data.ig_container_id ?? null } : null;
}

/** Adresse de dépôt de la vidéo montée (envoi direct au stockage privé, comme les vidéos de progression). */
export async function reelUploadUrl(id: string, fileName: string): Promise<{ path: string; token: string; signedUrl: string }> {
  const ext = (fileName.match(/\.(mp4|mov|m4v)$/i)?.[1] ?? "mp4").toLowerCase();
  const path = `${id}/${Date.now()}.${ext}`;
  const { data, error } = await db().storage.from(REELS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Dépôt impossible.");
  return { path, token: data.token, signedUrl: data.signedUrl };
}

/** Prépare un reel : vidéo déposée, légende, heure, reel d'essai ou non. Toute modification retire l'approbation. */
export async function prepareReel(id: string, patch: { videoPath?: string; caption?: string; publishAt?: string | null; trialReel?: boolean; trialStrategy?: TrialStrategy }): Promise<void> {
  const cur = await getScript(id);
  if (!cur) throw new Error("Script introuvable.");
  if (cur.publishState === "publie" || cur.publishState === "en_traitement") throw new Error("Ce reel est déjà parti chez Instagram.");
  const row: Record<string, unknown> = { updated_at: new Date().toISOString(), approved_at: null, approved_by: null, consent_checked_at: null, publish_error: null };
  if (patch.videoPath !== undefined) {
    if (!patch.videoPath.startsWith(`${id}/`)) throw new Error("Vidéo invalide.");
    row.video_path = patch.videoPath;
    row.status = "monte";
  }
  if (patch.caption !== undefined) row.caption = patch.caption.slice(0, 2200);
  if (patch.publishAt !== undefined) {
    row.publish_at = patch.publishAt;
    row.publish_on = patch.publishAt ? torontoDay(patch.publishAt) : null;
  }
  if (patch.trialReel !== undefined) row.trial_reel = patch.trialReel;
  if (patch.trialStrategy !== undefined) row.trial_strategy = patch.trialStrategy;
  row.publish_state = "pret";
  const { error } = await db().from("jp_video_shoots").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

async function metaConnected(): Promise<boolean> {
  return (await connectionStatuses()).some((s) => s.id === "meta" && s.connected);
}

/** « Approuver » : le clic de JP. Refusé tant qu'il manque la vidéo, la légende ou l'heure. */
export async function approveReel(id: string, by: string, consent: boolean): Promise<string[]> {
  if (!consent) throw new Error(`Coche d'abord : « ${CONSENT_RULE} »`);
  const cur = await getScript(id);
  if (!cur) throw new Error("Script introuvable.");
  const missing = [!cur.videoPath && "la vidéo montée", !cur.caption?.trim() && "la légende", !cur.publishAt && "l'heure de publication"].filter(Boolean);
  if (missing.length) throw new Error(`Il manque ${missing.join(", ")}.`);
  const now = new Date().toISOString();
  await db().from("jp_video_shoots").update({ publish_state: "approuve", approved_at: now, approved_by: by, consent_checked_at: now, publish_error: null, updated_at: now }).eq("id", id);
  const settings = await getMachineSettings();
  return publishBlockers({ now: new Date(), publishEnabled: settings.publish, metaConnected: await metaConnected(), videoPath: cur.videoPath, caption: cur.caption, publishAt: cur.publishAt, approvedAt: now, consentCheckedAt: now, state: "approuve" }, { ignoreTime: true });
}

export async function unapproveReel(id: string): Promise<void> {
  await db().from("jp_video_shoots").update({ publish_state: "pret", approved_at: null, approved_by: null, consent_checked_at: null, updated_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", id).eq("publish_state", "approuve");
}

async function setPublish(id: string, row: Record<string, unknown>): Promise<void> {
  await db().from("jp_video_shoots").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id);
}

/** Publie un reel approuvé dont l'heure est arrivée (ou continue un reel qu'Instagram traitait encore). */
async function publishOne(s: ScriptRow & { igContainerId: string | null }, settings: MachineSettings, connected: boolean, now: Date, trialsToday = 0): Promise<string> {
  if (s.publishState === "en_traitement" && s.igContainerId) {
    const status = await containerStatus(s.igContainerId);
    if (status === "FINISHED") {
      const { mediaId, permalink } = await publishContainer(s.igContainerId);
      await setPublish(s.id, { publish_state: "publie", status: "publie", ig_media_id: mediaId, published_at: now.toISOString(), note: permalink });
      return "publie";
    }
    if (status === "ERROR" || status === "EXPIRED") {
      await setPublish(s.id, { publish_state: "erreur", publish_error: `Instagram : ${status === "ERROR" ? "la vidéo est refusée (format, durée ou poids)" : "le dépôt a expiré"}.`, ig_container_id: null });
      return "erreur";
    }
    return "en_traitement";
  }
  const blockers = publishBlockers({ now, publishEnabled: settings.publish, metaConnected: connected, videoPath: s.videoPath, caption: s.caption, publishAt: s.publishAt, approvedAt: s.approvedAt, consentCheckedAt: s.consentCheckedAt, state: s.publishState, trialReel: s.trialReel, trialsToday });
  if (blockers.length) return "attente";
  const { data } = await db().storage.from(REELS_BUCKET).createSignedUrl(s.videoPath!, 3 * 3600);
  if (!data?.signedUrl) throw new Error("Lien de la vidéo impossible.");
  const containerId = await createReelContainer({ videoUrl: data.signedUrl, caption: s.caption!, trial: s.trialReel, strategy: s.trialStrategy });
  await setPublish(s.id, { publish_state: "en_traitement", ig_container_id: containerId });
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    const status = await containerStatus(containerId);
    if (status === "FINISHED") {
      const { mediaId, permalink } = await publishContainer(containerId);
      await setPublish(s.id, { publish_state: "publie", status: "publie", ig_media_id: mediaId, published_at: new Date().toISOString(), note: permalink });
      return "publie";
    }
    if (status === "ERROR" || status === "EXPIRED") break;
  }
  return "en_traitement";
}

/** Le passage horaire du publicateur (cron mcs-robot) : seulement les reels approuvés par JP. */
export async function publishDueReels(now = new Date(), onlyId?: string): Promise<{ published: number; waiting: number; errors: string[] }> {
  const out = { published: 0, waiting: 0, errors: [] as string[] };
  const settings = await getMachineSettings();
  if (settings.paused.publicateur || !settings.publish) return out;
  const connected = await metaConnected();
  let q = db().from("jp_video_shoots").select(SCRIPT_COLS).eq("club_id", CLUB_ID).in("agent", MACHINE_AGENTS).in("publish_state", ["approuve", "en_traitement"]);
  if (onlyId) q = q.eq("id", onlyId);
  const { data } = await q;
  // Reels d'essai déjà partis aujourd'hui (ou en traitement chez Instagram) : 2 par jour au plus.
  const day = torontoDay(now);
  const { data: sent } = await db().from("jp_video_shoots").select("published_at, publish_state").eq("club_id", CLUB_ID).eq("trial_reel", true).in("publish_state", ["publie", "en_traitement"]);
  let trialsToday = ((sent ?? []) as any[]).filter((x) => x.publish_state === "en_traitement" || (x.published_at && torontoDay(new Date(x.published_at)) === day)).length;
  for (const r of (data ?? []) as any[]) {
    const s = { ...toScript(r), igContainerId: r.ig_container_id ?? null };
    try {
      const res = await publishOne(s, settings, connected, now, trialsToday);
      if ((res === "publie" || res === "en_traitement") && s.trialReel && s.publishState !== "en_traitement") trialsToday++;
      if (res === "publie") out.published++;
      else out.waiting++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "erreur";
      out.errors.push(msg);
      await setPublish(s.id, { publish_state: "erreur", publish_error: msg.slice(0, 400) });
    }
  }
  if (out.published || out.errors.length) await recordRun("publicateur", `${out.published} publié${out.published > 1 ? "s" : ""}${out.errors.length ? `, ${out.errors.length} erreur(s)` : ""}.`);
  return out;
}

/** « Publier maintenant » : l'heure devient maintenant et le reel part tout de suite (s'il est approuvé). */
export async function publishReelNow(id: string): Promise<{ published: number; waiting: number; errors: string[] }> {
  const cur = await getScript(id);
  if (!cur?.approvedAt) throw new Error("Approuve d'abord ce reel.");
  const now = new Date();
  const settings = await getMachineSettings();
  const blockers = publishBlockers({ now, publishEnabled: settings.publish, metaConnected: await metaConnected(), videoPath: cur.videoPath, caption: cur.caption, publishAt: cur.publishAt, approvedAt: cur.approvedAt, consentCheckedAt: cur.consentCheckedAt, state: cur.publishState }, { ignoreTime: true });
  if (blockers.length) throw new Error(`Pas encore possible : ${blockers.join(" ")}`);
  await setPublish(id, { publish_at: now.toISOString(), publish_on: torontoDay(now) });
  return publishDueReels(now, id);
}

/* ── L'apprentissage ─────────────────────────────────────────────────── */

/** Le soir : relie chaque reel publié à sa publication lue chez Instagram, puis tire la leçon de tous les reels
 *  (reels d'essai et calendrier) des 14 derniers jours. La leçon nourrit le scénariste du lendemain. */
export async function runApprentissage(now = new Date()): Promise<Learnings | null> {
  const settings = await getMachineSettings();
  if (settings.paused.apprentissage) return getLearnings();
  const posts = await listBoardPosts();
  const { data: published } = await db().from("jp_video_shoots").select("id, ig_media_id, post_group_id").eq("club_id", CLUB_ID).in("agent", MACHINE_AGENTS).not("ig_media_id", "is", null);
  for (const r of (published ?? []) as any[]) {
    const p = posts.find((x) => x.network === "instagram" && x.external_id === r.ig_media_id);
    if (p && p.group_id !== r.post_group_id) await linkPost(p.id, r.id).catch(() => undefined);
  }
  const rows = await listPlanRows();
  const results = planResults(rows, await listBoardPosts());
  const { data: extra } = await db().from("jp_video_shoots").select("id, cta, inspiration").eq("club_id", CLUB_ID).in("id", rows.map((r) => r.id));
  const extraById = new Map(((extra ?? []) as any[]).map((e) => [e.id, e]));
  const learnRows: LearnRow[] = results
    .filter((r) => r.posts.length)
    .map((r) => ({
      title: r.row.title,
      hook: r.row.hook,
      family: r.row.family,
      cta: extraById.get(r.row.id)?.cta ?? null,
      format: extraById.get(r.row.id)?.inspiration?.faceless ?? null,
      publishOn: r.row.publishOn,
      views: r.views,
      retention: r.retention
    }));
  const learnings = learnFrom(learnRows, torontoDay(now));
  await writeJson("agent_apprentissage", learnings);
  await recordRun("apprentissage", learnings.sample ? `${learnings.sample} reels lus, ${learnings.rules.length} leçon${learnings.rules.length > 1 ? "s" : ""}.` : "Aucun reel publié avec des vues pour l'instant.");
  return learnings;
}

/* ── La communauté ───────────────────────────────────────────────────── */

export interface InboxItem {
  id: string;
  kind: "commentaire" | "message";
  author: string | null;
  text: string;
  receivedAt: string | null;
  mediaPermalink: string | null;
  mediaCaption: string | null;
  intent: string | null;
  suggestedReply: string | null;
  replyText: string | null;
  status: "a_valider" | "envoye" | "ignore" | "erreur";
  validatedBy: string | null;
  sentAt: string | null;
  error: string | null;
}

export async function listInbox(limit = 80): Promise<InboxItem[]> {
  const { data, error } = await db()
    .from("social_inbox")
    .select("id, kind, author, text, received_at, media_permalink, media_caption, intent, suggested_reply, reply_text, status, validated_by, sent_at, error")
    .eq("club_id", CLUB_ID)
    .order("received_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    kind: r.kind,
    author: r.author,
    text: r.text,
    receivedAt: r.received_at,
    mediaPermalink: r.media_permalink,
    mediaCaption: r.media_caption,
    intent: r.intent,
    suggestedReply: r.suggested_reply,
    replyText: r.reply_text,
    status: r.status,
    validatedBy: r.validated_by,
    sentAt: r.sent_at,
    error: r.error
  }));
}

/** Lit les commentaires et messages (seulement si JP a activé la communauté) et prépare une réponse pour chacun. */
export async function syncInbox(): Promise<{ added: number; warnings: string[] }> {
  const settings = await getMachineSettings();
  if (!settings.community || settings.paused.communaute) return { added: 0, warnings: [] };
  if (!(await metaConnected())) return { added: 0, warnings: ["Instagram n'est pas branché."] };
  const { items, warnings } = await readInbox({ messages: true });
  let added = 0;
  for (const it of items) {
    const intent = replyIntent(it.text);
    const { error, data } = await db()
      .from("social_inbox")
      .upsert(
        {
          club_id: CLUB_ID,
          network: it.network,
          kind: it.kind,
          external_id: it.externalId,
          thread_id: it.threadId,
          media_permalink: it.mediaPermalink,
          media_caption: it.mediaCaption?.slice(0, 500) ?? null,
          author: it.author,
          author_id: it.authorId,
          text: it.text.slice(0, 2000),
          received_at: it.receivedAt,
          intent,
          suggested_reply: suggestReply(intent, it.author, it.kind)
        },
        { onConflict: "club_id,network,external_id", ignoreDuplicates: true }
      )
      .select("id");
    if (!error && data?.length) added++;
  }
  await recordRun("communaute", `${added} nouveau${added > 1 ? "x" : ""} commentaire${added > 1 ? "s" : ""} ou message${added > 1 ? "s" : ""} à répondre.`);
  return { added, warnings };
}

/** Le clic de JP ou de la gérante : la réponse (corrigée ou non) part chez Instagram. */
export async function sendReply(id: string, text: string, by: string): Promise<void> {
  const settings = await getMachineSettings();
  if (!settings.community) throw new Error("La communauté n'est pas activée (Agents du contenu › Réglages).");
  const { data: it } = await db().from("social_inbox").select("id, kind, external_id, author_id, status").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!it) throw new Error("Commentaire introuvable.");
  if (it.status === "envoye") throw new Error("Déjà répondu.");
  const reply = text.trim();
  if (!reply) throw new Error("La réponse est vide.");
  try {
    await sendInboxReply({ kind: it.kind, externalId: it.external_id, authorId: it.author_id }, reply);
    await db().from("social_inbox").update({ status: "envoye", reply_text: reply, validated_by: by, sent_at: new Date().toISOString(), error: null, updated_at: new Date().toISOString() }).eq("id", id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "erreur";
    await db().from("social_inbox").update({ status: "erreur", reply_text: reply, validated_by: by, error: msg.slice(0, 400), updated_at: new Date().toISOString() }).eq("id", id);
    throw new Error(msg);
  }
}

export async function ignoreInbox(id: string, by: string): Promise<void> {
  await db().from("social_inbox").update({ status: "ignore", validated_by: by, updated_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", id);
}

/* ── Les 10 contacts du jour ─────────────────────────────────────────── */

interface ContactsState {
  day: string;
  items: DailyContact[];
  done: Record<string, { at: string; by: string }>;
  /** Clés contactées ces 30 derniers jours (pour les fiches sans courriel). */
  history: { key: string; day: string }[];
  /** Règle des 100 : gestes du jour comptés à la main (les contacts du jour s'ajoutent aux messages). */
  actions?: Partial<Record<HundredKind, number>>;
  /** Total de la règle des 100 de chaque jour (60 derniers jours), pour le rapport du lundi. */
  log?: Record<string, number>;
}

/** Note le total du jour de la règle des 100 (gestes comptés + contacts du jour envoyés). */
function logHundred(state: ContactsState): void {
  const total = Object.values(state.actions ?? {}).reduce((a, b) => a + (b ?? 0), 0) + Object.keys(state.done ?? {}).length;
  const log = Object.fromEntries(Object.entries(state.log ?? {}).filter(([d]) => d >= addDays(state.day, -60)));
  state.log = { ...log, [state.day]: total };
}

/** Le total de la règle des 100 de chaque jour, pour le rapport du lundi. */
export async function getHundredLog(): Promise<Record<string, number>> {
  const saved = (await readJson<ContactsState>("contacts_du_jour"))?.value ?? null;
  return saved?.log ?? {};
}

const contactKey = (c: Pick<ContactCandidate, "parentEmail" | "girl" | "lastName">) => emailKey(c.parentEmail) || `p:${personKey(c.girl, c.lastName)}`;

async function paidGirls(): Promise<{ firstName: string | null; lastName: string | null; parentEmail: string | null }[]> {
  const cols = "player_first_name, player_last_name, parent_email";
  const [{ data: a }, { data: b }, { data: c }] = await Promise.all([
    db().from("registrations").select(cols).eq("status", "paid").neq("season_id", "demo"),
    db().from("session_program_registrations").select(cols).eq("status", "paid"),
    db().from("sport_etudes_registrations").select(cols).eq("status", "paid")
  ]);
  return [...(a ?? []), ...(b ?? []), ...(c ?? [])].map((r: any) => ({ firstName: r.player_first_name, lastName: r.player_last_name, parentEmail: r.parent_email }));
}

/** Toutes les familles possibles, vérifiées par le nom de la joueuse ET le courriel du parent. */
async function contactCandidates(now: Date): Promise<ContactCandidate[]> {
  const { getActiveSeasonId } = await import("@/lib/season-admin-repo");
  const { getRetargetGirls } = await import("@/lib/retarget-prospects-repo");
  const { listProspects } = await import("@/lib/trial-prospects-repo");
  const { isOpenProspect, prospectName } = await import("@/lib/trial-prospects");
  const seasonId = await getActiveSeasonId();
  const [paid, { data: regs }, retarget, prospects] = await Promise.all([
    paidGirls(),
    db().from("registrations").select("id, status, is_trial, created_at, player_first_name, player_last_name, parent_name, parent_email, parent_phone").eq("season_id", seasonId ?? "-"),
    getRetargetGirls(now).catch(() => []),
    listProspects().catch(() => [])
  ]);
  const out: ContactCandidate[] = [];
  const all = (regs ?? []) as any[];
  for (const r of all.filter((x) => x.status === "paid" && !x.is_trial))
    out.push({ key: `reg:${r.id}`, kind: "famille-actuelle", girl: r.player_first_name ?? "", lastName: r.player_last_name, parentName: r.parent_name, parentEmail: r.parent_email, parentPhone: r.parent_phone, context: "Inscrite cette saison" });
  for (const r of all.filter((x) => x.is_trial && x.status !== "paid")) {
    const c: ContactCandidate = { key: `essai:${r.id}`, kind: "essai", girl: r.player_first_name ?? "", lastName: r.player_last_name, parentName: r.parent_name, parentEmail: r.parent_email, parentPhone: r.parent_phone, context: `Essai demandé le ${torontoDay(r.created_at)}` };
    if (!isRegistered(c, paid)) out.push(c);
  }
  for (const g of retarget) {
    const [first, ...rest] = g.name.split(" ");
    const c: ContactCandidate = {
      key: `recibler:${g.id}`,
      kind: g.reason === "pas-paye" ? "prospect" : "ancienne-famille",
      girl: first ?? "",
      lastName: rest.join(" ") || null,
      parentName: g.parentName,
      parentEmail: g.parentEmail,
      parentPhone: g.parentPhone,
      context: g.reason === "pas-paye" ? "Formulaire rempli, pas payé" : g.reason === "annulee" ? "Inscription annulée" : "Pas disponible cette saison"
    };
    if (!isRegistered(c, paid)) out.push(c);
  }
  for (const p of prospects.filter(isOpenProspect)) {
    const routine = p.notes.some((n) => /routine de 10 minutes/i.test(n.text));
    const c: ContactCandidate = {
      key: `prospect:${p.id}`,
      kind: /christine/i.test(p.owner) ? "christine" : "prospect",
      girl: p.firstName || prospectName(p),
      lastName: p.firstName ? p.lastName : null,
      parentName: p.parentName,
      parentEmail: p.parentEmail,
      parentPhone: p.parentPhone,
      context: routine ? "Routine de 10 minutes demandée" : p.nextStep ?? (p.via ? `Par ${p.via}` : "Fille à suivre"),
      prospectId: p.id
    };
    if (!isRegistered(c, paid)) out.push(c);
  }
  return out;
}

async function recentlyContacted(now: Date, history: { key: string; day: string }[]): Promise<Set<string>> {
  const since = new Date(now.getTime() - CONTACT_COOLDOWN_DAYS * 86_400_000).toISOString();
  const { data } = await db().from("outreach_log").select("parent_email, player_name").gte("sent_at", since).limit(5000);
  const set = new Set<string>();
  for (const l of (data ?? []) as any[]) {
    if (l.parent_email) set.add(emailKey(l.parent_email));
    if (l.player_name) set.add(`p:${personKey(l.player_name, null)}`);
  }
  const sinceDay = torontoDay(since);
  for (const h of history) if (h.day >= sinceDay) set.add(h.key);
  return set;
}

/** La liste du jour : gardée telle quelle toute la journée (refaite seulement le lendemain ou sur demande). */
export async function getDailyContacts(opts: { refresh?: boolean; now?: Date } = {}): Promise<ContactsState> {
  const now = opts.now ?? new Date();
  const day = torontoDay(now);
  const saved = (await readJson<ContactsState>("contacts_du_jour"))?.value ?? null;
  if (saved && saved.day === day && !opts.refresh) return saved;
  const history = (saved?.history ?? []).filter((h) => h.day >= addDays(day, -30));
  const settings = await getMachineSettings();
  if (settings.paused.contacts) return { day, items: [], done: {}, history, actions: saved && saved.day === day ? saved.actions : {}, log: saved?.log ?? {} };
  const candidates = await contactCandidates(now);
  const keep = saved && saved.day === day ? saved.items.filter((i) => saved.done[i.key]) : [];
  const exclude = await recentlyContacted(now, history);
  for (const k of keep) exclude.add(contactKey(k));
  const list = buildDailyContacts(candidates, exclude, day).slice(0, Math.max(0, 10 - keep.length));
  const { getTrialInviteUrl } = await import("@/lib/referrals-repo");
  for (const c of list)
    if (c.kind === "famille-actuelle" && c.parentEmail) {
      c.inviteUrl = await getTrialInviteUrl(c.parentEmail, c.parentName).catch(() => null);
      c.message = contactMessage(c);
    }
  const state: ContactsState = { day, items: [...keep, ...list], done: saved && saved.day === day ? saved.done : {}, history, actions: saved && saved.day === day ? (saved.actions ?? {}) : {}, log: saved?.log ?? {} };
  await writeJson("contacts_du_jour", state);
  await recordRun("contacts", `${state.items.length} familles à joindre aujourd'hui.`);
  return state;
}

/** +1 (ou −1 pour corriger) à un geste de la règle des 100. */
export async function countHundred(kind: HundredKind, delta: 1 | -1): Promise<Partial<Record<HundredKind, number>>> {
  const state = await getDailyContacts();
  const actions = { ...(state.actions ?? {}) };
  actions[kind] = Math.max(0, (actions[kind] ?? 0) + delta);
  state.actions = actions;
  logHundred(state);
  await writeJson("contacts_du_jour", state);
  return actions;
}

/** « C'est envoyé » : noté dans le journal des relances (ou au fil de la fiche de prospect), une ligne par joueuse. */
export async function markContactDone(key: string, by: string): Promise<void> {
  const state = await getDailyContacts();
  const c = state.items.find((i) => i.key === key);
  if (!c) throw new Error("Contact introuvable dans la liste du jour.");
  if (state.done[key]) return;
  const girl = `${c.girl} ${c.lastName ?? ""}`.trim();
  if (c.parentEmail)
    await (await import("@/lib/outreach")).logOutreach({
      parentEmail: c.parentEmail,
      parentName: c.parentName,
      playerName: girl || null,
      campaign: `contacts-du-jour:${c.kind}`,
      subject: "Contact du jour",
      kind: "relance",
      notes: `${c.channel === "texto" ? "Texto" : "Courriel"} envoyé par ${by} : ${c.message.slice(0, 600)}`
    });
  if (c.prospectId) await (await import("@/lib/trial-prospects-repo")).addProspectNote({ id: c.prospectId, text: `Contact du jour (${c.channel}) : ${c.message.slice(0, 300)}`, actor: by });
  state.done[key] = { at: new Date().toISOString(), by };
  state.history.push({ key: contactKey(c), day: state.day });
  logHundred(state);
  await writeJson("contacts_du_jour", state);
}

/* ── L'aimant à prospects : la routine de 10 minutes ─────────────────── */

export async function getHomeRoutine(): Promise<{ gesture: string; minutes: number; tip: string; execution: string | null }[]> {
  const names = [...new Set(HOME_ROUTINE.map((r) => r.gesture))];
  const { data } = await db().from("method_gestures").select("name, execution").in("name", names);
  const byName = new Map(((data ?? []) as any[]).map((g) => [g.name, g.execution as string | null]));
  return HOME_ROUTINE.map((r) => ({ ...r, execution: byName.get(r.gesture) ?? null }));
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Une famille laisse ses coordonnées : une fiche de prospect (tâche « appeler demain » de JP), ou une note sur la fiche
 *  qu'elle a déjà. Une fille déjà inscrite ne devient jamais prospect. */
export async function recordLead(
  v: { parentName: string | null; parentEmail: string; girlFirstName: string | null; birthYear: number | null; parentPhone?: string | null },
  o: { note: string; via: string; nextStep: string; source: string; actor: string }
): Promise<{ registered: boolean; prospectId: string | null }> {
  const paid = await paidGirls();
  // Sans prénom, le courriel du parent suffit : une famille déjà cliente n'est pas un prospect.
  if (v.girlFirstName ? isRegistered({ girl: v.girlFirstName, lastName: null, parentEmail: v.parentEmail }, paid) : paid.some((p) => emailKey(p.parentEmail) === emailKey(v.parentEmail))) return { registered: true, prospectId: null };
  const { listProspects, saveProspect, addProspectNote } = await import("@/lib/trial-prospects-repo");
  const existing = (await listProspects()).find((p) => emailKey(p.parentEmail) === v.parentEmail);
  if (existing) return { registered: false, prospectId: (await addProspectNote({ id: existing.id, text: o.note, actor: o.actor })).id };
  const saved = await saveProspect({
    patch: {
      firstName: v.girlFirstName ?? "",
      via: v.girlFirstName ? null : o.via,
      birthYear: v.birthYear,
      parentName: v.parentName,
      parentEmail: v.parentEmail,
      ...(v.parentPhone ? { parentPhone: v.parentPhone } : {}),
      owner: "JP",
      status: "a-contacter",
      nextStep: o.nextStep,
      nextStepOn: addDays(torontoDay(new Date()), 1),
      source: o.source
    },
    note: o.note,
    actor: o.actor
  });
  return { registered: false, prospectId: saved.id };
}

/** Un parent demande la routine : une fiche de prospect (ou une note sur sa fiche s'il en a déjà une), la tâche
 *  « appeler demain » de JP, et la routine par courriel (Christine en copie). Une fille déjà inscrite reçoit la
 *  routine sans devenir prospect. */
export async function createMagnetLead(input: MagnetInput & { source?: string | null; sourceDetail?: string | null }): Promise<{ ok: true; registered: boolean } | { ok: false; error: string }> {
  const n = normalizeMagnet(input);
  if (!n.ok) return n;
  const v = n.value;
  const { registered } = await recordLead(v, {
    note: `Routine de 10 minutes demandée (aimant à prospects)${input.sourceDetail ? ` · ${input.sourceDetail}` : ""}.`,
    via: "Routine de 10 minutes (aimant)",
    nextStep: "Appeler ou texter : a demandé la routine de 10 minutes",
    source: input.source ?? "reseaux",
    actor: "Aimant à prospects"
  });
  const routine = await getHomeRoutine();
  const url = "https://www.newvalkyria.com/routine-maison";
  const html = `<p>Bonjour${v.parentName ? ` ${esc(v.parentName.split(" ")[0])}` : ""},</p>
<p>Voici ${esc(MAGNET_TITLE.toLowerCase())}${v.girlFirstName ? ` pour ${esc(v.girlFirstName)}` : ""}. Un ballon, un petit espace, 10 minutes : une minute par geste, 3 ou 4 fois par semaine.</p>
<ol>${routine.map((r) => `<li><strong>${esc(r.gesture)}</strong> (${r.minutes} min) : ${esc(r.execution ?? r.tip)} <em>${esc(r.tip)}</em></li>`).join("")}</ol>
<p>La routine reste ici, avec les explications : <a href="${url}">${url}</a></p>
<p>Et si elle veut essayer une vraie pratique avec des filles de son âge, l'essai est gratuit : <a href="https://www.newvalkyria.com/inscription/essai?source=reseaux">réserver l'essai</a>.</p>`;
  const { getResendClient } = await import("@/lib/resend");
  await getResendClient()
    .emails.send({ to: v.parentEmail, cc: CHRISTINE, subject: MAGNET_TITLE, html } as never)
    .catch(() => null);
  return { ok: true, registered };
}

/** Les demandes de la routine, pour l'écran des contacts du jour. */
export async function magnetLeads(days = 30): Promise<{ count: number; last: { name: string; at: string }[] }> {
  const { listProspects } = await import("@/lib/trial-prospects-repo");
  const { prospectName } = await import("@/lib/trial-prospects");
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const leads = (await listProspects()).filter((p) => p.notes.some((n) => /routine de 10 minutes demandée/i.test(n.text) && n.at >= since));
  return { count: leads.length, last: leads.slice(0, 5).map((p) => ({ name: prospectName(p), at: p.createdAt })) };
}

/** Le passage horaire (cron mcs-robot) : publier ce que JP a approuvé, lire les commentaires. */
export async function runContentMachineHourly(now = new Date()): Promise<string> {
  const pub = await publishDueReels(now).catch((e) => ({ published: 0, waiting: 0, errors: [e instanceof Error ? e.message : "erreur"] }));
  // Le publicateur multi-réseaux : Facebook, YouTube, TikTok, après le même clic de JP.
  const others = await (await import("@/lib/content-agents-repo")).publishNetworksDue(now).catch((e) => ({ published: 0, errors: [e instanceof Error ? e.message : "erreur"] }));
  pub.published += others.published;
  pub.errors.push(...others.errors);
  const inbox = await syncInbox().catch((e) => ({ added: 0, warnings: [e instanceof Error ? e.message : "erreur"] }));
  const hub = await (await import("@/lib/jp-hub-repo")).followUpHub(now).catch((e) => `page JP Coach : ${e instanceof Error ? e.message : "erreur"}`);
  return `${hub}, reels publiés ${pub.published}, en attente ${pub.waiting}, commentaires nouveaux ${inbox.added}${[...pub.errors, ...inbox.warnings].length ? ` (${[...pub.errors, ...inbox.warnings].join(" · ")})` : ""}`;
}



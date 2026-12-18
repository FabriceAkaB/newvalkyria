import { CLUB_ID } from "@/lib/club";
import {
  addDaysIso,
  adBlockers,
  conceptDraft,
  keepVeilleReports,
  normalizeVeilleReport,
  veilleBrief,
  veilleFor,
  veilleSeen,
  veilleWatchRows,
  VEILLE_RULES,
  VEILLE_SETTING,
  VEILLE_SHAPE,
  VEILLE_SOURCES,
  VEILLE_SPORTS,
  type VeilleReport,
  cuesFromSegments,
  cuesFromText,
  defaultPublishAt,
  HOOK_SECONDS,
  laboSlotDays,
  mondayReport,
  networkBlockers,
  networkCaptions,
  newHookFor,
  recyclePicks,
  shootFirst,
  trialsToDrop,
  watchCountry,
  watchHits,
  WATCH_CONCEPTS_PER_WEEK,
  WATCH_COUNTRIES,
  WATCH_RULE,
  type Cue,
  type EditKit,
  type MondayReport,
  type NetworkPostState,
  type WatchCandidate
} from "@/lib/content-agents-core";
import { CTA } from "@/lib/shooting-guide-core";
import { getMachineSettings, MACHINE_AGENTS, readJson, recordRun, REELS_BUCKET, writeJson } from "@/lib/content-machine-repo";
import { contentReserve, HOOK_BANK, nextShootDay, PLAN90_SERIES, PLAN90_START, type Family } from "@/lib/content-plan-90";
import { LABO_AGENT, LABO_CTA, LABO_SERIES, LABO_VERDICTS } from "@/lib/labo-formats";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Les 7 agents du contenu de la section 16 (JP, 10 déc. 2026), côté serveur. Mode assistant : chaque agent
 *  prépare ; rien ne part, ne se publie ni ne se dépense sans le clic de JP. */

function db() {
  return getSupabaseAdminClient() as any;
}
const torontoDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const versionOf = (title: string) => title.match(/\(version ([ABC])/)?.[1] ?? null;

/* ── 1. Le monteur ────────────────────────────────────────────────────── */

export interface MonteurRow {
  id: string;
  title: string;
  hook: string | null;
  body: string | null;
  cta: string;
  date: string;
  version: string | null;
  status: string;
  series: string | null;
  agent: string | null;
  networks: string[];
  family: string | null;
  videoPath: string | null;
  publishState: string | null;
  editKit: (EditKit & { rawPath?: string | null }) | null;
}

/** Le corps d'une publication : la première ligne de son message (le reste = consignes de tournage). */
const bodyOf = (message: string | null) => (message ?? "").split("\n")[0]?.trim() || null;
/** L'appel à l'action : la colonne, sinon la ligne « Appel à l'action : … » du message du calendrier. */
const ctaOf = (cta: string | null, message: string | null) => cta?.trim() || message?.match(/Appel à l'action : (.+?)(?: \(lien dans la bio\))?\.?$/m)?.[1]?.trim() || CTA;

const MONTEUR_COLS = "id, title, hook, message, cta, status, publish_on, series, agent, networks, content_family, video_path, publish_state, edit_kit";

const toMonteur = (r: any): MonteurRow => ({
  id: r.id,
  title: r.title,
  hook: r.hook ?? null,
  body: bodyOf(r.message),
  cta: ctaOf(r.cta, r.message),
  date: String(r.publish_on).slice(0, 10),
  version: versionOf(r.title),
  status: r.status,
  series: r.series ?? null,
  agent: r.agent ?? null,
  networks: r.networks ?? ["instagram"],
  family: r.content_family ?? null,
  videoPath: r.video_path ?? null,
  publishState: r.publish_state ?? null,
  editKit: r.edit_kit ?? null
});

/** Les publications des 14 prochains jours pas encore publiées : ce que le monteur a à monter. */
export async function listMonteurRows(today = torontoDay(new Date()), days = 14): Promise<MonteurRow[]> {
  const { data, error } = await db()
    .from("jp_video_shoots")
    .select(MONTEUR_COLS)
    .eq("club_id", CLUB_ID)
    .eq("account", "newvalkyria")
    .gte("publish_on", today)
    .lt("publish_on", addDaysIso(today, days))
    .neq("status", "publie")
    .order("publish_on")
    .order("sort_order");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map(toMonteur);
}

const RAW_PATH = /^[0-9a-f-]{36}\/brut-\d+\.(mp4|mov|m4v|webm)$/i;

/** Adresse de dépôt de la vidéo brute de Will (stockage privé, envoi direct du navigateur). */
export async function rawUploadUrl(rowId: string, fileName: string): Promise<{ path: string; signedUrl: string }> {
  const ext = (fileName.match(/\.(mp4|mov|m4v|webm)$/i)?.[1] ?? "mp4").toLowerCase();
  const path = `${rowId}/brut-${Date.now()}.${ext}`;
  const { data, error } = await db().storage.from(REELS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Dépôt impossible.");
  return { path, signedUrl: data.signedUrl };
}

/** Lien de lecture de la vidéo brute (3 h), pour le montage dans le navigateur. */
export async function rawSourceUrl(path: string): Promise<string> {
  if (!RAW_PATH.test(path)) throw new Error("Vidéo brute invalide.");
  const { data } = await db().storage.from(REELS_BUCKET).createSignedUrl(path, 3 * 3600);
  if (!data?.signedUrl) throw new Error("Lien de la vidéo impossible.");
  return data.signedUrl;
}

/** Transcription de la vidéo brute par OpenAI whisper-1, seulement si la clé est là (sinon le texte du script). */
async function transcribe(path: string): Promise<Cue[] | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const url = await rawSourceUrl(path);
  const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
  if (!res.ok) return null;
  const blob = await res.blob();
  if (blob.size > 25 * 1024 * 1024) return null;
  const form = new FormData();
  form.append("file", blob, path.split("/").pop() ?? "brut.mp4");
  form.append("model", "whisper-1");
  form.append("language", "fr");
  form.append("response_format", "verbose_json");
  const out = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(120_000) });
  if (!out.ok) return null;
  const json: any = await out.json().catch(() => null);
  const segments = (json?.segments ?? []).map((s: any) => ({ start: Number(s.start), end: Number(s.end), text: String(s.text ?? "").trim() })).filter((s: any) => s.text);
  return segments.length ? cuesFromSegments(segments) : null;
}

async function getMonteurRow(id: string): Promise<MonteurRow> {
  const { data } = await db().from("jp_video_shoots").select(MONTEUR_COLS).eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!data) throw new Error("Publication introuvable.");
  return toMonteur(data);
}

/** Le kit de montage : sous-titres (transcription, sinon le texte donné ou le script), légende de chaque réseau. */
export async function makeEditKit(rowId: string, opts: { rawPath?: string | null; text?: string | null; duration?: number | null }): Promise<EditKit & { rawPath: string | null }> {
  const row = await getMonteurRow(rowId);
  if (opts.rawPath && !RAW_PATH.test(opts.rawPath)) throw new Error("Vidéo brute invalide.");
  const fromAudio = opts.rawPath && !opts.text ? await transcribe(opts.rawPath).catch(() => null) : null;
  const text = opts.text?.trim() || [row.hook, row.body].filter(Boolean).join(" ");
  const kit: EditKit & { rawPath: string | null } = {
    cues: fromAudio ?? cuesFromText(text, { duration: opts.duration ?? null }),
    cuesFrom: fromAudio ? "transcription" : "texte",
    captions: networkCaptions({ hook: row.hook ?? row.title, body: row.body, cta: row.cta }),
    hookSeconds: HOOK_SECONDS,
    madeAt: new Date().toISOString(),
    rawPath: opts.rawPath ?? row.editKit?.rawPath ?? null
  };
  await db().from("jp_video_shoots").update({ edit_kit: kit, updated_at: new Date().toISOString() }).eq("id", rowId);
  return kit;
}

/** Avant de déposer la version montée : la publication entre dans la file des agents (approbation de JP) ;
 *  renvoie la légende Instagram et l'heure proposée. */
export async function claimForQueue(rowId: string): Promise<{ caption: string; publishAt: string }> {
  const row = await getMonteurRow(rowId);
  if (row.publishState === "publie" || row.publishState === "en_traitement") throw new Error("Déjà parti chez Instagram.");
  if (!row.agent || !MACHINE_AGENTS.includes(row.agent)) await db().from("jp_video_shoots").update({ agent: "monteur", updated_at: new Date().toISOString() }).eq("id", rowId);
  const caption = row.editKit?.captions?.instagram?.caption ?? networkCaptions({ hook: row.hook ?? row.title, body: row.body, cta: row.cta }).instagram.caption;
  return { caption, publishAt: defaultPublishAt(row.date, row.version) };
}

/* ── 2. Le publicateur multi-réseaux ──────────────────────────────────── */

type OtherNetwork = "facebook" | "youtube" | "tiktok";
const OTHER: OtherNetwork[] = ["facebook", "youtube", "tiktok"];
const CONNECTION_OF: Record<OtherNetwork, "meta" | "youtube" | "tiktok"> = { facebook: "meta", youtube: "youtube", tiktok: "tiktok" };

/** Chaque heure (cron mcs-robot) : publie sur Facebook, YouTube et TikTok les vidéos que JP a approuvées et dont
 *  l'heure est passée (3 jours au plus), selon les interrupteurs de chaque réseau. Trois essais par réseau. */
export async function publishNetworksDue(now = new Date()): Promise<{ published: number; errors: string[] }> {
  const out = { published: 0, errors: [] as string[] };
  const settings = await getMachineSettings();
  if (settings.paused["multi-reseaux"] || !OTHER.some((n) => settings.networks[n])) return out;
  const { connectionStatuses, publishFacebookReel, publishTiktok, publishYoutubeShort } = await import("@/lib/social-connect");
  const statuses = await connectionStatuses();
  const { data } = await db()
    .from("jp_video_shoots")
    .select("id, title, hook, caption, networks, video_path, approved_at, consent_checked_at, publish_at, network_posts, edit_kit")
    .eq("club_id", CLUB_ID)
    .in("agent", MACHINE_AGENTS)
    .not("approved_at", "is", null)
    .lte("publish_at", now.toISOString())
    .gte("publish_at", new Date(now.getTime() - 3 * 86_400_000).toISOString());
  for (const r of (data ?? []) as any[]) {
    const posts: Record<string, NetworkPostState & { tries?: number }> = { ...(r.network_posts ?? {}) };
    for (const n of OTHER) {
      const cur = posts[n];
      if (cur && (["publie", "brouillon", "en_cours"].includes(cur.state) || (cur.tries ?? 0) >= 3)) continue;
      const st = statuses.find((s) => s.id === CONNECTION_OF[n]);
      const caption = r.edit_kit?.captions?.[n]?.caption ?? r.caption;
      const blockers = networkBlockers({ network: n, now, enabled: settings.networks[n], connected: !!st?.connected, scopes: st?.scopes ?? [], planned: (r.networks ?? []).includes(n), videoPath: r.video_path, caption, publishAt: r.publish_at, approvedAt: r.approved_at, consentCheckedAt: r.consent_checked_at, done: false });
      if (blockers.length) continue;
      const tries = (cur?.tries ?? 0) + 1;
      try {
        const { data: signed } = await db().storage.from(REELS_BUCKET).createSignedUrl(r.video_path, 3 * 3600);
        if (!signed?.signedUrl) throw new Error("Lien de la vidéo impossible.");
        const at = new Date().toISOString();
        if (n === "facebook") {
          const res = await publishFacebookReel({ videoUrl: signed.signedUrl, description: caption });
          posts[n] = { state: "publie", id: res.id, url: res.url, at, tries };
        } else if (n === "youtube") {
          const res = await publishYoutubeShort({ videoUrl: signed.signedUrl, title: r.edit_kit?.captions?.youtube?.title ?? `${r.hook ?? r.title} #Shorts`, description: caption });
          posts[n] = { state: "publie", id: res.id, url: res.url, at, privateOnly: res.privateOnly, tries };
        } else {
          const res = await publishTiktok({ videoUrl: signed.signedUrl, caption, direct: settings.tiktokDirect });
          posts[n] = { state: res.mode, id: res.id, at, privateOnly: res.privateOnly, tries };
        }
        out.published++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "erreur";
        posts[n] = { state: "erreur", error: msg.slice(0, 300), at: new Date().toISOString(), tries };
        out.errors.push(`${n} : ${msg}`);
      }
      await db().from("jp_video_shoots").update({ network_posts: posts, updated_at: new Date().toISOString() }).eq("id", r.id);
    }
  }
  if (out.published || out.errors.length) await recordRun("multi-reseaux", `${out.published} publication${out.published > 1 ? "s" : ""} sur Facebook, YouTube ou TikTok${out.errors.length ? `, ${out.errors.length} erreur(s)` : ""}.`);
  return out;
}

/* ── 3. La vigie internationale ───────────────────────────────────────── */

export interface WatchAccount {
  username: string;
  country: string;
}

/** Comptes Instagram étrangers suivis (JP les ajoute, avec leur pays) : lus chaque matin par Business Discovery avec
 *  les comptes de référence (« Ce qui cartonne chez les autres »). */
export async function getWatchAccounts(): Promise<WatchAccount[]> {
  return (await readJson<WatchAccount[]>("vigie_comptes"))?.value ?? [];
}

export async function saveWatchAccounts(list: WatchAccount[]): Promise<WatchAccount[]> {
  const clean = list
    .map((a) => ({ username: a.username.trim().replace(/^@/, "").toLowerCase(), country: a.country }))
    .filter((a) => /^[a-z0-9._]{1,30}$/.test(a.username) && watchCountry(a.country));
  const unique = [...new Map(clean.map((a) => [a.username, a])).values()].slice(0, 30);
  await writeJson("vigie_comptes", unique);
  return unique;
}

/** La recherche de la semaine : YouTube (5 pays, 2 recherches chacun, Shorts des 30 derniers jours) et les comptes
 *  Instagram étrangers lus le matin. Garde les vidéos à 5 fois la médiane de leur compte ; JP choisit. */
export async function runVigie(now = new Date(), opts: { force?: boolean } = {}): Promise<{ found: number; kept: number; errors: string[] }> {
  const out = { found: 0, kept: 0, errors: [] as string[] };
  const settings = await getMachineSettings();
  if (settings.paused.vigie) return out;
  const today = torontoDay(now);
  if (!opts.force && new Date(`${today}T12:00:00Z`).getUTCDay() !== 1) return out;
  const { connectionStatuses, searchYoutubeWatch } = await import("@/lib/social-connect");
  const statuses = await connectionStatuses();
  const candidates: WatchCandidate[] = [];
  if (statuses.find((s) => s.id === "youtube")?.connected) {
    const after = new Date(now.getTime() - 30 * 86_400_000).toISOString();
    for (const c of WATCH_COUNTRIES)
      for (const q of c.queries) {
        try {
          for (const v of await searchYoutubeWatch({ query: q, regionCode: c.regionCode, lang: c.lang, publishedAfter: after }))
            candidates.push({ network: "youtube", country: c.id, account: v.channel, externalId: v.videoId, url: `https://www.youtube.com/shorts/${v.videoId}`, title: v.title, views: v.views, normal: v.normal, postedAt: v.postedAt });
        } catch (e) {
          out.errors.push(`YouTube ${c.label} : ${e instanceof Error ? e.message : "erreur"}`);
        }
      }
  } else out.errors.push("YouTube n'est pas branché : la recherche internationale attend le branchement.");
  // Instagram : les comptes étrangers lus le matin avec les comptes de référence.
  const accounts = await getWatchAccounts();
  const refs = (await readJson<any[]>("reseaux_references_lus"))?.value ?? [];
  for (const a of accounts) {
    const mine = refs.filter((p) => String(p.username).toLowerCase() === a.username && p.views !== null && p.views !== undefined);
    const views = mine.map((p) => Number(p.views)).filter((v) => Number.isFinite(v)).sort((x, y) => x - y);
    const normal = views.length >= 4 ? (views.length % 2 ? views[(views.length - 1) / 2] : (views[views.length / 2 - 1] + views[views.length / 2]) / 2) : null;
    for (const p of mine) candidates.push({ network: "instagram", country: a.country, account: `@${a.username}`, externalId: String(p.id), url: p.permalink ?? null, title: p.caption ? String(p.caption).slice(0, 200) : null, views: Number(p.views), normal, postedAt: p.postedAt ?? null });
  }
  out.found = candidates.length;
  for (const h of watchHits(candidates)) {
    const { error } = await db()
      .from("content_watch")
      .upsert(
        { club_id: CLUB_ID, network: h.network, country: h.country, account: h.account, external_id: h.externalId, url: h.url, title: h.title, views: h.views, normal_views: h.normal === null ? null : Math.round(h.normal), times: h.times, posted_at: h.postedAt, concept: conceptDraft(h) },
        { onConflict: "club_id,network,external_id", ignoreDuplicates: true }
      );
    if (!error) out.kept++;
  }
  await recordRun("vigie", `${out.kept} vidéo${out.kept > 1 ? "s" : ""} à 5 fois la normale sur ${out.found} lues${out.errors.length ? ` · ${out.errors[0]}` : ""}.`);
  return out;
}

export interface WatchItem {
  id: string;
  network: string;
  country: string;
  account: string;
  url: string | null;
  title: string | null;
  views: number | null;
  normal: number | null;
  times: number | null;
  status: string;
  concept: { name: string; what: string; hooks: [string, string, string] } | null;
  laboFormat: string | null;
  decidedAt: string | null;
  foundAt: string;
  /** « vigie » (recherche officielle du lundi) ou « veille » (percée mesurée par la veille du matin). */
  source: string;
  sport: string | null;
  analysis: { hook: string; filming: string; format: string; sound: string; cta: string; why: string } | null;
}

export async function listWatch(): Promise<WatchItem[]> {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const { data } = await db().from("content_watch").select("*").eq("club_id", CLUB_ID).gte("found_at", since).order("times", { ascending: false }).limit(200);
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, network: r.network, country: r.country, account: r.account, url: r.url, title: r.title, views: r.views === null ? null : Number(r.views), normal: r.normal_views === null ? null : Number(r.normal_views), times: r.times === null ? null : Number(r.times), status: r.status, concept: r.concept ?? null, laboFormat: r.labo_format ?? null, decidedAt: r.decided_at ?? null, foundAt: r.found_at, source: r.source ?? "vigie", sport: r.sport ?? null, analysis: r.analysis ?? null }));
}

/** Garde au plus 2 reels d'essai par jour : sur chaque jour donné, les reels d'essai du calendrier en trop
 *  redeviennent des reels normaux (le labo passe d'abord, puis la version B). */
export async function applyTrialCap(days: string[]): Promise<number> {
  let dropped = 0;
  for (const d of [...new Set(days)]) {
    const { data } = await db().from("jp_video_shoots").select("id, title, series, trial_reel, publish_state").eq("club_id", CLUB_ID).eq("publish_on", d).in("series", [PLAN90_SERIES, LABO_SERIES]);
    const rows = (data ?? []) as any[];
    const labo = rows.filter((r) => r.series === LABO_SERIES && r.trial_reel).length;
    const plan = rows.filter((r) => r.series === PLAN90_SERIES && !["publie", "en_traitement"].includes(r.publish_state)).map((r) => ({ id: r.id, version: versionOf(r.title), trialReel: !!r.trial_reel }));
    const drop = trialsToDrop(plan, labo);
    if (drop.length) {
      await db().from("jp_video_shoots").update({ trial_reel: false, updated_at: new Date().toISOString() }).in("id", drop);
      dropped += drop.length;
    }
  }
  return dropped;
}

/** « Ajouter au labo » (JP) : 2 concepts par semaine au plus ; 3 essais placés sur des jours sans essai du labo,
 *  2 jours d'écart, tournés au prochain lundi ou jeudi. */
export async function retainConcept(id: string, concept: { name: string; what: string; hooks: string[] }, by: string, now = new Date()): Promise<{ format: string; days: string[] }> {
  const hooks = concept.hooks.map((h) => h.trim()).filter(Boolean);
  if (hooks.length !== 3 || new Set(hooks).size !== 3) throw new Error("Écris 3 crochets différents (un par essai), dans nos mots.");
  if (!concept.name.trim() || !concept.what.trim()) throw new Error("Donne un nom et le principe du concept.");
  const today = torontoDay(now);
  const monday = addDaysIso(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const { data: week } = await db().from("content_watch").select("id").eq("club_id", CLUB_ID).eq("status", "retenu").gte("decided_at", `${monday}T05:00:00Z`);
  if ((week ?? []).length >= WATCH_CONCEPTS_PER_WEEK) throw new Error(`Déjà ${WATCH_CONCEPTS_PER_WEEK} concepts ajoutés cette semaine : le prochain attend lundi.`);
  const { data: item } = await db().from("content_watch").select("*").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!item) throw new Error("Vidéo introuvable.");
  if (item.status === "retenu") throw new Error("Déjà ajouté au labo.");
  const { count } = await db().from("content_watch").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).eq("status", "retenu");
  const format = `V${(count ?? 0) + 1}`;
  const { data: labo } = await db().from("jp_video_shoots").select("publish_on").eq("club_id", CLUB_ID).eq("series", LABO_SERIES).gte("publish_on", today);
  const byDay = new Map<string, number>();
  for (const r of (labo ?? []) as any[]) byDay.set(String(r.publish_on).slice(0, 10), (byDay.get(String(r.publish_on).slice(0, 10)) ?? 0) + 1);
  const shoot = nextShootDay(addDaysIso(today, 1));
  const days = laboSlotDays(byDay, addDaysIso(shoot, 2));
  const where = watchCountry(item.country)?.label ?? item.country;
  const rows = days.map((d, i) => ({
    club_id: CLUB_ID,
    account: "newvalkyria",
    series: LABO_SERIES,
    agent: LABO_AGENT,
    status: "idee",
    title: `Labo des formats ${format} · ${concept.name.trim()} (essai ${i + 1} sur 3)`,
    hook: hooks[i],
    message: `${concept.what.trim()}\nVu chez ${item.account} (${where}) : ${item.url ?? "lien non gardé"}. ${WATCH_RULE}\nLu 72 h après la publication ; verdict avec le labo.`,
    angle: `Labo des formats · ${format} · ${concept.name.trim()}`,
    cta: LABO_CTA,
    publish_on: d,
    shoot_on: shoot,
    post_kind: "essai",
    trial_reel: true,
    format: "Reel de 15 à 25 s",
    networks: ["instagram"],
    funnel: "haut",
    content_family: "educatif",
    people: "Pieds et ballon seulement (aucune fille de face)",
    inspiration: { labo: { format, trial: i + 1 }, vigie: { id, country: item.country, account: item.account, url: item.url }, faceless: "pieds-ballon" },
    sort_order: 860 + i
  }));
  const { error } = await db().from("jp_video_shoots").insert(rows);
  if (error) throw new Error(error.message);
  await applyTrialCap(days);
  await db().from("content_watch").update({ status: "retenu", concept: { name: concept.name.trim(), what: concept.what.trim(), hooks }, labo_format: format, decided_by: by, decided_at: now.toISOString() }).eq("id", id);
  return { format, days };
}

export async function dismissConcept(id: string, by: string): Promise<void> {
  await db().from("content_watch").update({ status: "ecarte", decided_by: by, decided_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", id).eq("status", "propose");
}

/* ── 3 bis. La veille du matin (JP, 16 déc. 2026) ─────────────────────── */

export async function getVeilleReports(): Promise<VeilleReport[]> {
  const list = (await readJson<VeilleReport[]>(VEILLE_SETTING))?.value;
  return Array.isArray(list) ? list : [];
}

/** Tout ce que la tâche programmée nv-agent-veille reçoit à 6 h avant de chercher (JSON) : les règles, le client
 *  idéal, les sources, ce que le site a déjà mesuré (vigie, comptes de référence) et ce qui a déjà été proposé. */
export async function getVeilleContext(now = new Date()) {
  const settings = await getMachineSettings();
  const today = torontoDay(now);
  if (settings.paused.veille) return { jour: today, enPause: true, message: "La veille du matin est arrêtée dans l'admin : ne cherche rien aujourd'hui." };
  const [{ consentBrief }, machine, { referenceHits }, reports, watch, refs, avatar] = await Promise.all([
    import("@/lib/content-machine-repo"),
    import("@/lib/content-machine"),
    import("@/lib/social-board-core"),
    getVeilleReports(),
    listWatch().catch(() => [] as WatchItem[]),
    readJson<any[]>("reseaux_references_lus"),
    import("@/lib/avatar-repo").then((m) => m.getAvatarBrief()).catch(() => null)
  ]);
  return {
    jour: today,
    enPause: false,
    consigne:
      "Tu es la veille du matin de New Valkyria (académie de soccer pour filles, Laurentides). Cherche les tendances du contenu court d'aujourd'hui (Reels, TikTok, Shorts) : soccer, soccer féminin, autres sports (voir « sports », pour des concepts transposables au soccer) et les sources publiques qui suivent les tendances (voir « sources »). Repère les publications qui ont percé (5 fois la normale du compte quand tu peux la mesurer) et analyse pourquoi : crochet des 3 premières secondes, façon de filmer (angle, plan, rythme), format, son, appel à l'action. Puis écris 3 idées concrètes pour New Valkyria (concept, crochet, comment la filmer). Respecte « regles » à la lettre. Ne redonne pas les idées de « dejaProposees ». Écris le rapport en français du Québec, simple, sans jargon.",
    regles: VEILLE_RULES,
    forme: VEILLE_SHAPE,
    // L'avatar vivant : chaque idée vise une de ses douleurs (« Vise : … »), dans les mots des parents.
    clientIdeal: avatar ?? machine.ICP,
    autorisationPhoto: await consentBrief(),
    formatsSansVisage: machine.FACELESS_FORMATS,
    appels: machine.CTAS,
    sports: VEILLE_SPORTS,
    sources: VEILLE_SOURCES,
    strategie:
      "La stratégie de contenu est en révision : New Valkyria recommence à publier le 4 janv. 2027, la marque personnelle JP Coach vers le 11 janv. 2027. L'avant-après (pieds et ballon, semaine 0 puis semaine 10) reste l'arme n° 1. Le Valkyria Lab n'est plus une rubrique de contenu.",
    mesuresDuSite: {
      vigie: watch.filter((w) => w.status === "propose").slice(0, 10).map((w) => ({ reseau: w.network, compte: w.account, lien: w.url, vues: w.views, normale: w.normal, fois: w.times, titre: w.title })),
      comptesDeReference: referenceHits(refs?.value ?? [], 2, 8).map((h) => ({ compte: `@${h.username}`, lien: h.permalink, legende: h.caption?.slice(0, 200) ?? null, fois: h.times })),
      note: "Mesures lues par les accès officiels (YouTube, Business Discovery d'Instagram) ; vides tant que les réseaux ne sont pas branchés."
    },
    dejaProposees: veilleSeen(reports, today)
  };
}

/** Range le rapport écrit par la tâche programmée : historique de 30 jours (app_settings « veille_rapports »),
 *  percées mesurées à 5 fois la normale dans la vigie, passage noté. Ne publie et n'envoie rien. */
export async function saveVeilleReport(raw: unknown, opts: { by?: string; now?: Date } = {}): Promise<{ saved: boolean; paused?: boolean; errors: string[]; warnings: string[]; report: VeilleReport | null; watchAdded: number }> {
  const now = opts.now ?? new Date();
  const settings = await getMachineSettings();
  if (settings.paused.veille) return { saved: false, paused: true, errors: [], warnings: [], report: null, watchAdded: 0 };
  const { report, errors, warnings } = normalizeVeilleReport(raw, { day: torontoDay(now), by: opts.by ?? "Veille (tâche programmée)", at: now.toISOString() });
  if (!report) return { saved: false, errors, warnings, report: null, watchAdded: 0 };
  await writeJson(VEILLE_SETTING, keepVeilleReports(await getVeilleReports(), report));
  let watchAdded = 0;
  for (const w of veilleWatchRows(report)) {
    const { error } = await db()
      .from("content_watch")
      .upsert(
        { club_id: CLUB_ID, source: "veille", network: w.network, country: w.country, account: w.account, external_id: w.externalId, url: w.url, title: w.title, views: w.views, normal_views: w.normal, times: w.times, sport: w.sport, analysis: w.analysis, concept: conceptDraft({ ...w, normal: w.normal }) },
        { onConflict: "club_id,network,external_id", ignoreDuplicates: true }
      );
    if (!error) watchAdded++;
  }
  await recordRun("veille", `${report.trends.length} tendance${report.trends.length > 1 ? "s" : ""}, ${report.breakouts.length} percée${report.breakouts.length > 1 ? "s" : ""} analysée${report.breakouts.length > 1 ? "s" : ""}, 3 idées, ${report.sources.length} sources.`);
  return { saved: true, errors, warnings, report, watchAdded };
}

/** La veille donnée au Scénariste de 7 h (celle du jour, sinon la plus récente des 2 derniers jours). */
export async function getVeilleForScenariste(now = new Date()) {
  return veilleBrief(veilleFor(await getVeilleReports(), torontoDay(now)));
}

/* ── 4. Le gardien de la réserve ──────────────────────────────────────── */

export async function getReserve(now = new Date()): Promise<{ days: number; firstGap: string | null; missing: number; first: { id: string; date: string; title: string; hook: string | null }[] }> {
  const today = torontoDay(now);
  const { data } = await db().from("jp_video_shoots").select("id, title, hook, publish_on, status").eq("club_id", CLUB_ID).eq("series", PLAN90_SERIES).gte("publish_on", today).lte("publish_on", addDaysIso(today, 14));
  const rows = ((data ?? []) as any[]).map((r) => ({ id: r.id, title: r.title, hook: r.hook ?? null, date: String(r.publish_on).slice(0, 10), status: String(r.status) }));
  const r = contentReserve(rows, today);
  return { ...r, first: shootFirst(rows, today).slice(0, 8) };
}

/* ── 5. Le rapport du lundi ───────────────────────────────────────────── */

export async function buildMondayReport(now = new Date()): Promise<MondayReport> {
  const today = torontoDay(now);
  const { followerGoals, followerSummary, mondayOf, planResults, weekRanking } = await import("@/lib/social-board-core");
  const { listBoardPosts, listPlanRows, getLaboResults } = await import("@/lib/social-board-repo");
  const { listChannelStats } = await import("@/lib/marketing-posts");
  const { networkLabel } = await import("@/lib/marketing-posts-core");
  const { getHundredLog } = await import("@/lib/content-machine-repo");
  const monday = mondayOf(today);
  const lastMonday = addDaysIso(monday, -7);
  const [stats, posts, rows, log, reserve] = await Promise.all([listChannelStats(), listBoardPosts(), listPlanRows(), getHundredLog(), getReserve(now)]);
  const goals = followerGoals(followerSummary(stats, PLAN90_START), followerSummary(stats, addDaysIso(today, -7)), today).map((g) => ({ ...g, label: networkLabel(g.network) }));
  const { by, ranked } = weekRanking(planResults(rows, posts), lastMonday);
  const w = ranked[0] ?? null;
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(lastMonday, i)).filter((d) => d in log);
  const total = days.reduce((a, d) => a + (log[d] ?? 0), 0);
  let laboWinners: string[] = [];
  if (today >= LABO_VERDICTS) {
    const labo = await getLaboResults().catch(() => null);
    laboWinners = labo?.verdicts.results.filter((r) => r.verdict === "gagnant").map((r) => `${r.format.id} ${r.format.name}`) ?? [];
  }
  return mondayReport({
    monday,
    goals,
    winner: w ? { title: w.row.title, hook: w.row.hook, by, value: by === "retention" ? w.retention : w.views } : null,
    tests: ranked.length,
    hundred: { total, days: days.length },
    reserveDays: reserve.days,
    laboWinners
  });
}

export async function getMondayReport(): Promise<MondayReport | null> {
  return (await readJson<MondayReport>("rapport_lundi_contenu"))?.value ?? null;
}

/** Chaque lundi (cron reseaux, 7 h) : le rapport, et une tâche de JP avec la décision de la semaine. */
export async function runMondayReport(now = new Date(), opts: { force?: boolean } = {}): Promise<MondayReport | null> {
  const settings = await getMachineSettings();
  if (settings.paused.rapport) return null;
  const today = torontoDay(now);
  if (!opts.force && new Date(`${today}T12:00:00Z`).getUTCDay() !== 1) return null;
  const report = await buildMondayReport(now);
  await writeJson("rapport_lundi_contenu", report);
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  await syncRefTask(`contenu:rapport:${report.monday}`, { title: `Rapport du lundi du contenu : ${report.decision.split(":")[0].slice(0, 90)}`, details: `${report.lines.join("\n")}\n\nDécision de la semaine : ${report.decision}\n\nAgents du contenu › Rapport du lundi.`, due: report.monday, skipIfDone: true });
  await recordRun("rapport", report.decision);
  return report;
}

/* ── 6. Le recycleur ──────────────────────────────────────────────────── */

export interface RecycleProposal {
  id: string;
  title: string;
  hook: string | null;
  publishOn: string;
  views: number | null;
  newHook: string | null;
  newHookId: string | null;
}

export async function getRecycleProposals(now = new Date()): Promise<RecycleProposal[]> {
  const today = torontoDay(now);
  const { planResults } = await import("@/lib/social-board-core");
  const { listBoardPosts, listPlanRows } = await import("@/lib/social-board-repo");
  const [rows, posts, { data: done }] = await Promise.all([listPlanRows(), listBoardPosts(), db().from("jp_video_shoots").select("inspiration, hook, publish_on").eq("club_id", CLUB_ID).eq("agent", "recycleur")]);
  const recycled = new Set(((done ?? []) as any[]).map((r) => r.inspiration?.recycle?.from).filter(Boolean));
  const items = planResults(rows, posts)
    .filter((r) => r.row.publishOn)
    .map((r) => ({ id: r.row.id, title: r.row.title, hook: r.row.hook, family: (r.row.family ?? null) as Family | null, publishOn: r.row.publishOn!, views: r.views, recycled: recycled.has(r.row.id) }));
  const used = new Set<string>([...rows.filter((r) => r.publishOn && r.publishOn >= addDaysIso(today, -60)).map((r) => r.hook ?? ""), ...((done ?? []) as any[]).map((r) => r.hook ?? "")]);
  return recyclePicks(items, today).map((p) => {
    const h = newHookFor(p.family, used, HOOK_BANK);
    if (h) used.add(h.text);
    return { id: p.id, title: p.title, hook: p.hook, publishOn: p.publishOn, views: p.views, newHook: h?.text ?? null, newHookId: h?.id ?? null };
  });
}

/** « Ressortir » (JP) : une nouvelle publication avec un nouveau crochet, dans 3 jours ; le monteur la refait à
 *  partir de la vidéo brute gardée, puis elle passe par la file (Approuver). */
export async function recycleVideo(id: string, hook: string, by: string, now = new Date()): Promise<string> {
  if (!hook.trim()) throw new Error("Il faut un nouveau crochet.");
  const { data: src } = await db().from("jp_video_shoots").select("*").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!src) throw new Error("Vidéo introuvable.");
  const date = addDaysIso(torontoDay(now), 3);
  const { data, error } = await db()
    .from("jp_video_shoots")
    .insert({
      club_id: CLUB_ID,
      account: "newvalkyria",
      series: "recycle",
      agent: "recycleur",
      status: "idee",
      title: `Ressortie : ${String(src.title).replace(/^Ressortie : /, "")}`,
      hook: hook.trim(),
      message: `${bodyOf(src.message) ?? ""}\nRessortie d'une des 10 % meilleures vidéos (publiée le ${String(src.publish_on).slice(0, 10)}), avec un nouveau crochet. Le monteur la refait à partir de la vidéo brute.`,
      cta: src.cta,
      publish_on: date,
      shoot_on: null,
      post_kind: "organique",
      trial_reel: false,
      format: src.format,
      networks: src.networks ?? ["instagram"],
      funnel: src.funnel,
      content_family: src.content_family,
      people: src.people,
      edit_kit: src.edit_kit?.rawPath ? { rawPath: src.edit_kit.rawPath } : null,
      inspiration: { recycle: { from: id, by, at: now.toISOString() } },
      sort_order: 950
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await recordRun("recycleur", `« ${String(src.title).slice(0, 60)} » ressortie le ${date}.`);
  return data.id;
}

/* ── 7. Les pubs ──────────────────────────────────────────────────────── */

export interface AdRow {
  id: string;
  shootId: string | null;
  title: string;
  dailyCents: number;
  approvedCents: number;
  approvedBy: string | null;
  approvedAt: string | null;
  spentCents: number;
  trials: number;
  status: string;
  startedOn: string | null;
  note: string | null;
  blockers: string[];
}

export async function listAds(now = new Date()): Promise<AdRow[]> {
  const today = torontoDay(now);
  const { data } = await db().from("content_ads").select("*").eq("club_id", CLUB_ID).order("created_at", { ascending: false });
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    shootId: r.shoot_id ?? null,
    title: r.title,
    dailyCents: r.daily_cents,
    approvedCents: r.approved_cents,
    approvedBy: r.approved_by ?? null,
    approvedAt: r.approved_at ?? null,
    spentCents: r.spent_cents,
    trials: r.trials,
    status: r.status,
    startedOn: r.started_on ?? null,
    note: r.note ?? null,
    blockers: adBlockers({ today, dailyCents: r.daily_cents, approvedCents: r.approved_cents, spentCents: r.spent_cents, trials: r.trials })
  }));
}

/** Les gagnants des 4 dernières semaines qui n'ont pas encore leur pub proposée. */
export async function getAdCandidates(now = new Date()): Promise<{ shootId: string; title: string; hook: string | null; monday: string }[]> {
  const today = torontoDay(now);
  const { planResults, winnersHistory } = await import("@/lib/social-board-core");
  const { listBoardPosts, listPlanRows } = await import("@/lib/social-board-repo");
  const [rows, posts, { data: ads }] = await Promise.all([listPlanRows(), listBoardPosts(), db().from("content_ads").select("shoot_id").eq("club_id", CLUB_ID)]);
  const taken = new Set(((ads ?? []) as any[]).map((a) => a.shoot_id));
  return winnersHistory(planResults(rows, posts), today)
    .slice(0, 4)
    .filter((w) => !taken.has(w.winner.row.id))
    .map((w) => ({ shootId: w.winner.row.id, title: w.winner.row.title, hook: w.winner.row.hook, monday: w.monday }));
}

export async function proposeAd(input: { shootId: string | null; title: string }): Promise<void> {
  const { error } = await db().from("content_ads").insert({ club_id: CLUB_ID, shoot_id: input.shootId, title: input.title.slice(0, 200) });
  if (error) throw new Error(error.message);
}

/** JP approuve un montant (le total qu'on a le droit de dépenser) et le budget par jour. */
export async function approveAd(id: string, input: { approvedCents: number; dailyCents: number }, by: string, now = new Date()): Promise<string[]> {
  const today = torontoDay(now);
  const { data: cur } = await db().from("content_ads").select("*").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!cur) throw new Error("Pub introuvable.");
  const blockers = adBlockers({ today, dailyCents: input.dailyCents, approvedCents: input.approvedCents, spentCents: cur.spent_cents, trials: cur.trials });
  const hard = blockers.filter((b) => !b.startsWith("Les pubs commencent"));
  if (hard.length) throw new Error(hard.join(" "));
  await db().from("content_ads").update({ approved_cents: input.approvedCents, daily_cents: input.dailyCents, approved_by: by, approved_at: now.toISOString(), status: cur.status === "propose" ? "approuve" : cur.status, updated_at: now.toISOString() }).eq("id", id);
  return blockers;
}

/** Ce que JP note après l'avoir lancée dans Meta : lancée, dépense, essais venus, arrêtée. */
export async function updateAd(id: string, patch: { spentCents?: number; trials?: number; status?: "en_cours" | "arrete"; note?: string }, now = new Date()): Promise<void> {
  const { data: cur } = await db().from("content_ads").select("*").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!cur) throw new Error("Pub introuvable.");
  if (patch.status === "en_cours" && (!cur.approved_at || cur.approved_cents <= 0)) throw new Error("JP n'a pas encore approuvé de montant pour cette pub.");
  const row: Record<string, unknown> = { updated_at: now.toISOString() };
  if (patch.spentCents !== undefined) row.spent_cents = Math.max(0, Math.round(patch.spentCents));
  if (patch.trials !== undefined) row.trials = Math.max(0, Math.round(patch.trials));
  if (patch.note !== undefined) row.note = patch.note.slice(0, 500);
  if (patch.status === "en_cours") Object.assign(row, { status: "en_cours", started_on: cur.started_on ?? torontoDay(now) });
  if (patch.status === "arrete") Object.assign(row, { status: "arrete", stopped_on: torontoDay(now) });
  await db().from("content_ads").update(row).eq("id", id);
}

/* ── Le passage du lundi (cron reseaux) ───────────────────────────────── */

export async function runContentAgentsDaily(now = new Date()): Promise<Record<string, unknown>> {
  const err = (e: unknown) => ({ error: e instanceof Error ? e.message : "erreur" });
  const vigie = await runVigie(now).catch(err);
  const rapport = await runMondayReport(now).then((r) => (r ? { decision: r.decision } : null)).catch(err);
  return { vigie, rapport };
}

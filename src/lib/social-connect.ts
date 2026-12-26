import { decryptSecret, encryptSecret } from "@/lib/mail-config";
import type { PostFormat } from "@/lib/marketing-posts-core";
import { connectionOf, type AccountReading, type ConnectionId, type ImportedPost, type ReferencePost } from "@/lib/social-board-core";
import type { LiveProfile } from "@/lib/social-profiles";
import { scopeId, type SocialScope } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Branchement des réseaux au tableau de bord du contenu (JP, 9 déc. 2026). Pour le serveur seulement.
 *  - Instagram + Facebook : API Graph de Meta (connexion Facebook), jeton de la page (n'expire pas, tiré d'un jeton
 *    utilisateur longue durée) ; Instagram professionnel relié à la page.
 *  - YouTube : Data API v3 + Analytics API (OAuth Google, jeton de rafraîchissement).
 *  - TikTok : Display API (Login Kit v2), jeton de 24 h rafraîchi chaque matin (le rafraîchissement dure 365 jours).
 *  Les clés de l'app et les jetons sont chiffrés ensemble dans app_settings (« reseau_<id> », AES-256-GCM comme
 *  veo-config.ts) ; seul un état sans secret sort vers l'écran. JP se connecte lui-même chez le réseau : aucun mot
 *  de passe ne passe par le site. Les adresses d'API ne sont jamais écrites dans une erreur (le jeton y est). */

const GRAPH = "https://graph.facebook.com/v25.0";
/** Identifiant de la page Facebook New Valkyria (Comptes de l'académie). */
export const FACEBOOK_PAGE_ID = "61578578825876";

export interface StoredConnection {
  appId: string;
  appSecret: string;
  token?: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
  pageId?: string;
  igUserId?: string;
  account?: string;
  connectedAt?: string;
  lastSyncAt?: string;
  lastError?: string | null;
  /** Permissions accordées au branchement (Meta). */
  scopes?: string[];
}

export interface ConnectionStatus {
  id: ConnectionId;
  hasKeys: boolean;
  /** Les clés viennent de l'académie (une seule app par réseau suffit pour les deux comptes). */
  sharedKeys: boolean;
  connected: boolean;
  /** Le compte branché (nom de la page, @instagram, chaîne). */
  account: string | null;
  appIdHint: string | null;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  /** Permissions accordées (Meta), sans secret. */
  scopes: string[];
}

const IDS: ConnectionId[] = ["meta", "youtube", "tiktok"];
const keyOf = (id: ConnectionId) => `reseau_${id}`;

function db() {
  return getSupabaseAdminClient() as any;
}

export async function getConnection(id: ConnectionId, scope: SocialScope = "academie"): Promise<StoredConnection | null> {
  const { data } = await db().from("app_settings").select("value").eq("club_id", scopeId(scope)).eq("key", keyOf(id)).maybeSingle();
  if (!data?.value) return null;
  try {
    return JSON.parse(decryptSecret(data.value)) as StoredConnection;
  } catch {
    return null;
  }
}

/** Les deux clés de l'application : celles du compte, sinon celles de l'académie (JP n'a pas à créer une 2e app). */
export async function getAppKeys(id: ConnectionId, scope: SocialScope = "academie"): Promise<{ appId: string; appSecret: string; shared: boolean } | null> {
  const own = await getConnection(id, scope);
  if (own?.appId && own.appSecret) return { appId: own.appId, appSecret: own.appSecret, shared: false };
  if (scope === "academie") return null;
  const club = await getConnection(id);
  return club?.appId && club.appSecret ? { appId: club.appId, appSecret: club.appSecret, shared: true } : null;
}

async function putConnection(id: ConnectionId, value: StoredConnection | null, scope: SocialScope): Promise<void> {
  if (!value) {
    await db().from("app_settings").delete().eq("club_id", scopeId(scope)).eq("key", keyOf(id));
    return;
  }
  const { error } = await db()
    .from("app_settings")
    .upsert({ club_id: scopeId(scope), key: keyOf(id), value: encryptSecret(JSON.stringify(value)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function updateConnection(id: ConnectionId, patch: Partial<StoredConnection>, scope: SocialScope = "academie"): Promise<void> {
  const cur = await getConnection(id, scope);
  if (!cur) return;
  await putConnection(id, { ...cur, ...patch }, scope);
}

/** Nouvelles clés de l'app : le branchement précédent (jeton) est oublié, il faut rebrancher. */
export async function saveAppKeys(id: ConnectionId, appId: string, appSecret: string, scope: SocialScope = "academie"): Promise<void> {
  await putConnection(id, { appId: appId.trim(), appSecret: appSecret.trim() }, scope);
}

/** Débrancher : garde les clés de l'app (pour rebrancher d'un clic) ou efface tout. */
export async function disconnect(id: ConnectionId, forgetKeys: boolean, scope: SocialScope = "academie"): Promise<void> {
  const cur = await getConnection(id, scope);
  if (!cur) return;
  await putConnection(id, forgetKeys ? null : { appId: cur.appId, appSecret: cur.appSecret }, scope);
}

export async function connectionStatuses(scope: SocialScope = "academie"): Promise<ConnectionStatus[]> {
  return Promise.all(
    IDS.map(async (id) => {
      const [c, keys] = await Promise.all([getConnection(id, scope), getAppKeys(id, scope)]);
      return {
        id,
        hasKeys: !!keys,
        sharedKeys: !!keys?.shared,
        connected: !!(c?.token || c?.refreshToken),
        account: c?.account ?? null,
        appIdHint: keys ? `${keys.appId.slice(0, 4)}…` : null,
        connectedAt: c?.connectedAt ?? null,
        lastSyncAt: c?.lastSyncAt ?? null,
        lastError: c?.lastError ?? null,
        scopes: c?.scopes ?? []
      };
    })
  );
}

/* ── Appels ───────────────────────────────────────────────────────────── */

class ApiError extends Error {}

async function call(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(25_000) });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const err = body?.error;
  const tiktokOk = err && typeof err === "object" && err.code === "ok";
  if (!res.ok || (err && !tiktokOk)) {
    const msg = typeof err === "string" ? `${err} ${body?.error_description ?? ""}` : (err?.message ?? err?.error_user_msg ?? body?.message ?? `HTTP ${res.status}`);
    throw new ApiError(String(msg).slice(0, 300));
  }
  return body;
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString()
});

const qs = (o: Record<string, string>) => new URLSearchParams(o).toString();
const n = (x: unknown): number | null => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));

/* ── Connexion (OAuth) ────────────────────────────────────────────────── */

const META_SCOPES = ["pages_show_list", "pages_read_engagement", "read_insights", "instagram_basic", "instagram_manage_insights", "business_management"];
/** Permissions de plus, demandées seulement quand JP active lui-même l'interrupteur (machine à contenu). */
export const META_PUBLISH_SCOPES = ["instagram_content_publish"];
export const META_COMMUNITY_SCOPES = ["instagram_manage_comments", "instagram_manage_messages", "pages_messaging"];
const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/yt-analytics.readonly"];
const TIKTOK_SCOPES = ["user.info.basic", "user.info.stats", "video.list"];

export function authUrl(id: ConnectionId, c: Pick<StoredConnection, "appId">, redirectUri: string, state: string, extraScopes: string[] = []): string {
  if (id === "meta") return `https://www.facebook.com/v25.0/dialog/oauth?${qs({ client_id: c.appId, redirect_uri: redirectUri, state, response_type: "code", scope: [...META_SCOPES, ...extraScopes].join(",") })}`;
  if (id === "youtube")
    return `https://accounts.google.com/o/oauth2/v2/auth?${qs({ client_id: c.appId, redirect_uri: redirectUri, state, response_type: "code", scope: [...GOOGLE_SCOPES, ...extraScopes].join(" "), access_type: "offline", prompt: "consent", include_granted_scopes: "true" })}`;
  // disable_auto_auth : TikTok montre toujours sa page (compte utilisé, « Changer de compte »), sinon il reprend tout seul le dernier compte autorisé.
  return `https://www.tiktok.com/v2/auth/authorize/?${qs({ disable_auto_auth: "1", client_key: c.appId, redirect_uri: redirectUri, state, response_type: "code", scope: [...TIKTOK_SCOPES, ...extraScopes].join(",") })}`;
}

const inSeconds = (s: unknown) => (n(s) ? new Date(Date.now() + Number(s) * 1000).toISOString() : undefined);

/** Le compte de l'académie ne se branche jamais comme compte personnel (ses chiffres seraient comptés deux fois). */
async function refuseClubAccount(id: ConnectionId, name: string, scope: SocialScope): Promise<void> {
  if (scope !== "perso") return;
  const club = (await getConnection(id))?.account;
  if (/new\s*valkyria/i.test(name) || (club && club === name)) throw new Error(`« ${name} » est le compte de l'académie. Déconnecte-toi de ce compte chez le réseau, puis rebranche avec ton compte à toi.`);
}

/** Retour du réseau avec le code : échange contre les jetons, trouve le compte et garde le tout chiffré. */
export async function finishAuth(id: ConnectionId, code: string, redirectUri: string, scope: SocialScope = "academie"): Promise<string> {
  const c = await getAppKeys(id, scope);
  if (!c?.appId) throw new Error("Les clés de l'application ne sont pas entrées.");
  const now = new Date().toISOString();
  if (id === "meta") {
    const short = await call(`${GRAPH}/oauth/access_token?${qs({ client_id: c.appId, client_secret: c.appSecret, redirect_uri: redirectUri, code })}`);
    const long = await call(`${GRAPH}/oauth/access_token?${qs({ grant_type: "fb_exchange_token", client_id: c.appId, client_secret: c.appSecret, fb_exchange_token: short.access_token })}`);
    const pages = await call(`${GRAPH}/me/accounts?${qs({ fields: "id,name,access_token,instagram_business_account{id,username}", limit: "50", access_token: long.access_token })}`);
    const list: any[] = pages?.data ?? [];
    const clubPages = new Set([FACEBOOK_PAGE_ID, (await getConnection("meta"))?.pageId ?? FACEBOOK_PAGE_ID]);
    // Ta marque ne se branche jamais sur la page de l'académie, même si le même compte Facebook gère les deux.
    const mine = scope === "perso" ? list.filter((p) => !(clubPages.has(String(p.id)) || /new\s*valkyria/i.test(String(p.name ?? "")))) : list;
    if (scope === "perso" && !mine.length)
      throw new Error("Aucune page Facebook à toi trouvée (seulement celle de l'académie). Crée une page Facebook « JP Coach », relie ton Instagram à cette page, puis rebranche.");
    const page = (scope === "academie" ? mine.find((p) => p.id === FACEBOOK_PAGE_ID) : undefined) ?? mine.find((p) => p.instagram_business_account) ?? mine[0];
    if (!page) throw new Error("Aucune page Facebook trouvée : se connecter avec le compte qui gère la page New Valkyria et cocher la page.");
    const ig = page.instagram_business_account;
    const account = `${page.name}${ig?.username ? ` · @${ig.username}` : " (Instagram pas relié à la page)"}`;
    let granted: string[] = [];
    try {
      granted = ((await call(`${GRAPH}/me/permissions?${qs({ access_token: long.access_token })}`))?.data ?? []).filter((p: any) => p.status === "granted").map((p: any) => String(p.permission));
    } catch {
      granted = [];
    }
    await putConnection(id, { appId: c.appId, appSecret: c.appSecret, token: page.access_token, pageId: page.id, igUserId: ig?.id, account, connectedAt: now, lastError: null, scopes: granted }, scope);
    return account;
  }
  if (id === "youtube") {
    const t = await call("https://oauth2.googleapis.com/token", form({ code, client_id: c.appId, client_secret: c.appSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }));
    if (!t.refresh_token) throw new Error("Google n'a pas donné de jeton de rafraîchissement : retirer l'accès dans le compte Google puis rebrancher.");
    const ch = await call(`https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true`, { headers: { Authorization: `Bearer ${t.access_token}` } });
    const title = ch?.items?.[0]?.snippet?.title ?? "Chaîne YouTube";
    await refuseClubAccount(id, title, scope);
    await putConnection(id, { appId: c.appId, appSecret: c.appSecret, token: t.access_token, refreshToken: t.refresh_token, tokenExpiresAt: inSeconds(t.expires_in), account: title, connectedAt: now, lastError: null, scopes: String(t.scope ?? "").split(" ").filter(Boolean) }, scope);
    return title;
  }
  const t = await call("https://open.tiktokapis.com/v2/oauth/token/", form({ client_key: c.appId, client_secret: c.appSecret, code, grant_type: "authorization_code", redirect_uri: redirectUri }));
  const u = await call(`https://open.tiktokapis.com/v2/user/info/?fields=display_name`, { headers: { Authorization: `Bearer ${t.access_token}` } });
  const name = u?.data?.user?.display_name ?? "TikTok";
  await refuseClubAccount(id, name, scope);
  await putConnection(id, { appId: c.appId, appSecret: c.appSecret, token: t.access_token, refreshToken: t.refresh_token, tokenExpiresAt: inSeconds(t.expires_in), account: name, connectedAt: now, lastError: null, scopes: String(t.scope ?? "").split(",").filter(Boolean) }, scope);
  return name;
}

async function freshToken(id: "youtube" | "tiktok", c: StoredConnection, scope: SocialScope = "academie"): Promise<string> {
  if (c.token && c.tokenExpiresAt && Date.parse(c.tokenExpiresAt) - Date.now() > 5 * 60_000) return c.token;
  if (!c.refreshToken) throw new Error("Branchement à refaire (aucun jeton de rafraîchissement).");
  const t =
    id === "youtube"
      ? await call("https://oauth2.googleapis.com/token", form({ client_id: c.appId, client_secret: c.appSecret, refresh_token: c.refreshToken, grant_type: "refresh_token" }))
      : await call("https://open.tiktokapis.com/v2/oauth/token/", form({ client_key: c.appId, client_secret: c.appSecret, refresh_token: c.refreshToken, grant_type: "refresh_token" }));
  await updateConnection(id, { token: t.access_token, tokenExpiresAt: inSeconds(t.expires_in), ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}) }, scope);
  return t.access_token;
}

/* ── Lecture ──────────────────────────────────────────────────────────── */

export interface NetworkRead {
  readings: AccountReading[];
  posts: ImportedPost[];
  references: ReferencePost[];
  /** Ce qui n'a pas pu être lu sans tout bloquer (ex. une statistique refusée). */
  warnings: string[];
}

const empty = (): NetworkRead => ({ readings: [], posts: [], references: [], warnings: [] });

const insightValue = (data: any[], name: string): number | null => {
  const m = data.find((d) => d.name === name);
  return n(m?.values?.[0]?.value ?? m?.total_value?.value);
};

const IG_FORMAT: Record<string, PostFormat> = { REELS: "reel", VIDEO: "video", CAROUSEL_ALBUM: "carrousel", IMAGE: "photo" };

async function readInstagram(c: StoredConnection, out: NetworkRead): Promise<void> {
  if (!c.igUserId || !c.token) {
    out.warnings.push("Instagram n'est pas relié à la page Facebook : le relier dans les paramètres de la page, puis rebrancher.");
    return;
  }
  const tok = c.token;
  const me = await call(`${GRAPH}/${c.igUserId}?${qs({ fields: "followers_count,media_count,username", access_token: tok })}`);
  out.readings.push({ network: "instagram", followers: n(me.followers_count), posts: n(me.media_count) });
  const media = await call(
    `${GRAPH}/${c.igUserId}/media?${qs({ fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count", limit: "40", access_token: tok })}`
  );
  for (const m of media?.data ?? []) {
    const reel = m.media_product_type === "REELS";
    let ins: any[] = [];
    for (const metrics of [reel ? "views,reach,saved,shares,ig_reels_avg_watch_time" : "views,reach,saved,shares", "reach,saved,shares"]) {
      try {
        ins = (await call(`${GRAPH}/${m.id}/insights?${qs({ metric: metrics, access_token: tok })}`))?.data ?? [];
        break;
      } catch {
        ins = [];
      }
    }
    const avgMs = insightValue(ins, "ig_reels_avg_watch_time");
    out.posts.push({
      network: "instagram",
      externalId: String(m.id),
      postedAt: m.timestamp,
      format: reel ? "reel" : (IG_FORMAT[m.media_type] ?? "photo"),
      url: m.permalink ?? null,
      caption: m.caption ?? null,
      thumbnailUrl: m.thumbnail_url ?? (m.media_type === "IMAGE" ? m.media_url : null) ?? null,
      views: insightValue(ins, "views"),
      likes: n(m.like_count),
      comments: n(m.comments_count),
      shares: insightValue(ins, "shares"),
      saves: insightValue(ins, "saved"),
      reach: insightValue(ins, "reach"),
      durationSeconds: null,
      avgWatchSeconds: avgMs !== null ? avgMs / 1000 : null,
      retentionPct: null
    });
  }
}

async function readFacebook(c: StoredConnection, out: NetworkRead): Promise<void> {
  if (!c.pageId || !c.token) return;
  const tok = c.token;
  const page = await call(`${GRAPH}/${c.pageId}?${qs({ fields: "followers_count,fan_count", access_token: tok })}`);
  out.readings.push({ network: "facebook", followers: n(page.followers_count ?? page.fan_count) });
  let reels: any[] = [];
  try {
    reels = (await call(`${GRAPH}/${c.pageId}/video_reels?${qs({ fields: "id,description,created_time,length,permalink_url,picture", limit: "25", access_token: tok })}`))?.data ?? [];
  } catch (e) {
    out.warnings.push(`Reels Facebook pas lus : ${e instanceof Error ? e.message : "erreur"}`);
  }
  for (const r of reels) {
    let ins: any[] = [];
    try {
      ins = (await call(`${GRAPH}/${r.id}/video_insights?${qs({ metric: "blue_reels_play_count,post_video_avg_time_watched", access_token: tok })}`))?.data ?? [];
    } catch {
      ins = [];
    }
    const avgMs = insightValue(ins, "post_video_avg_time_watched");
    const link = r.permalink_url ? (String(r.permalink_url).startsWith("http") ? r.permalink_url : `https://www.facebook.com${r.permalink_url}`) : null;
    out.posts.push({
      network: "facebook",
      externalId: String(r.id),
      postedAt: r.created_time,
      format: "reel",
      url: link,
      caption: r.description ?? null,
      thumbnailUrl: r.picture ?? null,
      views: insightValue(ins, "blue_reels_play_count"),
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      reach: null,
      durationSeconds: n(r.length),
      avgWatchSeconds: avgMs !== null ? avgMs / 1000 : null,
      retentionPct: null
    });
  }
}

/** Ce qui cartonne chez les comptes de référence (Instagram professionnels seulement : Business Discovery). */
async function readReferences(c: StoredConnection, usernames: string[], out: NetworkRead): Promise<void> {
  if (!c.igUserId || !c.token) return;
  for (const user of usernames) {
    let data: any = null;
    for (const withViews of [true, false]) {
      const media = `media.limit(25){id,caption,like_count,comments_count,media_type,media_product_type,permalink,timestamp${withViews ? ",view_count" : ""}}`;
      try {
        data = await call(`${GRAPH}/${c.igUserId}?${qs({ fields: `business_discovery.username(${user}){username,followers_count,${media}}`, access_token: c.token })}`);
        break;
      } catch (e) {
        if (!withViews) out.warnings.push(`@${user} : ${e instanceof Error ? e.message : "pas lu"} (compte privé ou pas professionnel ?)`);
      }
    }
    for (const m of data?.business_discovery?.media?.data ?? [])
      out.references.push({
        username: user,
        id: String(m.id),
        permalink: m.permalink ?? null,
        caption: m.caption ?? null,
        mediaType: m.media_product_type === "REELS" ? "Reel" : m.media_type === "CAROUSEL_ALBUM" ? "Carrousel" : m.media_type === "VIDEO" ? "Vidéo" : "Photo",
        postedAt: m.timestamp ?? null,
        likes: n(m.like_count),
        comments: n(m.comments_count),
        views: n(m.view_count)
      });
  }
}

const isoSeconds = (d: string | undefined): number | null => {
  const m = d?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
};

async function readYoutube(c: StoredConnection, out: NetworkRead, scope: SocialScope): Promise<void> {
  const tok = await freshToken("youtube", c, scope);
  const h = { headers: { Authorization: `Bearer ${tok}` } };
  const ch = (await call(`https://www.googleapis.com/youtube/v3/channels?part=statistics,contentDetails&mine=true`, h))?.items?.[0];
  if (!ch) throw new Error("Aucune chaîne YouTube sur ce compte Google.");
  out.readings.push({ network: "youtube", followers: n(ch.statistics?.subscriberCount), posts: n(ch.statistics?.videoCount), views: n(ch.statistics?.viewCount) });
  const uploads = ch.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return;
  const items = (await call(`https://www.googleapis.com/youtube/v3/playlistItems?${qs({ part: "contentDetails", playlistId: uploads, maxResults: "50" })}`, h))?.items ?? [];
  const ids: string[] = items.map((i: any) => i.contentDetails?.videoId).filter(Boolean);
  if (!ids.length) return;
  const vids = (await call(`https://www.googleapis.com/youtube/v3/videos?${qs({ part: "snippet,statistics,contentDetails", id: ids.join(",") })}`, h))?.items ?? [];
  const retention = new Map<string, { avg: number | null; pct: number | null }>();
  try {
    const today = new Date().toISOString().slice(0, 10);
    const rep = await call(
      `https://youtubeanalytics.googleapis.com/v2/reports?${qs({ ids: "channel==MINE", startDate: "2025-01-01", endDate: today, metrics: "views,averageViewDuration,averageViewPercentage", dimensions: "video", sort: "-views", maxResults: "200" })}`,
      h
    );
    for (const r of rep?.rows ?? []) retention.set(String(r[0]), { avg: n(r[2]), pct: n(r[3]) });
  } catch (e) {
    out.warnings.push(`Rétention YouTube pas lue : ${e instanceof Error ? e.message : "erreur"}`);
  }
  for (const v of vids) {
    const dur = isoSeconds(v.contentDetails?.duration);
    const short = dur !== null && dur <= 180;
    const r = retention.get(v.id);
    out.posts.push({
      network: "youtube",
      externalId: String(v.id),
      postedAt: v.snippet?.publishedAt,
      format: short ? "reel" : "video",
      url: short ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
      caption: v.snippet?.title ?? null,
      thumbnailUrl: v.snippet?.thumbnails?.medium?.url ?? v.snippet?.thumbnails?.default?.url ?? null,
      views: n(v.statistics?.viewCount),
      likes: n(v.statistics?.likeCount),
      comments: n(v.statistics?.commentCount),
      shares: null,
      saves: null,
      reach: null,
      durationSeconds: dur,
      avgWatchSeconds: r?.avg ?? null,
      retentionPct: r?.pct ?? null
    });
  }
}

async function readTiktok(c: StoredConnection, out: NetworkRead, scope: SocialScope): Promise<void> {
  const tok = await freshToken("tiktok", c, scope);
  const auth = { Authorization: `Bearer ${tok}` };
  const u = (await call(`https://open.tiktokapis.com/v2/user/info/?fields=display_name,follower_count,likes_count,video_count`, { headers: auth }))?.data?.user;
  out.readings.push({ network: "tiktok", followers: n(u?.follower_count), posts: n(u?.video_count) });
  let cursor: number | undefined;
  for (let page = 0; page < 3; page++) {
    const res = await call(`https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url,duration,view_count,like_count,comment_count,share_count`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ max_count: 20, ...(cursor ? { cursor } : {}) })
    });
    for (const v of res?.data?.videos ?? [])
      out.posts.push({
        network: "tiktok",
        externalId: String(v.id),
        postedAt: new Date(Number(v.create_time) * 1000).toISOString(),
        format: "reel",
        url: v.share_url ?? null,
        caption: v.video_description || v.title || null,
        thumbnailUrl: v.cover_image_url ?? null,
        views: n(v.view_count),
        likes: n(v.like_count),
        comments: n(v.comment_count),
        shares: n(v.share_count),
        saves: null,
        reach: null,
        durationSeconds: n(v.duration),
        avgWatchSeconds: null,
        retentionPct: null
      });
    if (!res?.data?.has_more) break;
    cursor = res.data.cursor;
  }
}

/** Lit un branchement. Une erreur est gardée dans `lastError` (affichée dans Branchements) et relancée. */
export async function readConnection(id: ConnectionId, opts: { references?: string[]; scope?: SocialScope } = {}): Promise<NetworkRead | null> {
  const scope = opts.scope ?? "academie";
  const c = await getConnection(id, scope);
  if (!c || !(c.token || c.refreshToken)) return null;
  const out = empty();
  try {
    if (id === "meta") {
      await readInstagram(c, out);
      await readFacebook(c, out).catch((e) => out.warnings.push(`Facebook : ${e instanceof Error ? e.message : "erreur"}`));
      if (opts.references?.length) await readReferences(c, opts.references, out);
    } else if (id === "youtube") await readYoutube(c, out, scope);
    else await readTiktok(c, out, scope);
    await updateConnection(id, { lastSyncAt: new Date().toISOString(), lastError: out.warnings.length ? out.warnings.join(" · ").slice(0, 500) : null }, scope);
    return out;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "erreur";
    await updateConnection(id, { lastError: msg.slice(0, 500) }, scope);
    throw new Error(`${connectionOf(id)?.label ?? id} : ${msg}`);
  }
}


/* ── Publier un reel d'essai (machine à contenu, JP 10 déc. 2026) ──────────
 *  Seulement après le clic de JP et l'interrupteur qu'il active lui-même (content-machine-repo.ts). Flux Meta :
 *  1. POST /<IG_ID>/media (media_type REELS, video_url, caption, trial_params {graduation_strategy}) → conteneur ;
 *  2. GET /<conteneur>?fields=status_code jusqu'à FINISHED (IN_PROGRESS, ERROR, EXPIRED après 24 h) ;
 *  3. POST /<IG_ID>/media_publish (creation_id). Limite Meta : 50 publications par 24 h. */

export type TrialStrategy = "MANUAL" | "SS_PERFORMANCE";

export async function createReelContainer(input: { videoUrl: string; caption: string; trial: boolean; strategy: TrialStrategy }): Promise<string> {
  const c = await getConnection("meta");
  if (!c?.igUserId || !c.token) throw new Error("Instagram n'est pas branché.");
  const fields: Record<string, string> = { media_type: "REELS", video_url: input.videoUrl, caption: input.caption, access_token: c.token };
  if (input.trial) fields.trial_params = JSON.stringify({ graduation_strategy: input.strategy });
  const res = await call(`${GRAPH}/${c.igUserId}/media`, form(fields));
  if (!res?.id) throw new Error("Instagram n'a pas créé la vidéo.");
  return String(res.id);
}

export async function containerStatus(containerId: string): Promise<string> {
  const c = await getConnection("meta");
  if (!c?.token) throw new Error("Instagram n'est pas branché.");
  const res = await call(`${GRAPH}/${containerId}?${qs({ fields: "status_code", access_token: c.token })}`);
  return String(res?.status_code ?? "IN_PROGRESS");
}

export async function publishContainer(containerId: string): Promise<{ mediaId: string; permalink: string | null }> {
  const c = await getConnection("meta");
  if (!c?.igUserId || !c.token) throw new Error("Instagram n'est pas branché.");
  const res = await call(`${GRAPH}/${c.igUserId}/media_publish`, form({ creation_id: containerId, access_token: c.token }));
  const mediaId = String(res?.id ?? "");
  if (!mediaId) throw new Error("Instagram n'a pas publié la vidéo.");
  let permalink: string | null = null;
  try {
    permalink = (await call(`${GRAPH}/${mediaId}?${qs({ fields: "permalink", access_token: c.token })}`))?.permalink ?? null;
  } catch {
    permalink = null;
  }
  return { mediaId, permalink };
}

/* ── Publier sur Facebook, YouTube et TikTok (publicateur multi-réseaux, JP 10 déc. 2026) ─────────────────────
 *  Seulement après le même clic de JP qu'Instagram (content-agents-repo.ts). La vidéo vient du stockage privé par un
 *  lien signé de quelques heures. Aucune adresse d'API n'est écrite dans une erreur. */

/** Télécharge la vidéo montée (lien signé) pour l'envoyer à YouTube ou TikTok. */
async function videoBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error("La vidéo montée ne s'ouvre pas.");
  return res.arrayBuffer();
}

/** Facebook Reels : start → envoi par l'adresse de la vidéo → finish (publié). Permission pages_manage_posts. */
export async function publishFacebookReel(input: { videoUrl: string; description: string }): Promise<{ id: string; url: string }> {
  const c = await getConnection("meta");
  if (!c?.pageId || !c.token) throw new Error("Facebook n'est pas branché.");
  const start = await call(`${GRAPH}/${c.pageId}/video_reels`, form({ upload_phase: "start", access_token: c.token }));
  const videoId = String(start?.video_id ?? "");
  if (!videoId) throw new Error("Facebook n'a pas ouvert l'envoi.");
  await call(`https://rupload.facebook.com/video-upload/v25.0/${videoId}`, { method: "POST", headers: { Authorization: `OAuth ${c.token}`, file_url: input.videoUrl } });
  await call(`${GRAPH}/${c.pageId}/video_reels`, form({ upload_phase: "finish", video_id: videoId, video_state: "PUBLISHED", description: input.description, access_token: c.token }));
  return { id: videoId, url: `https://www.facebook.com/reel/${videoId}` };
}

/** YouTube Shorts : envoi reprenable (vertical de 60 s au plus = Short). Une app Google pas encore vérifiée par
 *  YouTube ne peut publier qu'en privé : on le signale (privateOnly) et JP la rend publique lui-même. */
export async function publishYoutubeShort(input: { videoUrl: string; title: string; description: string }): Promise<{ id: string; url: string; privateOnly: boolean }> {
  const c = await getConnection("youtube");
  if (!c) throw new Error("YouTube n'est pas branché.");
  const token = await freshToken("youtube", c);
  const bytes = await videoBytes(input.videoUrl);
  const meta = { snippet: { title: input.title.slice(0, 100), description: input.description.slice(0, 5000), categoryId: "17", defaultLanguage: "fr" }, status: { privacyStatus: "public", selfDeclaredMadeForKids: false } };
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(bytes.byteLength) },
    body: JSON.stringify(meta),
    signal: AbortSignal.timeout(25_000)
  });
  const location = init.headers.get("location");
  if (!init.ok || !location) throw new Error(`YouTube a refusé l'envoi (HTTP ${init.status}).`);
  const put = await fetch(location, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: bytes, signal: AbortSignal.timeout(240_000) });
  const body: any = await put.json().catch(() => null);
  if (!put.ok || !body?.id) throw new Error(`YouTube n'a pas reçu la vidéo (HTTP ${put.status}).`);
  return { id: String(body.id), url: `https://www.youtube.com/shorts/${body.id}`, privateOnly: body?.status?.privacyStatus === "private" };
}

/** TikTok : par défaut la vidéo arrive en brouillon dans l'appli TikTok (permission video.upload), où JP touche
 *  « Publier » ; en publication directe seulement quand JP a indiqué que l'app TikTok est vérifiée (video.publish). */
export async function publishTiktok(input: { videoUrl: string; caption: string; direct: boolean }): Promise<{ id: string; mode: "brouillon" | "publie"; privateOnly: boolean }> {
  const c = await getConnection("tiktok");
  if (!c) throw new Error("TikTok n'est pas branché.");
  const token = await freshToken("tiktok", c);
  const bytes = await videoBytes(input.videoUrl);
  const size = bytes.byteLength;
  if (size > 64 * 1024 * 1024) throw new Error("Vidéo de plus de 64 Mo : l'exporter plus légère pour TikTok.");
  const source_info = { source: "FILE_UPLOAD", video_size: size, chunk_size: size, total_chunk_count: 1 };
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" };
  let privacy = "SELF_ONLY";
  if (input.direct) {
    const info = await call("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", { method: "POST", headers });
    const options: string[] = info?.data?.privacy_level_options ?? [];
    privacy = options.includes("PUBLIC_TO_EVERYONE") ? "PUBLIC_TO_EVERYONE" : "SELF_ONLY";
  }
  const init = input.direct
    ? await call("https://open.tiktokapis.com/v2/post/publish/video/init/", { method: "POST", headers, body: JSON.stringify({ post_info: { title: input.caption.slice(0, 2200), privacy_level: privacy, disable_duet: false, disable_comment: false, disable_stitch: false }, source_info }) })
    : await call("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/", { method: "POST", headers, body: JSON.stringify({ source_info }) });
  const uploadUrl = init?.data?.upload_url;
  const publishId = String(init?.data?.publish_id ?? "");
  if (!uploadUrl || !publishId) throw new Error("TikTok n'a pas ouvert l'envoi.");
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Range": `bytes 0-${size - 1}/${size}` }, body: bytes, signal: AbortSignal.timeout(240_000) });
  if (!put.ok) throw new Error(`TikTok n'a pas reçu la vidéo (HTTP ${put.status}).`);
  return { id: publishId, mode: input.direct ? "publie" : "brouillon", privateOnly: input.direct && privacy !== "PUBLIC_TO_EVERYONE" };
}

/* ── Vigie internationale : recherche YouTube officielle (Data API v3) ─────────────────────────────────────────
 *  search.list (100 unités) par recherche, puis les statistiques des vidéos et des dernières vidéos de chaque chaîne
 *  (1 unité chacune) pour la médiane du compte. Jeton de la chaîne branchée ; rien d'autre n'est lu. */

export interface YoutubeWatchItem {
  videoId: string;
  channelId: string;
  channel: string;
  title: string;
  views: number | null;
  postedAt: string | null;
  normal: number | null;
}

export async function searchYoutubeWatch(input: { query: string; regionCode: string; lang: string; publishedAfter: string; max?: number }): Promise<YoutubeWatchItem[]> {
  const c = await getConnection("youtube");
  if (!c) throw new Error("YouTube n'est pas branché.");
  const token = await freshToken("youtube", c);
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const API = "https://www.googleapis.com/youtube/v3";
  const found = await call(`${API}/search?${qs({ part: "snippet", q: input.query, type: "video", videoDuration: "short", order: "viewCount", regionCode: input.regionCode, relevanceLanguage: input.lang, publishedAfter: input.publishedAfter, maxResults: String(input.max ?? 15) })}`, auth);
  const hits: any[] = found?.items ?? [];
  if (!hits.length) return [];
  const ids = hits.map((h) => h.id?.videoId).filter(Boolean);
  const stats = await call(`${API}/videos?${qs({ part: "statistics,snippet", id: ids.join(",") })}`, auth);
  const byId = new Map<string, any>((stats?.items ?? []).map((v: any) => [v.id, v]));
  // Médiane des vues des 20 dernières vidéos de chaque chaîne.
  const normals = new Map<string, number | null>();
  for (const channelId of new Set(hits.map((h) => h.snippet?.channelId).filter(Boolean))) {
    try {
      const ch = await call(`${API}/channels?${qs({ part: "contentDetails", id: channelId })}`, auth);
      const uploads = ch?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
      const list = uploads ? await call(`${API}/playlistItems?${qs({ part: "contentDetails", playlistId: uploads, maxResults: "20" })}`, auth) : null;
      const vids = (list?.items ?? []).map((i: any) => i.contentDetails?.videoId).filter(Boolean);
      const vs = vids.length ? await call(`${API}/videos?${qs({ part: "statistics", id: vids.join(",") })}`, auth) : null;
      const views = (vs?.items ?? []).map((v: any) => n(v.statistics?.viewCount)).filter((x: number | null): x is number => x !== null).sort((a: number, b: number) => a - b);
      normals.set(channelId, views.length >= 4 ? (views.length % 2 ? views[(views.length - 1) / 2] : (views[views.length / 2 - 1] + views[views.length / 2]) / 2) : null);
    } catch {
      normals.set(channelId, null);
    }
  }
  return hits
    .filter((h) => h.id?.videoId)
    .map((h) => {
      const v = byId.get(h.id.videoId);
      return {
        videoId: h.id.videoId,
        channelId: h.snippet?.channelId ?? "",
        channel: h.snippet?.channelTitle ?? "",
        title: v?.snippet?.title ?? h.snippet?.title ?? "",
        views: n(v?.statistics?.viewCount),
        postedAt: h.snippet?.publishedAt ?? null,
        normal: normals.get(h.snippet?.channelId) ?? null
      };
    });
}

/* ── Commentaires et messages privés (gestionnaire de communauté) ─────── */

export interface InboxReading {
  network: "instagram";
  kind: "commentaire" | "message";
  externalId: string;
  threadId: string | null;
  mediaPermalink: string | null;
  mediaCaption: string | null;
  author: string | null;
  authorId: string | null;
  text: string;
  receivedAt: string | null;
}

/** Les commentaires des 15 dernières publications et les messages privés récents (les nôtres exclus). */
export async function readInbox(opts: { messages: boolean }): Promise<{ items: InboxReading[]; warnings: string[] }> {
  const c = await getConnection("meta");
  const out: InboxReading[] = [];
  const warnings: string[] = [];
  if (!c?.igUserId || !c.token) return { items: out, warnings: ["Instagram n'est pas branché."] };
  const me = (await call(`${GRAPH}/${c.igUserId}?${qs({ fields: "username", access_token: c.token })}`).catch(() => null))?.username ?? null;
  const media = (await call(`${GRAPH}/${c.igUserId}/media?${qs({ fields: "id,permalink,caption", limit: "15", access_token: c.token })}`))?.data ?? [];
  for (const m of media) {
    try {
      const comments = (await call(`${GRAPH}/${m.id}/comments?${qs({ fields: "id,text,username,timestamp,from{id,username}", limit: "50", access_token: c.token })}`))?.data ?? [];
      for (const k of comments) {
        const author = k.username ?? k.from?.username ?? null;
        if (me && author === me) continue;
        out.push({ network: "instagram", kind: "commentaire", externalId: String(k.id), threadId: String(m.id), mediaPermalink: m.permalink ?? null, mediaCaption: m.caption ?? null, author, authorId: k.from?.id ?? null, text: String(k.text ?? ""), receivedAt: k.timestamp ?? null });
      }
    } catch (e) {
      warnings.push(`Commentaires pas lus : ${e instanceof Error ? e.message : "erreur"}`);
      break;
    }
  }
  if (opts.messages && c.pageId) {
    try {
      const convs = (await call(`${GRAPH}/${c.pageId}/conversations?${qs({ platform: "instagram", fields: "id,messages.limit(5){id,message,from,created_time}", limit: "25", access_token: c.token })}`))?.data ?? [];
      for (const conv of convs)
        for (const msg of conv.messages?.data ?? []) {
          if (msg.from?.id === c.igUserId || (me && msg.from?.username === me)) continue;
          out.push({ network: "instagram", kind: "message", externalId: String(msg.id), threadId: String(conv.id), mediaPermalink: null, mediaCaption: null, author: msg.from?.username ?? null, authorId: msg.from?.id ?? null, text: String(msg.message ?? ""), receivedAt: msg.created_time ?? null });
        }
    } catch (e) {
      warnings.push(`Messages privés pas lus : ${e instanceof Error ? e.message : "erreur"}`);
    }
  }
  return { items: out, warnings };
}

/** Envoie la réponse validée : réponse sous le commentaire, ou message privé (dans les 24 h du message reçu). */
export async function sendInboxReply(item: { kind: "commentaire" | "message"; externalId: string; authorId: string | null }, text: string): Promise<void> {
  const c = await getConnection("meta");
  if (!c?.token) throw new Error("Instagram n'est pas branché.");
  if (item.kind === "commentaire") {
    await call(`${GRAPH}/${item.externalId}/replies`, form({ message: text, access_token: c.token }));
    return;
  }
  if (!c.pageId || !item.authorId) throw new Error("Destinataire du message introuvable.");
  await call(`${GRAPH}/${c.pageId}/messages`, form({ recipient: JSON.stringify({ id: item.authorId }), message: JSON.stringify({ text }), messaging_type: "RESPONSE", access_token: c.token }));
}

/** Ce que chaque réseau montre en ce moment (page « Nos pages ») : lecture seule. Un champ que le réseau ne donne pas
 *  avec nos permissions (la bio chez TikTok, par exemple) reste vide. */
export async function readLiveProfiles(id: ConnectionId, scope: SocialScope = "academie"): Promise<Partial<Record<"instagram" | "facebook" | "youtube" | "tiktok", LiveProfile>>> {
  const c = await getConnection(id, scope);
  if (!c?.token) return {};
  const text = (x: unknown) => (typeof x === "string" && x.trim() ? x : null);
  if (id === "youtube") {
    const h = { headers: { Authorization: `Bearer ${await freshToken("youtube", c, scope)}` } };
    const ch = (await call(`https://www.googleapis.com/youtube/v3/channels?part=snippet,brandingSettings&mine=true`, h))?.items?.[0];
    if (!ch) return {};
    const banner = text(ch.brandingSettings?.image?.bannerExternalUrl);
    return {
      youtube: {
        name: text(ch.snippet?.title),
        handle: text(ch.snippet?.customUrl)?.replace(/^@/, "") ?? null,
        bio: String(ch.snippet?.description ?? ""),
        link: null,
        photo: text(ch.snippet?.thumbnails?.medium?.url) ?? text(ch.snippet?.thumbnails?.default?.url),
        banner: banner ? `${banner}=w1060-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj` : null
      }
    };
  }
  if (id === "tiktok") {
    const auth = { Authorization: `Bearer ${await freshToken("tiktok", c, scope)}` };
    const u = (await call(`https://open.tiktokapis.com/v2/user/info/?fields=display_name,avatar_url`, { headers: auth }))?.data?.user;
    return u ? { tiktok: { name: text(u.display_name), handle: null, bio: null, link: null, photo: text(u.avatar_url), banner: null } } : {};
  }
  const out: Awaited<ReturnType<typeof readLiveProfiles>> = {};
  if (c.pageId) {
    const p = await call(`${GRAPH}/${c.pageId}?${qs({ fields: "name,username,about,website,picture.type(large),cover", access_token: c.token })}`);
    out.facebook = { name: text(p?.name), handle: text(p?.username), bio: String(p?.about ?? ""), link: text(p?.website), photo: text(p?.picture?.data?.url), banner: text(p?.cover?.source) };
  }
  if (c.igUserId) {
    const g = await call(`${GRAPH}/${c.igUserId}?${qs({ fields: "name,username,biography,website,profile_picture_url", access_token: c.token })}`);
    out.instagram = { name: text(g?.name), handle: text(g?.username), bio: String(g?.biography ?? ""), link: text(g?.website), photo: text(g?.profile_picture_url), banner: null };
  }
  return out;
}

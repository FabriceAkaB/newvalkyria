/** Toutes nos publications, une par une (JP, 9 déc. 2026 : « les views, le watch time, par post et par publication ») :
 *  une « publication » = la même vidéo sur ses réseaux (même group_id de marketing_posts), un « post » = sa version sur
 *  un réseau. Temps regardé = vues × temps moyen (seulement quand le réseau donne le temps moyen : Instagram, Facebook,
 *  YouTube ; TikTok ne le donne pas). Et ce que chaque réseau rapporte : familles venues par le lien de la bio
 *  (?source=instagram…) ou qui ont répondu « Vidéo / réseaux sociaux » avec le nom du réseau.
 *  Calculs purs, testés (social-publications.test.ts). Jamais de faux chiffre : inconnu = null. */

import { FOLLOWER_NETWORKS, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { isVideo, postTitle, retentionOf, type BoardPost, type PlanRow } from "@/lib/social-board-core";

const num = (x: unknown): number | null => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));

/** Temps total regardé d'un post, en secondes (vues × temps moyen), ou null si le réseau ne donne pas le temps moyen. */
export function watchSecondsOf(p: { views?: number | null; avg_watch_seconds?: number | null }): number | null {
  const v = num(p.views);
  const a = num(p.avg_watch_seconds);
  return v === null || a === null ? null : v * a;
}

/** « 3 h 12 », « 45 min », « 38 s » : le temps regardé dit simplement. */
export function formatWatch(seconds: number | null): string {
  if (seconds === null) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h.toLocaleString("fr-CA")} h ${String(rest).padStart(2, "0")}` : `${h.toLocaleString("fr-CA")} h`;
}

const sumOf = (vals: (number | null)[]) => {
  const known = vals.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};

/** Ce que mesurent un groupe de posts (une publication ou un réseau). */
export interface PostTotals {
  views: number | null;
  watchSeconds: number | null;
  /** Temps moyen par vue, pondéré par les vues des posts qui le donnent. */
  avgWatchSeconds: number | null;
  /** Part de la vidéo regardée, pondérée par les vues. */
  retention: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  followersGained: number | null;
  /** (j'aime + commentaires + partages + enregistrements) ÷ vues, en %. */
  engagementRate: number | null;
}

export function totalsOf(posts: BoardPost[]): PostTotals {
  const pick = (k: "views" | "likes" | "comments" | "shares" | "saves" | "reach" | "followers_gained") => sumOf(posts.map((p) => num(p[k])));
  let wAvg = 0;
  let accAvg = 0;
  let wRet = 0;
  let accRet = 0;
  for (const p of posts) {
    const v = num(p.views) ?? 0;
    const a = num(p.avg_watch_seconds);
    if (a !== null && v > 0) {
      accAvg += a * v;
      wAvg += v;
    }
    const r = retentionOf(p);
    if (r !== null && v > 0) {
      accRet += r * v;
      wRet += v;
    }
  }
  const views = pick("views");
  const likes = pick("likes");
  const comments = pick("comments");
  const shares = pick("shares");
  const saves = pick("saves");
  const engaged = sumOf([likes, comments, shares, saves]);
  return {
    views,
    watchSeconds: sumOf(posts.map(watchSecondsOf)),
    avgWatchSeconds: wAvg > 0 ? accAvg / wAvg : null,
    retention: wRet > 0 ? accRet / wRet : null,
    likes,
    comments,
    shares,
    saves,
    reach: pick("reach"),
    followersGained: pick("followers_gained"),
    engagementRate: engaged !== null && views ? (engaged / views) * 100 : null
  };
}

/* ── Une ligne par publication ────────────────────────────────────────── */

export const PUBLICATION_SORTS = [
  { id: "recentes", label: "Plus récentes" },
  { id: "vues", label: "Plus vues" },
  { id: "temps", label: "Plus de temps regardé" },
  { id: "retention", label: "Meilleure rétention" },
  { id: "engagement", label: "Meilleur engagement" }
] as const;
export type PublicationSort = (typeof PUBLICATION_SORTS)[number]["id"];
export const isPublicationSort = (x: unknown): x is PublicationSort => PUBLICATION_SORTS.some((s) => s.id === x);

export interface PublicationRow extends PostTotals {
  key: string;
  title: string;
  day: string;
  video: boolean;
  thumbnailUrl: string | null;
  /** Un post par réseau, du plus vu au moins vu. */
  posts: (BoardPost & { watchSeconds: number | null; retention: number | null })[];
  /** La ligne du calendrier 90 jours reliée (crochet, famille, entonnoir), s'il y en a une. */
  plan: PlanRow | null;
}

export interface PublicationFilter {
  from?: string | null;
  to?: string | null;
  network?: FollowerNetwork | null;
  /** « video » : reels et vidéos seulement. */
  kind?: "video" | "all";
  sort?: PublicationSort;
}

export function publicationRows(posts: BoardPost[], plan: PlanRow[], filter: PublicationFilter = {}): PublicationRow[] {
  const planByGroup = new Map(plan.filter((r) => r.postGroupId).map((r) => [r.postGroupId!, r]));
  const groups = new Map<string, BoardPost[]>();
  for (const p of posts) groups.set(p.group_id, [...(groups.get(p.group_id) ?? []), p]);
  const out: PublicationRow[] = [];
  for (const [key, all] of groups) {
    const mine = filter.network ? all.filter((p) => p.network === filter.network) : all;
    if (!mine.length) continue;
    const day = [...mine].map((p) => p.posted_on).sort()[0];
    if (filter.from && day < filter.from) continue;
    if (filter.to && day > filter.to) continue;
    const video = mine.some(isVideo);
    if (filter.kind === "video" && !video) continue;
    const titled = mine.find((p) => p.title) ?? mine.find((p) => p.caption) ?? mine[0];
    out.push({
      key,
      title: postTitle(titled),
      day,
      video,
      thumbnailUrl: mine.find((p) => p.thumbnail_url)?.thumbnail_url ?? null,
      posts: [...mine]
        .sort((a, b) => (num(b.views) ?? -1) - (num(a.views) ?? -1))
        .map((p) => ({ ...p, watchSeconds: watchSecondsOf(p), retention: retentionOf(p) })),
      plan: planByGroup.get(key) ?? null,
      ...totalsOf(mine)
    });
  }
  const val = (r: PublicationRow): number | null =>
    filter.sort === "vues" ? r.views : filter.sort === "temps" ? r.watchSeconds : filter.sort === "retention" ? r.retention : filter.sort === "engagement" ? r.engagementRate : null;
  if (!filter.sort || filter.sort === "recentes") return out.sort((a, b) => b.day.localeCompare(a.day) || a.key.localeCompare(b.key));
  // Une valeur inconnue passe après toutes les valeurs connues.
  return out.sort((a, b) => (val(b) ?? -Infinity) - (val(a) ?? -Infinity) || b.day.localeCompare(a.day));
}

/** Chiffres par réseau sur une période (publications de la période). */
export function networkTotals(posts: BoardPost[], from: string, to?: string): (PostTotals & { network: FollowerNetwork; posts: number })[] {
  return FOLLOWER_NETWORKS.map((network) => {
    const mine = posts.filter((p) => p.network === network && p.posted_on >= from && (!to || p.posted_on <= to));
    return { network, posts: mine.length, ...totalsOf(mine) };
  });
}

/* ── Ce que chaque réseau rapporte ────────────────────────────────────── */

/** Le réseau d'une famille, d'après sa réponse « Comment nous avez-vous connus ? » : la source « reseaux » ou
 *  « publicite » avec le nom du réseau dans la précision (coché tout seul par le lien de la bio). */
export function networkOfFamily(source: string | null | undefined, detail: string | null | undefined): FollowerNetwork | null {
  if (source !== "reseaux" && source !== "publicite") return null;
  const d = String(detail ?? "").toLowerCase();
  if (/insta/.test(d)) return "instagram";
  if (/tik ?tok/.test(d)) return "tiktok";
  if (/you ?tube|shorts/.test(d)) return "youtube";
  if (/facebook|\bfb\b|meta/.test(d)) return "facebook";
  return null;
}

/** Famille amenée par le compte personnel de JP (« JP Coach · TikTok », coché par le lien de sa bio) : comptée dans sa
 *  marque, jamais dans les réseaux de l'académie. */
export const isJpCoachDetail = (detail: string | null | undefined) => /^jp coach\b/i.test(String(detail ?? "").trim());

export interface FamilyForm {
  day: string;
  source: string | null;
  detail: string | null;
  /** essai, inscription payée, ou autre formulaire (inscription commencée, liste d'attente). */
  kind: "essai" | "inscription" | "autre";
  /** Courriel du parent (en minuscules) : une famille compte une fois comme « famille venue ». */
  family: string;
}

export interface NetworkFamilies {
  network: FollowerNetwork;
  families: number;
  trials: number;
  inscriptions: number;
}

/** Familles venues de chaque réseau sur la période, essais demandés et inscriptions payées. Les familles qui ont
 *  répondu « réseaux sociaux » sans dire lequel sont comptées à part (`unknown`). */
export function familiesByNetwork(forms: FamilyForm[], from: string, to?: string): { rows: NetworkFamilies[]; unknown: number } {
  const rows = new Map<FollowerNetwork, { fam: Set<string>; trials: number; inscriptions: number }>(FOLLOWER_NETWORKS.map((n) => [n, { fam: new Set(), trials: 0, inscriptions: 0 }]));
  const unknown = new Set<string>();
  for (const f of forms) {
    if (f.day < from || (to && f.day > to)) continue;
    const n = networkOfFamily(f.source, f.detail);
    if (!n) {
      if (f.source === "reseaux") unknown.add(f.family);
      continue;
    }
    const r = rows.get(n)!;
    r.fam.add(f.family);
    if (f.kind === "essai") r.trials += 1;
    if (f.kind === "inscription") r.inscriptions += 1;
  }
  return {
    rows: FOLLOWER_NETWORKS.map((network) => {
      const r = rows.get(network)!;
      return { network, families: r.fam.size, trials: r.trials, inscriptions: r.inscriptions };
    }),
    unknown: unknown.size
  };
}

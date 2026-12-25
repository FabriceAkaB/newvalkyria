/** Tableau de bord de la création de contenu (JP, 9 déc. 2026 : le « Hook Board » d'une créatrice vu sur Instagram,
 *  relié à nos vrais comptes). Calculs purs, testés (social-board-core.test.ts) : grands chiffres, meilleurs reels,
 *  abonnés gagnés par jour, résultats des tests de crochets du calendrier 90 jours, gagnant de la semaine, prochain
 *  test, ce qui cartonne chez les comptes de référence. Jamais de faux chiffre : une valeur inconnue reste null.
 *  Lecture des réseaux : social-connect.ts ; base et cron : social-board-repo.ts. */

import { WINNER_FROM, WINNER_HOOK, isWinnerReuse, PLAN90_START } from "@/lib/content-plan-90";
import { FOLLOWER_NETWORKS, type ChannelStatRow, type FollowerNetwork, type MarketingPost, type Network, type PostFormat } from "@/lib/marketing-posts-core";

/* ── Les branchements ─────────────────────────────────────────────────── */

export type ConnectionId = "meta" | "youtube" | "tiktok";

export interface ConnectionInfo {
  id: ConnectionId;
  label: string;
  /** Réseaux lus par ce branchement. */
  networks: FollowerNetwork[];
  account: string;
  /** Noms des deux clés de l'application, tels que le réseau les appelle. */
  keyLabels: [string, string];
  /** Ce que JP fait lui-même, dans l'ordre (rien de ça ne se fait à sa place : création d'app = son compte). */
  steps: string[];
  due: string;
}

/** Adresse de retour à inscrire dans chaque application (production). */
export const callbackUrl = (id: ConnectionId, origin = "https://www.newvalkyria.com") => `${origin}/api/admin/reseaux/connexion/${id}`;

export const CONNECTIONS: ConnectionInfo[] = [
  {
    id: "meta",
    label: "Instagram et Facebook",
    networks: ["instagram", "facebook"],
    account: "@new_valkyria et la page Facebook New Valkyria",
    keyLabels: ["Identifiant de l'app (App ID)", "Clé secrète de l'app (App Secret)"],
    steps: [
      "Dans l'app Instagram, vérifier que @new_valkyria est un compte professionnel (Paramètres › Type de compte) relié à la page Facebook New Valkyria.",
      "Aller sur developers.facebook.com avec le compte Facebook qui gère la page, « Créer une app », type « Entreprise » (nom : New Valkyria Tableau).",
      "Ajouter les produits « Facebook Login for Business » et « Instagram » (API Instagram avec connexion Facebook).",
      `Dans Facebook Login › Paramètres, coller l'adresse de retour : ${callbackUrl("meta")}`,
      "Dans Paramètres › Général, copier l'App ID et l'App Secret, puis les coller dans Admin › Création de contenu › Tableau de bord › Branchements (jamais par courriel).",
      "Cliquer « Brancher » et accepter avec le compte qui gère la page : le site garde un jeton de la page, chiffré, qui n'expire pas."
    ],
    due: "2027-01-03"
  },
  {
    id: "youtube",
    label: "YouTube",
    networks: ["youtube"],
    account: "@academie_newvalkyria",
    keyLabels: ["ID client OAuth", "Code secret du client"],
    steps: [
      "Aller sur console.cloud.google.com avec le compte Google propriétaire de la chaîne, créer un projet « New Valkyria Tableau ».",
      "Bibliothèque : activer « YouTube Data API v3 » et « YouTube Analytics API ».",
      "Écran de consentement OAuth : type Externe, puis « Publier l'application » (en mode test, Google coupe l'accès après 7 jours).",
      `Identifiants › Créer › ID client OAuth › Application Web, adresse de retour : ${callbackUrl("youtube")}`,
      "Coller l'ID client et le code secret dans Branchements, puis « Brancher » avec le compte de la chaîne (Google affichera « application non validée » : c'est la nôtre, continuer)."
    ],
    due: "2027-01-03"
  },
  {
    id: "tiktok",
    label: "TikTok",
    networks: ["tiktok"],
    account: "@newvalkyria",
    keyLabels: ["Client key", "Client secret"],
    steps: [
      "Aller sur developers.tiktok.com avec le compte TikTok @newvalkyria, créer une app (Manage apps › Connect an app).",
      "Ajouter « Login Kit » et « Content Posting API », et les permissions user.info.basic, user.info.stats, video.list, video.upload et video.publish.",
      `Adresse de retour (Redirect URI) : ${callbackUrl("tiktok")}`,
      "Tant que TikTok n'a pas approuvé l'app : mode Sandbox, ajouter @newvalkyria dans « Target users ».",
      "Coller la Client key et le Client secret dans Branchements, puis « Brancher » avec @newvalkyria."
    ],
    due: "2027-01-03"
  }
];

/** Les étapes pour le compte personnel de JP. Avec les clés de l'académie déjà entrées, la même app sert aux deux. */
export function personalSteps(id: ConnectionId, sharedKeys: boolean): string[] {
  const c = CONNECTIONS.find((x) => x.id === id)!;
  const account: Record<ConnectionId, string[]> = {
    meta: [
      "Dans l'app Instagram, passer ton compte personnel en compte professionnel (Paramètres › Type de compte › Créateur ou Entreprise).",
      "Créer une page Facebook à ton nom (ex. JP Coach) et y relier ton Instagram : sans page, Meta ne donne aucun chiffre."
    ],
    youtube: ["Se connecter à Google avec le compte de TA chaîne, pas celui de l'académie."],
    tiktok: ["Se déconnecter de @newvalkyria dans le navigateur, puis se connecter à TikTok avec TON compte."]
  };
  const app = sharedKeys
    ? id === "tiktok"
      ? ["Tant que TikTok n'a pas approuvé l'app : ajouter ton compte dans « Target users » du mode Sandbox (developers.tiktok.com)."]
      : []
    : [
        `L'app de l'académie sert aussi pour toi : si tu entres d'abord ses clés dans Création de contenu › Tableau de bord › Branchements, tu n'as rien d'autre à créer.`,
        `Sinon, créer une app chez ${c.label} avec cette adresse de retour : ${callbackUrl(id)}`,
        "Coller ses deux clés ici."
      ];
  return [...account[id], ...app, "Cliquer « Brancher » et te connecter toi-même : aucun mot de passe ne passe par le site."];
}

export const connectionOf = (id: string) => CONNECTIONS.find((c) => c.id === id);
export const taskRef = (id: ConnectionId) => `reseaux:${id}`;

/** La tâche de JP tant qu'un réseau n'est pas branché. */
export function connectionTask(c: ConnectionInfo): { title: string; details: string; due: string } {
  return {
    title: `Brancher ${c.label} au tableau de bord du contenu`,
    details: [
      `Pour voir les chiffres de ${c.account} chaque matin dans le site (abonnés, vues, % qui restent, enregistrements).`,
      ...c.steps.map((s, i) => `${i + 1}. ${s}`),
      "Aucun mot de passe ne se donne au site ni à Claude : tu te connectes toi-même chez le réseau."
    ].join("\n"),
    due: c.due
  };
}

/* ── Une publication lue chez un réseau ───────────────────────────────── */

export interface ImportedPost {
  network: Exclude<Network, "autre">;
  externalId: string;
  postedAt: string;
  format: PostFormat;
  url: string | null;
  caption: string | null;
  thumbnailUrl: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  durationSeconds: number | null;
  avgWatchSeconds: number | null;
  retentionPct: number | null;
}

export interface AccountReading {
  network: FollowerNetwork;
  followers: number | null;
  posts?: number | null;
  views?: number | null;
}

/** Ce qu'il faut savoir d'une publication en base (marketing_posts + colonnes des réseaux branchés). */
export interface BoardPost extends MarketingPost {
  external_id?: string | null;
  source?: string | null;
  caption?: string | null;
  thumbnail_url?: string | null;
  duration_seconds?: number | null;
  avg_watch_seconds?: number | null;
  retention_pct?: number | null;
  reach?: number | null;
  posted_at?: string | null;
}

export const torontoDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

const num = (x: unknown): number | null => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
const VIDEO: PostFormat[] = ["reel", "video"];
export const isVideo = (p: { format: string }) => VIDEO.includes(p.format as PostFormat);

/** Part de la vidéo regardée en moyenne (0 à 100) : donnée par le réseau (YouTube), sinon temps moyen ÷ durée. */
export function retentionOf(p: { retention_pct?: number | null; avg_watch_seconds?: number | null; duration_seconds?: number | null }): number | null {
  const r = num(p.retention_pct);
  if (r !== null) return Math.max(0, Math.min(100, r));
  const avg = num(p.avg_watch_seconds);
  const dur = num(p.duration_seconds);
  if (avg === null || dur === null || dur <= 0) return null;
  return Math.max(0, Math.min(100, (avg / dur) * 100));
}

/* ── Dates ────────────────────────────────────────────────────────────── */

const DAY = 86_400_000;
const parse = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
export const addDaysIso = (iso: string, n: number) => new Date(parse(iso) + n * DAY).toISOString().slice(0, 10);
/** Le lundi de la semaine (semaines du lundi au dimanche, comme la règle du gagnant). */
export const mondayOf = (iso: string) => addDaysIso(iso, -((new Date(parse(iso)).getUTCDay() + 6) % 7));

/* ── Abonnés ──────────────────────────────────────────────────────────── */

/** Relevés d'abonnés, un par réseau et par jour (le dernier du jour gagne). */
function readingsByNetwork(stats: ChannelStatRow[]): Map<FollowerNetwork, { day: string; followers: number }[]> {
  const out = new Map<FollowerNetwork, { day: string; followers: number }[]>();
  for (const n of FOLLOWER_NETWORKS) {
    const byDay = new Map<string, number>();
    for (const r of stats) if (r.channel === n && r.followers !== null && r.followers !== undefined) byDay.set(r.measured_at.slice(0, 10), Number(r.followers));
    out.set(
      n,
      [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, followers]) => ({ day, followers }))
    );
  }
  return out;
}

export interface FollowerSummary {
  /** Total des réseaux qui ont au moins un relevé (null : aucun). */
  total: number | null;
  /** Gagnés depuis `since` : dernier relevé moins le dernier relevé fait au plus tard ce jour-là (ou le premier après). */
  gained: number | null;
  /** Date du relevé de départ réellement utilisé. */
  from: string | null;
  byNetwork: { network: FollowerNetwork; followers: number | null; gained: number | null; lastDay: string | null }[];
}

export function followerSummary(stats: ChannelStatRow[], since: string): FollowerSummary {
  const by = readingsByNetwork(stats);
  let total: number | null = null;
  let gained: number | null = null;
  let from: string | null = null;
  const byNetwork = FOLLOWER_NETWORKS.map((network) => {
    const rs = by.get(network) ?? [];
    if (!rs.length) return { network, followers: null, gained: null, lastDay: null };
    const last = rs[rs.length - 1];
    const before = [...rs].reverse().find((r) => r.day <= since) ?? rs[0];
    const g = before.day < last.day ? last.followers - before.followers : null;
    total = (total ?? 0) + last.followers;
    if (g !== null) {
      gained = (gained ?? 0) + g;
      if (!from || before.day < from) from = before.day;
    }
    return { network, followers: last.followers, gained: g, lastDay: last.day };
  });
  return { total, gained, from, byNetwork };
}

/** Abonnés gagnés par jour, tous réseaux, sur les `days` derniers jours. Un jour sans relevé reste null (barre vide) ;
 *  après un trou, la hausse est mise au jour du relevé (« depuis le relevé précédent »). */
export function followersPerDay(stats: ChannelStatRow[], today: string, days = 30): { day: string; gained: number | null }[] {
  const by = readingsByNetwork(stats);
  const perDay = new Map<string, number>();
  for (const rs of by.values())
    for (let i = 1; i < rs.length; i++) perDay.set(rs[i].day, (perDay.get(rs[i].day) ?? 0) + rs[i].followers - rs[i - 1].followers);
  const out: { day: string; gained: number | null }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDaysIso(today, -i);
    out.push({ day, gained: perDay.has(day) ? perDay.get(day)! : null });
  }
  return out;
}

/* ── Les grands chiffres ──────────────────────────────────────────────── */

export interface Headline {
  videos: number;
  views: number | null;
  saves: number | null;
  shares: number | null;
  record: { views: number; title: string; network: Network; day: string; url: string | null } | null;
}

/** Vues, enregistrements et partages des vidéos publiées depuis `since` ; record = la publication la plus vue (depuis toujours). */
export function headline(posts: BoardPost[], since: string): Headline {
  const recent = posts.filter((p) => isVideo(p) && p.posted_on >= since);
  const sum = (k: "views" | "saves" | "shares") => {
    const vals = recent.map((p) => num(p[k])).filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
  };
  const top = [...posts].filter((p) => num(p.views) !== null).sort((a, b) => Number(b.views) - Number(a.views))[0];
  return {
    videos: recent.length,
    views: sum("views"),
    saves: sum("saves"),
    shares: sum("shares"),
    record: top ? { views: Number(top.views), title: postTitle(top), network: top.network, day: top.posted_on, url: top.url } : null
  };
}

export const postTitle = (p: { title?: string | null; caption?: string | null }) => {
  const t = (p.title || p.caption || "").replace(/\s+/g, " ").trim();
  return t ? (t.length > 70 ? `${t.slice(0, 68)}…` : t) : "Sans titre";
};

/** Médiane (la « normale » d'un compte). */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Nos vidéos les plus vues, avec « x fois notre normale » (vues ÷ médiane des vidéos du même réseau). */
export function bestReels(posts: BoardPost[], n = 6): { post: BoardPost; retention: number | null; timesNormal: number | null }[] {
  const videos = posts.filter((p) => isVideo(p) && num(p.views) !== null);
  const normals = new Map<string, number | null>();
  for (const net of new Set(videos.map((p) => p.network))) normals.set(net, median(videos.filter((p) => p.network === net).map((p) => Number(p.views))));
  return [...videos]
    .sort((a, b) => Number(b.views) - Number(a.views))
    .slice(0, n)
    .map((post) => {
      const normal = normals.get(post.network) ?? null;
      return { post, retention: retentionOf(post), timesNormal: normal && normal > 0 ? Number(post.views) / normal : null };
    });
}

/* ── Le calendrier 90 jours et ses tests de crochets ──────────────────── */

export interface PlanRow {
  id: string;
  title: string;
  hook: string | null;
  publishOn: string | null;
  status: string;
  funnel: string | null;
  family: string | null;
  networks: string[];
  postGroupId: string | null;
}

/** « crochet C012 » dans le titre d'une publication du plan. */
export const hookIdOf = (title: string) => title.match(/crochet (C\d{3})/)?.[1] ?? null;
export const versionOf = (title: string) => title.match(/\(version ([ABC])/)?.[1] ?? null;
/** Une publication du plan est un test de crochet (versions A, B, C du même tournage), sauf les reprises du gagnant. */
export const isHookTest = (r: PlanRow) => !isWinnerReuse(r.title) && versionOf(r.title) !== null;

export interface PlanResult {
  row: PlanRow;
  posts: BoardPost[];
  views: number | null;
  saves: number | null;
  shares: number | null;
  /** Rétention moyenne pondérée par les vues (seulement les réseaux qui la donnent). */
  retention: number | null;
}

export function planResults(rows: PlanRow[], posts: BoardPost[]): PlanResult[] {
  const byGroup = new Map<string, BoardPost[]>();
  for (const p of posts) byGroup.set(p.group_id, [...(byGroup.get(p.group_id) ?? []), p]);
  return rows.map((row) => {
    const mine = row.postGroupId ? (byGroup.get(row.postGroupId) ?? []) : [];
    const total = (k: "views" | "saves" | "shares") => {
      const vals = mine.map((p) => num(p[k])).filter((v): v is number => v !== null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
    };
    let w = 0;
    let acc = 0;
    for (const p of mine) {
      const r = retentionOf(p);
      const v = num(p.views) ?? 0;
      if (r !== null && v > 0) {
        acc += r * v;
        w += v;
      }
    }
    return { row, posts: mine, views: total("views"), saves: total("saves"), shares: total("shares"), retention: w > 0 ? acc / w : null };
  });
}

/** Score d'un test : la rétention si au moins deux tests de la semaine l'ont (la règle du gagnant), sinon les vues. */
export type WinnerBy = "retention" | "views";

export function weekRanking(results: PlanResult[], monday: string): { by: WinnerBy; ranked: PlanResult[] } {
  const sunday = addDaysIso(monday, 6);
  const tests = results.filter((r) => isHookTest(r.row) && r.row.publishOn && r.row.publishOn >= monday && r.row.publishOn <= sunday && (r.views ?? 0) > 0);
  const by: WinnerBy = tests.filter((t) => t.retention !== null).length >= 2 ? "retention" : "views";
  const score = (t: PlanResult) => (by === "retention" ? (t.retention ?? -1) : (t.views ?? 0));
  const ranked = [...tests].sort((a, b) => score(b) - score(a) || (b.views ?? 0) - (a.views ?? 0));
  return { by, ranked };
}

/** Le gagnant de chaque semaine terminée depuis le début du plan (la plus récente d'abord). */
export function winnersHistory(results: PlanResult[], today: string): { monday: string; by: WinnerBy; winner: PlanResult; tests: number }[] {
  const out: { monday: string; by: WinnerBy; winner: PlanResult; tests: number }[] = [];
  const thisMonday = mondayOf(today);
  for (let m = mondayOf(PLAN90_START); m < thisMonday; m = addDaysIso(m, 7)) {
    const { by, ranked } = weekRanking(results, m);
    if (ranked.length) out.push({ monday: m, by, winner: ranked[0], tests: ranked.length });
  }
  return out.reverse();
}

/** Les reprises du gagnant d'une semaine qui attendent encore leur crochet (texte générique du plan). */
export const reusesToFill = (rows: PlanRow[], monday: string) =>
  rows.filter((r) => isWinnerReuse(r.title) && r.publishOn && r.publishOn >= monday && r.publishOn <= addDaysIso(monday, 6) && r.publishOn >= WINNER_FROM && (!r.hook || r.hook === WINNER_HOOK));

/** Le prochain test à tourner ou publier : la prochaine publication du plan qui teste un crochet de la banque, et la
 *  famille de contenu qui retient le mieux jusqu'ici (pour choisir le sujet du prochain tournage). */
export function nextTests(rows: PlanRow[], results: PlanResult[], today: string, n = 3): { upcoming: PlanRow[]; bestFamily: { family: string; score: number; by: WinnerBy; tests: number } | null } {
  const upcoming = rows
    .filter((r) => r.publishOn && r.publishOn >= today && hookIdOf(r.title) && r.status !== "publie")
    .sort((a, b) => (a.publishOn ?? "").localeCompare(b.publishOn ?? "") || a.title.localeCompare(b.title))
    .slice(0, n);
  const withData = results.filter((r) => r.row.family && (r.views ?? 0) > 0);
  const by: WinnerBy = withData.filter((r) => r.retention !== null).length >= 4 ? "retention" : "views";
  const fam = new Map<string, number[]>();
  for (const r of withData) {
    const v = by === "retention" ? r.retention : r.views;
    if (v !== null) fam.set(r.row.family!, [...(fam.get(r.row.family!) ?? []), v]);
  }
  const best = [...fam.entries()]
    .filter(([, vs]) => vs.length >= 2)
    .map(([family, vs]) => ({ family, score: vs.reduce((a, b) => a + b, 0) / vs.length, by, tests: vs.length }))
    .sort((a, b) => b.score - a.score)[0];
  return { upcoming, bestFamily: best ?? null };
}

/* ── Relier une publication lue chez un réseau au calendrier ──────────── */

const bare = (x: string) =>
  x
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Les publications du plan possibles pour une publication lue : même jour (heure de Montréal), même réseau prévu.
 *  `auto` : une seule correspond par le début du crochet dans la légende (24 premiers caractères). */
export function linkCandidates(post: BoardPost, rows: PlanRow[]): { candidates: PlanRow[]; auto: PlanRow | null } {
  const day = post.posted_at ? torontoDay(post.posted_at) : post.posted_on;
  const candidates = rows.filter((r) => r.publishOn === day && (!r.networks.length || r.networks.includes(post.network)));
  const cap = bare(post.caption ?? post.title ?? "");
  const hits = cap
    ? candidates.filter((r) => {
        const h = bare(r.hook ?? "").slice(0, 24);
        return h.length >= 12 && cap.includes(h);
      })
    : [];
  return { candidates, auto: hits.length === 1 ? hits[0] : null };
}

/* ── Ce qui cartonne chez les autres ──────────────────────────────────── */

export interface ReferencePost {
  username: string;
  id: string;
  permalink: string | null;
  caption: string | null;
  mediaType: string | null;
  postedAt: string | null;
  likes: number | null;
  comments: number | null;
  views: number | null;
}

/** « x fois sa normale » : chaque publication comparée à la médiane du même compte (vues, sinon mentions J'aime).
 *  Seules celles qui font au moins `min` fois la normale ressortent, la plus forte d'abord. */
export function referenceHits(posts: ReferencePost[], min = 2, n = 8): (ReferencePost & { metric: "views" | "likes"; value: number; normal: number; times: number })[] {
  const out: (ReferencePost & { metric: "views" | "likes"; value: number; normal: number; times: number })[] = [];
  for (const user of new Set(posts.map((p) => p.username))) {
    const mine = posts.filter((p) => p.username === user);
    const metric: "views" | "likes" = mine.filter((p) => num(p.views) !== null).length >= 4 ? "views" : "likes";
    const vals = mine.map((p) => num(p[metric])).filter((v): v is number => v !== null);
    const normal = median(vals);
    if (!normal || vals.length < 4) continue;
    for (const p of mine) {
      const v = num(p[metric]);
      if (v !== null && v / normal >= min) out.push({ ...p, metric, value: v, normal, times: v / normal });
    }
  }
  return out.sort((a, b) => b.times - a.times).slice(0, n);
}

/** Les noms de comptes de référence écrits par JP (« @footie.elite, https://instagram.com/x/ ») → noms propres. */
export function parseUsernames(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[\s,;]+/)) {
    const m = raw.trim().match(/^(?:https?:\/\/(?:www\.)?instagram\.com\/)?@?([A-Za-z0-9._]{1,30})\/?$/);
    if (m && !out.includes(m[1].toLowerCase())) out.push(m[1].toLowerCase());
  }
  return out.slice(0, 15);
}

/* ── Objectifs d'un an (JP, 10 déc. 2026 : être LA référence du soccer pour filles) ───────────────────────────── */

/** Un an après la première publication (refait le 16 déc. 2026 : New Valkyria publie dès le 4 janv. 2027). */
export const FOLLOWER_GOAL_DEADLINE = "2028-01-04";
export const FOLLOWER_GOALS: { network: FollowerNetwork; goal: number }[] = [
  { network: "instagram", goal: 10000 },
  { network: "facebook", goal: 5000 },
  { network: "youtube", goal: 1000 }
];

export interface FollowerGoalRow {
  network: FollowerNetwork;
  goal: number;
  /** Abonnés au dernier relevé ; null = pas encore lu (jamais un faux chiffre). */
  followers: number | null;
  /** Ce qui manque pour l'objectif. */
  missing: number | null;
  /** Abonnés à gagner par semaine d'ici l'échéance. */
  perWeekNeeded: number | null;
  /** Gagnés les 7 derniers jours (rythme réel). */
  lastWeek: number | null;
  /** Le rythme réel suffit. */
  onTrack: boolean | null;
  pct: number | null;
}

export function followerGoals(total: FollowerSummary, week: FollowerSummary, today: string, deadline = FOLLOWER_GOAL_DEADLINE): FollowerGoalRow[] {
  const weeksLeft = Math.max(1, Math.ceil((parse(deadline) - parse(today)) / (7 * DAY)));
  return FOLLOWER_GOALS.map(({ network, goal }) => {
    const followers = total.byNetwork.find((n) => n.network === network)?.followers ?? null;
    const lastWeek = week.byNetwork.find((n) => n.network === network)?.gained ?? null;
    const missing = followers === null ? null : Math.max(0, goal - followers);
    const perWeekNeeded = missing === null ? null : Math.ceil(missing / weeksLeft);
    return {
      network,
      goal,
      followers,
      missing,
      perWeekNeeded,
      lastWeek,
      onTrack: perWeekNeeded === null || lastWeek === null ? null : lastWeek >= perWeekNeeded,
      pct: followers === null ? null : Math.min(100, Math.round((followers / goal) * 100))
    };
  });
}

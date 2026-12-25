/** Les 7 agents du contenu de la section 16 de la stratégie (JP, 10 déc. 2026, docs/strategie/strategie-contenu-avant-apres-2027.md),
 *  en mode assistant : ils préparent, JP clique. Fichier PUR (règles et calculs), testé.
 *  1. Monteur : sous-titres, 3 versions avec 3 crochets, légendes et formats de chaque réseau.
 *  2. Publicateur multi-réseaux : Facebook Reels, YouTube Shorts, TikTok, après le même clic de JP qu'Instagram.
 *  3. Vigie internationale : vidéos 5 fois la normale de leur compte (États-Unis, Angleterre, Espagne, Brésil, France),
 *     lues seulement par les accès officiels ; on copie l'idée, jamais la vidéo, la musique ni le texte.
 *  4. Gardien de la réserve : 14 jours de vidéos prêtes, sinon alerte et ce que Will filme d'abord.
 *  5. Rapport du lundi : abonnés contre le rythme, gagnant, règle des 100, une décision.
 *  6. Recycleur : les 10 % meilleures vidéos ressorties après 60 jours avec un nouveau crochet.
 *  7. Pubs (dès le 1er févr. 2027) : une pub par gagnant, coût par essai ; JP approuve chaque dollar.
 *  3 bis. Veille du matin (JP, 16 déc. 2026) : tendances du contenu court, percées analysées, 3 idées pour le Scénariste. */

import { NO_PUBLISH_BEFORE, type CtaId, type FacelessFormat } from "@/lib/content-machine";
import type { Family, Hook } from "@/lib/content-plan-90";
import { MAX_TRIAL_REELS_PER_DAY } from "@/lib/labo-formats";

const DAY = 86_400_000;
const parse = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
export const addDaysIso = (iso: string, n: number) => new Date(parse(iso) + n * DAY).toISOString().slice(0, 10);

/* ── 1. Le monteur ────────────────────────────────────────────────────── */

export type PublishNetwork = "instagram" | "facebook" | "youtube" | "tiktok";
export const PUBLISH_NETWORKS: PublishNetwork[] = ["instagram", "facebook", "youtube", "tiktok"];

export interface NetworkSpec {
  label: string;
  width: number;
  height: number;
  /** Durée la plus longue qu'on vise (pas la limite technique du réseau). */
  maxSeconds: number;
  captionMax: number;
  titleMax?: number;
  hashtags: string[];
  note: string;
}

/** Un seul fichier vertical 1080 × 1920 sert aux 4 réseaux ; seuls la légende, le titre et les mots-clics changent. */
export const NETWORK_SPECS: Record<PublishNetwork, NetworkSpec> = {
  instagram: { label: "Instagram (Reels)", width: 1080, height: 1920, maxSeconds: 90, captionMax: 2200, hashtags: ["#soccerfeminin", "#soccerfilles", "#ballmastery", "#laurentides", "#newvalkyria"], note: "Vertical 9:16, 90 s au plus ; le lien n'est pas cliquable : « lien dans la bio »." },
  facebook: { label: "Facebook (Reels)", width: 1080, height: 1920, maxSeconds: 90, captionMax: 2200, hashtags: ["#soccerfeminin", "#laurentides", "#newvalkyria"], note: "Reels de 3 à 90 s ; le lien de la légende est cliquable." },
  youtube: { label: "YouTube (Shorts)", width: 1080, height: 1920, maxSeconds: 60, captionMax: 5000, titleMax: 100, hashtags: ["#Shorts", "#soccerfeminin", "#ballmastery"], note: "Vertical de 60 s au plus = Short ; titre de 100 caractères au plus." },
  tiktok: { label: "TikTok", width: 1080, height: 1920, maxSeconds: 60, captionMax: 2200, hashtags: ["#soccerfeminin", "#soccer", "#ballmastery", "#quebec"], note: "Vertical, légende courte ; le crochet doit tenir dans les 2 premières secondes." }
};

/** Les secondes où le crochet reste écrit en haut de l'image. */
export const HOOK_SECONDS = 3;
export const CUE_MAX_CHARS = 32;

export interface Cue {
  start: number;
  end: number;
  text: string;
}

const round = (x: number) => Math.round(x * 100) / 100;

/** Sous-titres tirés d'un texte (le script, ou ce que JP a corrigé) : des lignes de 32 caractères au plus,
 *  2,6 mots par seconde, au moins 1 s par ligne ; ramenés à la durée de la vidéo quand on la connaît. */
export function cuesFromText(text: string, opts: { duration?: number | null; wordsPerSecond?: number; maxChars?: number } = {}): Cue[] {
  const wps = opts.wordsPerSecond ?? 2.6;
  const max = opts.maxChars ?? CUE_MAX_CHARS;
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
    if (/[.!?]$/.test(w) && cur.length >= max / 2) {
      lines.push(cur);
      cur = "";
    }
  }
  if (cur) lines.push(cur);
  let t = 0;
  const cues = lines.map((l) => {
    const d = Math.max(1, l.split(" ").length / wps);
    const c = { start: t, end: t + d, text: l };
    t += d;
    return c;
  });
  const total = t;
  const scale = opts.duration && total > opts.duration ? opts.duration / total : 1;
  return cues.map((c) => ({ start: round(c.start * scale), end: round(c.end * scale), text: c.text }));
}

/** Sous-titres tirés d'une transcription (segments avec leurs temps) : les longs segments sont coupés en lignes. */
export function cuesFromSegments(segments: { start: number; end: number; text: string }[], maxChars = CUE_MAX_CHARS): Cue[] {
  const out: Cue[] = [];
  for (const s of segments) {
    const parts = cuesFromText(s.text, { maxChars });
    const len = parts.reduce((a, p) => a + p.text.length, 0) || 1;
    let t = s.start;
    for (const p of parts) {
      const d = ((s.end - s.start) * p.text.length) / len;
      out.push({ start: round(t), end: round(t + d), text: p.text });
      t += d;
    }
  }
  return out;
}

const srtTime = (s: number) => {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join("\n");
export const cueAt = (cues: Cue[], t: number) => cues.find((c) => t >= c.start && t < c.end) ?? null;

export interface NetworkCaption {
  title?: string;
  caption: string;
}

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const essaiLink = (source: string) => `https://www.newvalkyria.com/inscription/essai?source=${source}`;

/** La légende de chaque réseau, tirée du crochet, du corps et de l'appel. Jamais de prix ; aucun nom de fille. */
export function networkCaptions(input: { hook: string; body?: string | null; cta: string }): Record<PublishNetwork, NetworkCaption> {
  const hook = input.hook.trim();
  const body = (input.body ?? "").trim();
  const cta = input.cta.trim();
  // Le corps se raccourcit, jamais l'appel, le lien ni les mots-clics.
  const block = (n: PublishNetwork, link: string | null) => {
    const tail = [link ? `${cta} : ${link}` : `${cta} (lien dans la bio).`, NETWORK_SPECS[n].hashtags.join(" ")].filter(Boolean).join("\n\n");
    const room = NETWORK_SPECS[n].captionMax - tail.length - hook.length - 4;
    return clip([hook, room > 20 ? clip(body, room) : "", tail].filter(Boolean).join("\n\n"), NETWORK_SPECS[n].captionMax);
  };
  return {
    instagram: { caption: block("instagram", null) },
    facebook: { caption: block("facebook", essaiLink("facebook")) },
    youtube: { title: clip(`${hook.replace(/\s+/g, " ")} #Shorts`, NETWORK_SPECS.youtube.titleMax!), caption: block("youtube", essaiLink("youtube")) },
    tiktok: { caption: clip([hook, `${cta} (lien dans la bio).`, NETWORK_SPECS.tiktok.hashtags.join(" ")].join(" "), NETWORK_SPECS.tiktok.captionMax) }
  };
}

export interface EditKit {
  cues: Cue[];
  /** D'où viennent les sous-titres : la transcription de la vidéo, ou le texte du script. */
  cuesFrom: "transcription" | "texte";
  captions: Record<PublishNetwork, NetworkCaption>;
  hookSeconds: number;
  madeAt: string;
}

/** Heure de publication proposée (heure de Montréal) : version A à midi, B à 18 h 30, C à 20 h 30. */
export function defaultPublishAt(date: string, version: string | null): string {
  const hour = version === "A" ? "12:00" : version === "C" ? "20:30" : "18:30";
  return `${date}T${hour}:00${torontoOffset(date)}`;
}

/** Décalage de Montréal ce jour-là : heure avancée du 2e dimanche de mars au 1er dimanche de novembre. */
export function torontoOffset(date: string): string {
  const y = Number(date.slice(0, 4));
  const nthSunday = (month: number, nth: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return new Date(Date.UTC(y, month, 1 + ((7 - first) % 7) + (nth - 1) * 7)).toISOString().slice(0, 10);
  };
  return date >= nthSunday(2, 2) && date < nthSunday(10, 1) ? "-04:00" : "-05:00";
}

/* ── 2. Le publicateur multi-réseaux ──────────────────────────────────── */

/** Les permissions à demander au branchement pour publier (en plus de la lecture). */
export const PUBLISH_SCOPES: Record<Exclude<PublishNetwork, "instagram">, string[]> = {
  facebook: ["pages_manage_posts"],
  youtube: ["https://www.googleapis.com/auth/youtube.upload"],
  tiktok: ["video.upload", "video.publish"]
};

/** Tout ce qu'un branchement demande pour pouvoir publier (Meta = Instagram et Facebook ensemble). */
export const publishScopesOf = (id: "meta" | "youtube" | "tiktok"): string[] => (id === "meta" ? ["instagram_content_publish", ...PUBLISH_SCOPES.facebook] : PUBLISH_SCOPES[id]);
/** Le branchement a-t-il reçu la permission de publier ? (TikTok : le brouillon suffit.) */
export const canPublishWith = (id: "meta" | "youtube" | "tiktok", scopes: string[]): boolean => (id === "tiktok" ? scopes.includes("video.upload") : publishScopesOf(id).every((s) => scopes.includes(s)));

export interface NetworkPostState {
  state: "attente" | "en_cours" | "publie" | "brouillon" | "erreur";
  id?: string | null;
  url?: string | null;
  at?: string | null;
  error?: string | null;
  /** YouTube et TikTok en privé tant que leur app n'est pas vérifiée : JP le rend public lui-même. */
  privateOnly?: boolean;
}

export interface NetworkCheckInput {
  network: Exclude<PublishNetwork, "instagram">;
  now: Date;
  /** L'interrupteur de JP pour ce réseau. */
  enabled: boolean;
  connected: boolean;
  scopes: string[];
  /** La ligne prévoit ce réseau. */
  planned: boolean;
  videoPath: string | null;
  caption: string | null;
  publishAt: string | null;
  approvedAt: string | null;
  consentCheckedAt: string | null;
  done: boolean;
}

/** Ce qui empêche de publier sur Facebook, YouTube ou TikTok : le même clic de JP et la même case d'autorisation
 *  qu'Instagram, jamais avant le 14 déc., l'interrupteur du réseau, le branchement et sa permission de publier. */
export function networkBlockers(x: NetworkCheckInput, opts: { ignoreTime?: boolean } = {}): string[] {
  const out: string[] = [];
  const label = NETWORK_SPECS[x.network].label;
  if (x.done) return ["Déjà publié."];
  if (!x.planned) out.push(`${label} n'est pas prévu pour cette publication.`);
  if (!x.enabled) out.push(`Publier sur ${label} n'est pas activé (Agents du contenu › réglages).`);
  if (!x.connected) out.push(`${label} n'est pas branché.`);
  else if (x.network === "tiktok" ? !x.scopes.includes("video.upload") : !PUBLISH_SCOPES[x.network].every((s) => x.scopes.includes(s))) out.push(`Rebrancher ${label} pour accorder « publier ».`);
  if (!x.videoPath) out.push("Pas de vidéo montée.");
  if (!x.caption?.trim()) out.push("Pas de légende.");
  if (!x.approvedAt) out.push("Pas encore approuvé par JP.");
  if (!x.consentCheckedAt) out.push("Case d'autorisation photo pas cochée.");
  const when = x.publishAt ? Date.parse(x.publishAt) : NaN;
  if (x.now.getTime() < Date.parse(`${NO_PUBLISH_BEFORE}T05:00:00Z`)) out.push("Rien ne se publie avant le 14 décembre.");
  else if (!opts.ignoreTime && (!Number.isFinite(when) || x.now.getTime() < when)) out.push("L'heure de publication n'est pas arrivée.");
  return out;
}

/* ── 3. La vigie internationale ───────────────────────────────────────── */

export interface WatchCountry {
  id: string;
  label: string;
  regionCode: string;
  lang: string;
  /** Recherches YouTube (dans la langue du pays). */
  queries: string[];
}

export const WATCH_COUNTRIES: WatchCountry[] = [
  { id: "us", label: "États-Unis", regionCode: "US", lang: "en", queries: ["girls soccer ball mastery", "youth soccer training girls"] },
  { id: "gb", label: "Angleterre", regionCode: "GB", lang: "en", queries: ["girls football training drills", "ball mastery football kids"] },
  { id: "es", label: "Espagne", regionCode: "ES", lang: "es", queries: ["fútbol femenino entrenamiento niñas", "ejercicios ball mastery fútbol"] },
  { id: "br", label: "Brésil", regionCode: "BR", lang: "pt", queries: ["futebol feminino treino meninas", "domínio de bola treino futebol"] },
  { id: "fr", label: "France", regionCode: "FR", lang: "fr", queries: ["football féminin entraînement jeunes", "maîtrise du ballon exercices football"] }
];
export const watchCountry = (id: string | null | undefined) => WATCH_COUNTRIES.find((c) => c.id === id) ?? null;

/** Le centre créatif de TikTok n'a pas d'API publique : JP l'ouvre lui-même (aucune lecture automatique). */
export const TIKTOK_CREATIVE_CENTER = "https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en";
export const WATCH_MIN_TIMES = 5;
export const WATCH_CONCEPTS_PER_WEEK = 2;
export const WATCH_TRIALS_PER_CONCEPT = 3;
/** On copie l'idée, jamais la vidéo, la musique ni le texte (droits d'auteur). */
export const WATCH_RULE = "On garde l'idée, jamais la vidéo, la musique ni le texte : on la refait avec nos images sans visage et notre voix.";

export interface WatchCandidate {
  network: "instagram" | "youtube" | "tiktok" | "web";
  country: string;
  account: string;
  externalId: string;
  url: string | null;
  title: string | null;
  views: number | null;
  /** Médiane des vues du compte (ses dernières vidéos). */
  normal: number | null;
  postedAt: string | null;
}

export const median = (xs: number[]): number | null => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Les vidéos qui font au moins 5 fois la médiane de leur compte (jamais un compte de moins de 4 vidéos lues). */
export function watchHits<T extends WatchCandidate>(items: T[], min = WATCH_MIN_TIMES): (T & { times: number })[] {
  return items
    .filter((i) => i.views !== null && i.normal !== null && i.normal > 0)
    .map((i) => ({ ...i, times: Math.round((i.views! / i.normal!) * 10) / 10 }))
    .filter((i) => i.times >= min)
    .sort((a, b) => b.times - a.times);
}

/** Le brouillon de concept : le principe à reprendre, réécrit pour nos parents par JP (ou Claude sur le Mac) ;
 *  les 3 crochets restent vides tant que JP ne les a pas écrits (jamais une traduction du texte d'origine). */
export function conceptDraft(c: WatchCandidate & { times: number }): { name: string; what: string; hooks: [string, string, string] } {
  const where = watchCountry(c.country)?.label ?? c.country;
  return {
    name: `Idée de ${where} (${c.account})`,
    what: `Le principe d'une vidéo de ${c.account} (${where}, ${String(c.times).replace(".", ",")} fois sa normale) refait pour les parents d'une fille de 8 à 14 ans des Laurentides, pieds et ballon, sans visage. ${WATCH_RULE}`,
    hooks: ["", "", ""]
  };
}

/** Les jours où placer les 3 essais d'un concept : un jour sans essai du labo, 2 jours d'écart au moins, jamais
 *  avant `from`. Le labo prend la place d'un reel d'essai du calendrier ce jour-là (2 par jour au plus). */
export function laboSlotDays(laboByDay: Map<string, number>, from: string, count = WATCH_TRIALS_PER_CONCEPT, spacing = 2, horizon = 60): string[] {
  const out: string[] = [];
  for (let i = 0; i < horizon && out.length < count; i++) {
    const d = addDaysIso(from, i);
    if ((laboByDay.get(d) ?? 0) > 0) continue;
    if (out.length && parse(d) - parse(out.at(-1)!) < spacing * DAY) continue;
    out.push(d);
  }
  return out;
}

/** Les reels d'essai du calendrier à rendre normaux ce jour-là pour rester à 2 : on garde la version B d'abord. */
export function trialsToDrop(planRows: { id: string; version: string | null; trialReel: boolean }[], laboCount: number): string[] {
  const room = Math.max(0, MAX_TRIAL_REELS_PER_DAY - laboCount);
  const trials = planRows.filter((r) => r.trialReel).sort((a, b) => "BAC".indexOf(a.version ?? "Z") - "BAC".indexOf(b.version ?? "Z"));
  return trials.slice(room).map((r) => r.id);
}

/* ── 3 bis. La veille du matin (JP, 16 déc. 2026) ─────────────────────── */
/* Chaque matin à 6 h, la tâche programmée nv-agent-veille de l'app Claude (sur le Mac de JP) lit les tendances du
 * contenu court (soccer, soccer féminin, autres sports, sources publiques qui suivent les tendances), analyse ce qui
 * a percé et en tire 3 idées pour New Valkyria ; le Scénariste de 7 h s'en sert. Rien n'est publié ni envoyé. */

export const VEILLE_SETTING = "veille_rapports";
export const VEILLE_KEEP_DAYS = 30;
export const VEILLE_IDEAS = 3;
/** Un rapport plus vieux que ça n'est plus donné au Scénariste (le Mac était fermé quelques jours). */
export const VEILLE_FRESH_DAYS = 2;

export type VeilleScope = "soccer" | "soccer-feminin" | "autre-sport" | "createurs";
export const VEILLE_SCOPES: { id: VeilleScope; label: string }[] = [
  { id: "soccer-feminin", label: "Soccer féminin" },
  { id: "soccer", label: "Soccer" },
  { id: "autre-sport", label: "Autre sport" },
  { id: "createurs", label: "Tendance générale des créateurs" }
];
export const veilleScopeLabel = (id: string | null | undefined) => VEILLE_SCOPES.find((s) => s.id === id)?.label ?? "Tendance";

export type VeilleNetwork = "instagram" | "tiktok" | "youtube" | "web";
export const VEILLE_NETWORKS: { id: VeilleNetwork; label: string }[] = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "web", label: "Web" }
];
export const veilleNetworkLabel = (id: string | null | undefined) => VEILLE_NETWORKS.find((n) => n.id === id)?.label ?? "Web";

/** Les autres sports d'où l'on transpose des concepts au soccer. */
export const VEILLE_SPORTS = ["basketball", "gymnastique", "tennis", "hockey", "danse", "arts martiaux", "volleyball", "patinage artistique", "athlétisme", "natation"];

/** Les sources publiques qui suivent les tendances (lues sans jamais se connecter à un compte). */
export const VEILLE_SOURCES: { name: string; url: string; what: string }[] = [
  { name: "Centre créatif de TikTok", url: TIKTOK_CREATIVE_CENTER, what: "Mots-clics, sons et créateurs qui montent (pages publiques seulement)." },
  { name: "Later : tendances TikTok de la semaine", url: "https://later.com/blog/tiktok-trends/", what: "Formats et sons de la semaine, expliqués." },
  { name: "Later : tendances des Reels Instagram", url: "https://later.com/blog/instagram-reels-trends/", what: "Formats de Reels qui montent." },
  { name: "YouTube Culture et tendances", url: "https://www.youtube.com/trends/", what: "Rapports de YouTube sur ce qui monte." },
  { name: "Google Trends (Canada)", url: "https://trends.google.com/trending?geo=CA", what: "Ce que les gens cherchent au Canada et au Québec." },
  { name: "Social Media Today", url: "https://www.socialmediatoday.com/", what: "Nouveautés des réseaux (fonctions, algorithmes)." },
  { name: "Infolettre Link in Bio (Rachel Karten)", url: "https://www.milkkarten.net/", what: "Ce que les meilleures marques font sur les réseaux." }
];

export const VEILLE_RULES = [
  "Lis seulement des pages publiques : jamais de connexion à un compte, jamais de mot de passe, jamais de page derrière une connexion.",
  "Chaque tendance, percée et idée cite au moins un vrai lien que tu as ouvert ou trouvé aujourd'hui ; jamais un lien inventé.",
  "Jamais de chiffre inventé : des vues seulement si elles sont écrites sur la page ; « fois la normale » seulement si tu as aussi lu la normale du compte (médiane de ses dernières vidéos), sinon null.",
  "Une percée = au moins 5 fois la normale du compte quand on peut la mesurer ; sinon dis pourquoi elle compte (reprise partout, son qui monte, article de tendance).",
  "Pour chaque percée et tendance : le crochet des 3 premières secondes, la façon de filmer (angle, plan, rythme), le format, le son et l'appel à l'action.",
  "Les 3 idées sont pour le parent d'une fille de 8 à 14 ans dans les Laurentides : concept, crochet, comment la filmer.",
  "Sans visage pour les filles sans autorisation photo (pieds et ballon, de dos, de loin, cônes, texte à l'écran, voix de JP).",
  "Jamais les garçons ; jamais de prix ; jamais de nom d'enfant.",
  "On copie l'idée, jamais la vidéo, la musique ni le texte : crochets réécrits avec nos mots, son libre de droits ou la voix de JP.",
  "Le Valkyria Lab n'est plus une rubrique de contenu : ne le propose pas comme série."
];

export interface VeilleAnalysis {
  /** Le crochet des 3 premières secondes (décrit, jamais recopié mot pour mot). */
  hook: string;
  /** La façon de filmer : angle, plan, rythme. */
  filming: string;
  format: string;
  sound: string;
  cta: string;
  /** Pourquoi ça a marché, en une ou deux phrases. */
  why: string;
}

export interface VeilleExample {
  url: string;
  account: string | null;
  network: VeilleNetwork;
  views: number | null;
  normal: number | null;
  times: number | null;
}

export interface VeilleTrend {
  title: string;
  scope: VeilleScope;
  sport: string | null;
  network: VeilleNetwork;
  analysis: VeilleAnalysis;
  examples: VeilleExample[];
}

export interface VeilleBreakout extends VeilleExample {
  title: string;
  scope: VeilleScope;
  sport: string | null;
  analysis: VeilleAnalysis;
}

export interface VeilleIdea {
  title: string;
  concept: string;
  hook: string;
  /** Comment la filmer, plan par plan. */
  filming: string;
  format: FacelessFormat;
  cta: CtaId;
  /** Les liens d'où vient l'idée. */
  inspiredBy: string[];
  /** Pourquoi elle marchera auprès de nos parents. */
  whyHere: string;
}

export interface VeilleSource {
  title: string;
  url: string;
}

export interface VeilleReport {
  day: string;
  summary: string;
  trends: VeilleTrend[];
  breakouts: VeilleBreakout[];
  ideas: VeilleIdea[];
  sources: VeilleSource[];
  by: string;
  at: string;
  warnings: string[];
}

/** La forme attendue du fichier JSON écrit par la tâche programmée (donnée telle quelle dans le contexte). */
export const VEILLE_SHAPE = {
  summary: "3 phrases simples : ce qui ressort aujourd'hui",
  trends: [{ title: "nom court de la tendance", scope: "soccer | soccer-feminin | autre-sport | createurs", sport: "basketball… ou null", network: "instagram | tiktok | youtube | web", analysis: { hook: "le crochet des 3 premières secondes (décrit)", filming: "angle, plan, rythme", format: "format", sound: "son", cta: "appel à l'action", why: "pourquoi ça marche" }, examples: [{ url: "https://…", account: "@compte ou null", network: "tiktok", views: "nombre lu sur la page ou null", normal: "médiane du compte ou null" }] }],
  breakouts: [{ title: "ce que montre la vidéo", url: "https://…", account: "@compte", network: "tiktok", scope: "autre-sport", sport: "gymnastique", views: "nombre ou null", normal: "nombre ou null", analysis: { hook: "", filming: "", format: "", sound: "", cta: "", why: "" } }],
  ideas: [{ title: "titre court", concept: "le concept en 2 phrases", hook: "le crochet écrit pour nos parents (≤ 200 caractères)", filming: "comment la filmer, plan par plan, sans visage", format: "pieds-ballon | texte-ecran | titres-animes | voix-off", cta: "essai | ete | dm", inspiredBy: ["https://…"], whyHere: "pourquoi ça parlera au parent d'une fille de 8 à 14 ans des Laurentides" }],
  sources: [{ title: "nom de la page lue", url: "https://…" }]
};

const VEILLE_FORMAT_IDS = ["pieds-ballon", "texte-ecran", "titres-animes", "voix-off"] as const;
const VEILLE_CTA_IDS = ["essai", "ete", "dm"] as const;

const txt = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : typeof v === "number" ? String(v) : "";

export function cleanUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s.length > 600) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(/[\s ,]/g, "")) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/** « Fois la normale » : seulement si les vues et la normale du compte ont été lues (jamais un chiffre donné seul). */
export const timesOf = (views: number | null, normal: number | null): number | null =>
  views !== null && normal !== null && normal > 0 ? Math.round((views / normal) * 10) / 10 : null;

const pick = <T extends string>(v: unknown, ids: readonly T[], fallback: T): T => (typeof v === "string" && (ids as readonly string[]).includes(v.trim()) ? (v.trim() as T) : fallback);
const scopeOf = (v: unknown) => pick<VeilleScope>(v, ["soccer", "soccer-feminin", "autre-sport", "createurs"], "createurs");
const networkOf = (v: unknown) => pick<VeilleNetwork>(v, ["instagram", "tiktok", "youtube", "web"], "web");

function analysisOf(v: unknown): VeilleAnalysis {
  const a = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { hook: txt(a.hook, 400), filming: txt(a.filming, 400), format: txt(a.format, 200), sound: txt(a.sound, 200), cta: txt(a.cta, 200), why: txt(a.why, 500) };
}

function exampleOf(v: unknown): VeilleExample | null {
  const e = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const url = cleanUrl(e.url);
  if (!url) return null;
  const views = num(e.views);
  const normal = num(e.normal);
  return { url, account: txt(e.account, 80) || null, network: networkOf(e.network), views, normal, times: timesOf(views, normal) };
}

/** Ce qu'une idée ne peut jamais contenir (règles de l'académie). */
export function ideaProblems(i: { title: string; concept: string; hook: string; filming: string }): string[] {
  const all = `${i.title} ${i.concept} ${i.hook} ${i.filming}`;
  const out: string[] = [];
  if (/\bgar[cç]ons?\b/i.test(all)) out.push("parle des garçons");
  if (/\d+\s*\$|\$\s*\d+|\bprix\b/i.test(all)) out.push("parle de prix");
  return out;
}

/** Le rapport tel qu'on le range : chaque champ nettoyé, chaque lien vérifié, aucun chiffre deviné. Les erreurs
 *  empêchent de ranger (moins de 3 idées valables, aucune source) ; les avertissements sont gardés avec le rapport. */
export function normalizeVeilleReport(raw: unknown, meta: { day: string; by: string; at: string }): { report: VeilleReport | null; errors: string[]; warnings: string[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const errors: string[] = [];
  const warnings: string[] = [];
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);

  const trends: VeilleTrend[] = [];
  for (const t of arr(r.trends).slice(0, 12)) {
    const o = (t ?? {}) as Record<string, unknown>;
    const title = txt(o.title, 160);
    const examples = arr(o.examples).map(exampleOf).filter((e): e is VeilleExample => !!e).slice(0, 6);
    if (!title || !examples.length) {
      warnings.push(`Tendance écartée (${title || "sans titre"}) : pas de lien valable.`);
      continue;
    }
    trends.push({ title, scope: scopeOf(o.scope), sport: txt(o.sport, 40) || null, network: networkOf(o.network), analysis: analysisOf(o.analysis), examples });
  }

  const breakouts: VeilleBreakout[] = [];
  for (const b of arr(r.breakouts).slice(0, 15)) {
    const o = (b ?? {}) as Record<string, unknown>;
    const ex = exampleOf(o);
    if (!ex) {
      warnings.push("Percée écartée : lien manquant ou invalide.");
      continue;
    }
    breakouts.push({ ...ex, title: txt(o.title, 200) || ex.account || "Vidéo", scope: scopeOf(o.scope), sport: txt(o.sport, 40) || null, analysis: analysisOf(o.analysis) });
  }

  const ideas: VeilleIdea[] = [];
  for (const i of arr(r.ideas)) {
    const o = (i ?? {}) as Record<string, unknown>;
    const idea = {
      title: txt(o.title, 120),
      concept: txt(o.concept, 600),
      hook: txt(o.hook, 200),
      filming: txt(o.filming, 800),
      format: pick(o.format, VEILLE_FORMAT_IDS, "pieds-ballon") as FacelessFormat,
      cta: pick(o.cta, VEILLE_CTA_IDS, "essai") as CtaId,
      inspiredBy: arr(o.inspiredBy).map(cleanUrl).filter((u): u is string => !!u).slice(0, 4),
      whyHere: txt(o.whyHere, 400)
    };
    if (!idea.title || !idea.concept || !idea.hook || !idea.filming) {
      warnings.push(`Idée écartée (${idea.title || "sans titre"}) : il manque le concept, le crochet ou la façon de filmer.`);
      continue;
    }
    const problems = ideaProblems(idea);
    if (problems.length) {
      warnings.push(`Idée écartée (${idea.title}) : ${problems.join(", ")}.`);
      continue;
    }
    if (!idea.inspiredBy.length) warnings.push(`Idée « ${idea.title} » sans lien d'inspiration.`);
    if (typeof o.format === "string" && !(VEILLE_FORMAT_IDS as readonly string[]).includes(o.format.trim())) warnings.push(`Idée « ${idea.title} » : format remplacé par pieds et ballon (sans visage).`);
    ideas.push(idea);
    if (ideas.length === VEILLE_IDEAS) break;
  }
  if (ideas.length < VEILLE_IDEAS) errors.push(`Il faut ${VEILLE_IDEAS} idées complètes (${ideas.length} valable${ideas.length > 1 ? "s" : ""}).`);

  const seen = new Set<string>();
  const sources: VeilleSource[] = [];
  for (const s of arr(r.sources)) {
    const o = (s ?? {}) as Record<string, unknown>;
    const url = cleanUrl(o.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({ title: txt(o.title, 160) || new URL(url).hostname, url });
  }
  // Les liens des tendances et des percées comptent aussi comme sources lues.
  for (const u of [...trends.flatMap((t) => t.examples.map((e) => e.url)), ...breakouts.map((b) => b.url)])
    if (!seen.has(u)) {
      seen.add(u);
      sources.push({ title: new URL(u).hostname.replace(/^www\./, ""), url: u });
    }
  if (!sources.length) errors.push("Aucune source : un rapport de veille cite toujours ses liens.");

  const summary = txt(r.summary, 900);
  if (!summary) warnings.push("Pas de résumé.");
  if (errors.length) return { report: null, errors, warnings };
  return { report: { day: meta.day, summary, trends, breakouts, ideas, sources: sources.slice(0, 40), by: meta.by, at: meta.at, warnings }, errors, warnings };
}

/** L'historique des rapports : celui du jour remplace l'ancien du même jour, on garde 30 jours, le plus récent d'abord. */
export function keepVeilleReports(list: VeilleReport[], report: VeilleReport, keepDays = VEILLE_KEEP_DAYS): VeilleReport[] {
  const oldest = addDaysIso(report.day, -keepDays);
  return [report, ...list.filter((r) => r.day !== report.day)].filter((r) => r.day > oldest).sort((a, b) => b.day.localeCompare(a.day));
}

/** Le rapport à donner au Scénariste : celui du jour, sinon le plus récent des 2 derniers jours. */
export function veilleFor(list: VeilleReport[], today: string, freshDays = VEILLE_FRESH_DAYS): VeilleReport | null {
  const from = addDaysIso(today, -freshDays);
  return [...list].filter((r) => r.day <= today && r.day >= from).sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
}

/** Ce que le Scénariste reçoit de la veille (court : les 3 idées et les crochets des tendances). */
export function veilleBrief(r: VeilleReport | null) {
  if (!r) return null;
  return {
    jour: r.day,
    resume: r.summary,
    regle: "Au moins un des 3 scripts part d'une idée de la veille : garde le concept et la façon de filmer, réécris le crochet avec nos mots (on copie l'idée, jamais la vidéo, la musique ni le texte).",
    idees: r.ideas.map((i) => ({ title: i.title, concept: i.concept, hook: i.hook, filming: i.filming, format: i.format, cta: i.cta, inspiredBy: i.inspiredBy })),
    tendances: r.trends.slice(0, 6).map((t) => ({ title: t.title, ou: t.sport ?? veilleScopeLabel(t.scope), crochet: t.analysis.hook, tournage: t.analysis.filming }))
  };
}

/** Les percées mesurées à 5 fois la normale vont aussi dans la vigie (content_watch), où JP peut en faire un
 *  concept du labo des formats. */
export function veilleWatchRows(r: VeilleReport, min = WATCH_MIN_TIMES) {
  return r.breakouts
    .filter((b) => b.times !== null && b.times >= min)
    .map((b) => ({ network: b.network, country: "int", account: b.account ?? veilleNetworkLabel(b.network), externalId: b.url, url: b.url, title: b.title, views: b.views, normal: b.normal, times: b.times!, postedAt: null, sport: b.sport ?? (b.scope === "autre-sport" ? null : "soccer"), analysis: b.analysis }));
}

/** Les idées déjà proposées les derniers jours (pour ne pas les redonner). */
export function veilleSeen(list: VeilleReport[], today: string, days = 7): { ideas: string[]; urls: string[] } {
  const from = addDaysIso(today, -days);
  const recent = list.filter((r) => r.day < today && r.day >= from);
  return { ideas: recent.flatMap((r) => r.ideas.map((i) => `${r.day} · ${i.title} : ${i.hook}`)), urls: [...new Set(recent.flatMap((r) => [...r.breakouts.map((b) => b.url), ...r.trends.flatMap((t) => t.examples.map((e) => e.url))]))] };
}

/* ── 4. Le gardien de la réserve ──────────────────────────────────────── */

/** Ce que Will filme d'abord : les publications pas prêtes des 14 prochains jours, de la plus proche à la plus loin. */
export function shootFirst<T extends { date: string; status: string }>(rows: T[], today: string, days = 14, ready = ["monte", "publie"]): T[] {
  const end = addDaysIso(today, days);
  return rows.filter((r) => r.date >= today && r.date < end && !ready.includes(r.status)).sort((a, b) => a.date.localeCompare(b.date));
}

/* ── 5. Le rapport du lundi ───────────────────────────────────────────── */

export interface MondayInput {
  monday: string;
  goals: { network: string; label: string; followers: number | null; perWeekNeeded: number | null; lastWeek: number | null; onTrack: boolean | null }[];
  winner: { title: string; hook: string | null; by: "retention" | "views"; value: number | null } | null;
  tests: number;
  /** Règle des 100 de la semaine passée : gestes comptés et jours où on a compté. */
  hundred: { total: number; days: number };
  reserveDays: number;
  laboWinners: string[];
}

export interface MondayReport {
  monday: string;
  lines: string[];
  decision: string;
}

const fr = (n: number) => n.toLocaleString("fr-CA");

/** Le rapport du lundi : 4 constats et UNE décision (la plus urgente : réserve, règle des 100, abonnés, gagnant).
 *  Un chiffre inconnu s'écrit « pas encore lu », jamais inventé. */
export function mondayReport(x: MondayInput): MondayReport {
  const lines: string[] = [];
  for (const g of x.goals)
    lines.push(
      g.followers === null
        ? `${g.label} : pas encore lu (réseau pas branché).`
        : `${g.label} : ${fr(g.followers)} abonnés${g.lastWeek !== null ? `, ${g.lastWeek >= 0 ? "+" : ""}${fr(g.lastWeek)} cette semaine` : ""}${g.perWeekNeeded !== null ? ` pour ${fr(g.perWeekNeeded)} visés` : ""}${g.onTrack === null ? "." : g.onTrack ? " : dans le rythme." : " : en retard."}`
    );
  lines.push(
    x.winner
      ? `Gagnant de la semaine (sur ${x.tests} test${x.tests > 1 ? "s" : ""}) : « ${x.winner.hook ?? x.winner.title} »${x.winner.value !== null ? `, ${x.winner.by === "retention" ? `${Math.round(x.winner.value)} % qui restent` : `${fr(Math.round(x.winner.value))} vues`}` : ""}.`
      : "Gagnant de la semaine : pas encore de chiffres."
  );
  const perDay = x.hundred.days ? Math.round(x.hundred.total / 7) : null;
  lines.push(perDay === null ? "Règle des 100 : rien de compté la semaine passée." : `Règle des 100 : ${fr(x.hundred.total)} gestes en 7 jours, ${perDay} par jour en moyenne.`);
  lines.push(`Réserve : ${x.reserveDays} jour${x.reserveDays > 1 ? "s" : ""} de vidéos prêtes sur 14.`);
  if (x.laboWinners.length) lines.push(`Labo des formats : ${x.laboWinners.join(", ")} gagnant${x.laboWinners.length > 1 ? "s" : ""}.`);
  const late = x.goals.find((g) => g.onTrack === false);
  const decision =
    x.reserveDays < 14
      ? `Cette semaine, Will tourne d'abord la réserve (${x.reserveDays} jour${x.reserveDays > 1 ? "s" : ""} prêts sur 14) : rien de nouveau avant qu'elle soit pleine.`
      : perDay !== null && perDay < 100
        ? `Règle des 100 : ${perDay} par jour, il en manque ${100 - perDay}. Bloquer 40 minutes de messages chaque matin avant toute autre chose.`
        : late
          ? `${late.label} est en retard sur le rythme : reprendre le gagnant 3 fois cette semaine et répondre à chaque commentaire le jour même.`
          : x.winner
            ? `Reprendre le crochet gagnant 3 fois cette semaine (Reprise du gagnant), et ne changer qu'une seule chose.`
            : "Pas encore de chiffres : on garde le plan tel quel cette semaine.";
  return { monday: x.monday, lines, decision };
}

/* ── 6. Le recycleur ──────────────────────────────────────────────────── */

export const RECYCLE_AFTER_DAYS = 60;
export const RECYCLE_TOP = 0.1;

export interface RecycleItem {
  id: string;
  title: string;
  hook: string | null;
  family: Family | null;
  publishOn: string;
  views: number | null;
  recycled: boolean;
}

/** Les 10 % meilleures vidéos (par les vues, au moins une) publiées il y a 60 à 180 jours, pas encore ressorties. */
export function recyclePicks<T extends RecycleItem>(items: T[], today: string): T[] {
  const from = addDaysIso(today, -180);
  const to = addDaysIso(today, -RECYCLE_AFTER_DAYS);
  const pool = items.filter((i) => i.publishOn >= from && i.publishOn <= to && (i.views ?? 0) > 0);
  if (!pool.length) return [];
  const n = Math.max(1, Math.ceil(pool.length * RECYCLE_TOP));
  return [...pool].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, n).filter((i) => !i.recycled);
}

/** Un nouveau crochet de la même famille, jamais utilisé dans les 60 derniers jours. */
export function newHookFor(family: Family | null, used: Set<string>, bank: Hook[]): Hook | null {
  return bank.find((h) => (!family || h.family === family) && !used.has(h.text)) ?? bank.find((h) => !used.has(h.text)) ?? null;
}

/* ── 7. Les pubs ──────────────────────────────────────────────────────── */

export const ADS_FROM = "2027-02-01";
export const AD_DAILY_START_CENTS = 2000;
export const AD_DAILY_MAX_CENTS = 10000;
/** On monte au-delà de 20 $ par jour seulement si un essai coûte moins de 30 $. */
export const TRIAL_COST_TARGET_CENTS = 3000;

export const costPerTrial = (spentCents: number, trials: number): number | null => (trials > 0 ? Math.round(spentCents / trials) : null);

export interface AdCheck {
  today: string;
  dailyCents: number;
  approvedCents: number;
  spentCents: number;
  trials: number;
}

/** Ce qui empêche de lancer ou de monter une pub : avant le 1er févr., plus de 100 $ par jour, plus de 20 $ par jour
 *  sans un essai à moins de 30 $, ou le budget approuvé par JP déjà dépensé. */
export function adBlockers(x: AdCheck): string[] {
  const out: string[] = [];
  if (x.today < ADS_FROM) out.push("Les pubs commencent le 1er février 2027.");
  if (x.dailyCents > AD_DAILY_MAX_CENTS) out.push("Jamais plus de 100 $ par jour.");
  const cpt = costPerTrial(x.spentCents, x.trials);
  if (x.dailyCents > AD_DAILY_START_CENTS && (cpt === null || cpt >= TRIAL_COST_TARGET_CENTS)) out.push("Plus de 20 $ par jour seulement quand un essai coûte moins de 30 $.");
  if (x.approvedCents <= 0) out.push("JP n'a approuvé aucun montant.");
  else if (x.spentCents >= x.approvedCents) out.push("Le budget approuvé par JP est dépensé : arrêter ou approuver plus.");
  return out;
}

export const money = (cents: number | null) => (cents === null ? "—" : (cents / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" }));

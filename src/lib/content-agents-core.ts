/** Les 7 agents du contenu de la section 16 de la stratégie (JP, 10 déc. 2026, docs/strategie/strategie-contenu-avant-apres-2027.md),
 *  en mode assistant : ils préparent, JP clique. Fichier PUR (règles et calculs), testé.
 *  1. Monteur : sous-titres, 3 versions avec 3 crochets, légendes et formats de chaque réseau.
 *  2. Publicateur multi-réseaux : Facebook Reels, YouTube Shorts, TikTok, après le même clic de JP qu'Instagram.
 *  3. Vigie internationale : vidéos 5 fois la normale de leur compte (États-Unis, Angleterre, Espagne, Brésil, France),
 *     lues seulement par les accès officiels ; on copie l'idée, jamais la vidéo, la musique ni le texte.
 *  4. Gardien de la réserve : 14 jours de vidéos prêtes, sinon alerte et ce que Will filme d'abord.
 *  5. Rapport du lundi : abonnés contre le rythme, gagnant, règle des 100, une décision.
 *  6. Recycleur : les 10 % meilleures vidéos ressorties après 60 jours avec un nouveau crochet.
 *  7. Pubs (dès le 1er févr. 2027) : une pub par gagnant, coût par essai ; JP approuve chaque dollar. */

import { NO_PUBLISH_BEFORE } from "@/lib/content-machine";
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
  network: "instagram" | "youtube";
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

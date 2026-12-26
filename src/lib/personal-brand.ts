/** Ma marque (JP, 25 déc. 2026 : « le même système que l'académie, pour mon compte personnel, mon personal branding ») :
 *  JP Coach. Le cahier de marque, les comptes, les objectifs d'abonnés et le rythme de publication.
 *  Fichier PUR (testé). Le dépôt est public : aucun texte du cahier n'est écrit ici, tout vit en base
 *  (app_settings du tiroir « jp-coach », personal-brand-repo.ts). */

import type { FollowerNetwork } from "@/lib/marketing-posts-core";

export const BRAND_NETWORKS: FollowerNetwork[] = ["tiktok", "instagram", "youtube", "facebook"];

/* ── Le cahier de marque ──────────────────────────────────────────────── */

export type SectionGroup = "moi" | "public" | "contenu" | "suite";
export interface BrandSection {
  id: string;
  group: SectionGroup;
  label: string;
  help: string;
  /** « liste » : une idée par ligne. */
  kind: "texte" | "liste";
}

export const SECTION_GROUPS: { id: SectionGroup; label: string }[] = [
  { id: "moi", label: "Qui je suis" },
  { id: "public", label: "À qui je parle" },
  { id: "contenu", label: "Ce que je publie" },
  { id: "suite", label: "À trancher" }
];

export const BRAND_SECTIONS: BrandSection[] = [
  { id: "phrase", group: "moi", label: "Ma phrase de marque", help: "Qui tu aides, à faire quoi, et comment. Pour toi, pas pour ta bio.", kind: "texte" },
  { id: "connu", group: "moi", label: "Pour quoi je veux être connu", help: "Une chose par ligne.", kind: "liste" },
  { id: "refuse", group: "moi", label: "Ce que je refuse d'être", help: "Une chose par ligne.", kind: "liste" },
  { id: "croyance", group: "moi", label: "Ma croyance à contre-courant", help: "Ce que tu vois partout et que tu refuses, et ce que tu fais à la place.", kind: "texte" },
  { id: "difference", group: "moi", label: "Ma différence", help: "Une par ligne.", kind: "liste" },
  { id: "histoire", group: "moi", label: "Mon histoire, le tournant", help: "La version courte, celle que tu racontes.", kind: "texte" },
  { id: "client", group: "public", label: "Le parent à qui je parle", help: "Son enfant, ce qu'il cherche.", kind: "texte" },
  { id: "transformation", group: "public", label: "Ce qui change en trois mois", help: "Ce que le parent voit chez son enfant.", kind: "texte" },
  { id: "douleurs", group: "public", label: "Ce qui lui fait mal", help: "Une douleur par ligne : chaque ligne peut devenir une vidéo.", kind: "liste" },
  { id: "visuel", group: "contenu", label: "Mon style visuel", help: "Couleurs, lettrage, photos. Une règle par ligne.", kind: "liste" },
  { id: "univers", group: "contenu", label: "Mes types de vidéos", help: "Une par ligne.", kind: "liste" },
  { id: "epinglees", group: "contenu", label: "Mes 3 vidéos épinglées", help: "Une par ligne : pourquoi moi, comment je travaille, la preuve.", kind: "liste" },
  { id: "phrases", group: "contenu", label: "Mes phrases fortes", help: "Mot pour mot, une par ligne : accroches et textes à l'écran.", kind: "liste" },
  { id: "formats", group: "contenu", label: "Formats à tester", help: "Un par ligne.", kind: "liste" },
  { id: "regles", group: "contenu", label: "Mes règles", help: "Ce que tu fais toujours, ce que tu ne fais jamais.", kind: "liste" },
  { id: "trancher", group: "suite", label: "Il me reste à décider", help: "Une décision par ligne. Efface la ligne une fois décidée.", kind: "liste" }
];

/** Une ligne par idée, sans puce ni ligne vide. */
export const linesOf = (v: string | undefined): string[] =>
  (v ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);

/** Longueur maximale d'une bio, réseau par réseau (celles qu'on affiche avant de copier). */
export const BIO_LIMIT: Partial<Record<FollowerNetwork, number>> = { tiktok: 80, instagram: 150 };

export interface BrandState {
  /** Nom du compte sans « @ », réseau par réseau. */
  handles: Partial<Record<FollowerNetwork, string>>;
  /** Objectifs d'abonnés décidés par JP (vide = pas encore décidé, jamais inventé). */
  goals: Partial<Record<FollowerNetwork, number>>;
  goalDate: string | null;
  /** Vidéos par jour visées en ce moment, et depuis quel jour. */
  perDay: number;
  startOn: string;
  bio: string;
  /** Bios possibles, une par ligne. */
  bios: string;
  sections: Record<string, string>;
}

/** Première publication de JP Coach (calendrier du 16 déc. 2026) et premier palier du cahier : une vidéo par jour. */
export const DEFAULT_BRAND: BrandState = { handles: {}, goals: {}, goalDate: null, perDay: 1, startOn: "2027-01-11", bio: "", bios: "", sections: {} };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\r/g, "").slice(0, max) : "");

/** « @jp.coach », « https://www.tiktok.com/@jp.coach » → « jp.coach ». */
export function cleanHandle(raw: unknown): string {
  const s = String(raw ?? "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
  const last = s.includes("/") ? s.slice(s.lastIndexOf("/") + 1) : s;
  const h = last.replace(/^@/, "");
  return /^[A-Za-z0-9._-]{1,60}$/.test(h) ? h : "";
}

export function normalizeBrand(raw: unknown): BrandState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const handles: BrandState["handles"] = {};
  const goals: BrandState["goals"] = {};
  for (const n of BRAND_NETWORKS) {
    const h = cleanHandle(r.handles?.[n]);
    if (h) handles[n] = h;
    const g = r.goals?.[n];
    if (typeof g === "number" && Number.isFinite(g) && g > 0) goals[n] = Math.min(100_000_000, Math.round(g));
  }
  const sections: Record<string, string> = {};
  for (const s of BRAND_SECTIONS) {
    const v = text(r.sections?.[s.id], 6000);
    if (v.trim()) sections[s.id] = v;
  }
  const perDay = Number(r.perDay);
  return {
    handles,
    goals,
    goalDate: DATE.test(String(r.goalDate ?? "")) ? r.goalDate : null,
    perDay: Number.isInteger(perDay) && perDay >= 1 && perDay <= 4 ? perDay : DEFAULT_BRAND.perDay,
    startOn: DATE.test(String(r.startOn ?? "")) ? r.startOn : DEFAULT_BRAND.startOn,
    bio: text(r.bio, 400).trim(),
    bios: text(r.bios, 3000),
    sections
  };
}

export function profileUrl(network: FollowerNetwork, handle: string): string {
  if (network === "tiktok") return `https://www.tiktok.com/@${handle}`;
  if (network === "youtube") return `https://www.youtube.com/@${handle}`;
  return `https://www.${network}.com/${handle}`;
}

/** Le lien à mettre dans la bio (JP, 25 déc. 2026) : sa page de liens, qui trie chaque personne (jp-hub.ts). */
export const bioLink = (network: FollowerNetwork, site = "https://www.newvalkyria.com") => `${site.replace(/\/$/, "")}/jp?de=${network}`;
/** De sa page vers l'académie : le quiz, avec « JP Coach » déjà coché pour compter les familles. */
export const academyLink = (network: FollowerNetwork | null) => (network ? `/trouver-son-groupe?source=jpcoach-${network}` : "/trouver-son-groupe");

/* ── Le rythme : monter seulement si le palier tient ──────────────────── */

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const plus = (iso: string, n: number) => new Date(at(iso) + n * DAY).toISOString().slice(0, 10);
const monday = (iso: string) => plus(iso, -((new Date(at(iso)).getUTCDay() + 6) % 7));

/** Vidéos publiées par jour. La même vidéo sur 3 réseaux compte une fois : on prend le réseau où il y en a le plus, ou
 *  les vidéos marquées « publié » au calendrier s'il y en a davantage. */
export function publishedPerDay(posts: { network: string; posted_on: string }[], shoots: { publishOn: string | null; status: string }[]): Map<string, number> {
  const byNet = new Map<string, number>();
  for (const p of posts) byNet.set(`${p.posted_on}|${p.network}`, (byNet.get(`${p.posted_on}|${p.network}`) ?? 0) + 1);
  const out = new Map<string, number>();
  for (const [k, v] of byNet) {
    const day = k.slice(0, 10);
    out.set(day, Math.max(out.get(day) ?? 0, v));
  }
  const planned = new Map<string, number>();
  for (const s of shoots) if (s.status === "publie" && s.publishOn) planned.set(s.publishOn, (planned.get(s.publishOn) ?? 0) + 1);
  for (const [day, v] of planned) out.set(day, Math.max(out.get(day) ?? 0, v));
  return out;
}

export interface Rhythm {
  started: boolean;
  /** Vidéos de la semaine en cours (lundi à aujourd'hui) et ce qu'il fallait au soir d'aujourd'hui. */
  week: { done: number; target: number; full: number };
  /** Semaines complètes tenues de suite à ce palier (il en faut 4 pour monter). */
  held: number;
  canGoUp: boolean;
}
export const WEEKS_TO_GO_UP = 4;

export function rhythm(perDayDone: Map<string, number>, b: Pick<BrandState, "perDay" | "startOn">, today: string): Rhythm {
  const sum = (from: string, to: string) => {
    let n = 0;
    for (let d = from; d <= to; d = plus(d, 1)) n += perDayDone.get(d) ?? 0;
    return n;
  };
  const thisMonday = monday(today);
  const from = b.startOn > thisMonday ? b.startOn : thisMonday;
  const sunday = plus(thisMonday, 6);
  const days = (a: string, z: string) => (z < a ? 0 : Math.round((at(z) - at(a)) / DAY) + 1);
  let held = 0;
  // Seulement des semaines entières commencées à ce palier.
  for (let m = plus(thisMonday, -7); m >= b.startOn; m = plus(m, -7)) {
    if (sum(m, plus(m, 6)) < 7 * b.perDay) break;
    held++;
  }
  return {
    started: today >= b.startOn,
    week: { done: sum(thisMonday, today), target: days(from, today) * b.perDay, full: days(from, sunday) * b.perDay },
    held,
    canGoUp: held >= WEEKS_TO_GO_UP && b.perDay < 4
  };
}

/* ── Les objectifs d'abonnés ──────────────────────────────────────────── */

export interface BrandGoalRow {
  network: FollowerNetwork;
  followers: number | null;
  goal: number | null;
  pct: number | null;
  /** Abonnés à gagner par semaine d'ici la date ; null s'il manque l'objectif, la date ou un relevé. */
  perWeek: number | null;
}

export function brandGoals(b: Pick<BrandState, "goals" | "goalDate">, followers: { network: FollowerNetwork; followers: number | null }[], today: string): BrandGoalRow[] {
  return BRAND_NETWORKS.map((network) => {
    const now = followers.find((f) => f.network === network)?.followers ?? null;
    const goal = b.goals[network] ?? null;
    const left = b.goalDate && b.goalDate > today ? Math.max(1, Math.ceil((at(b.goalDate) - at(today)) / (7 * DAY))) : null;
    return {
      network,
      followers: now,
      goal,
      pct: now !== null && goal ? Math.min(100, Math.floor((now / goal) * 100)) : null,
      perWeek: now !== null && goal && left ? Math.ceil(Math.max(0, goal - now) / left) : null
    };
  });
}

/** Les prochaines vidéos : en retard d'abord, puis par date de publication ; les idées sans date à part. */
export function nextVideos<T extends { publish_on?: string | null; status: string }>(shoots: T[], today: string): { late: T[]; dated: T[]; ideas: T[]; done: T[] } {
  const open = shoots.filter((s) => s.status !== "publie");
  const by = (a: T, b: T) => (a.publish_on ?? "").localeCompare(b.publish_on ?? "");
  return {
    late: open.filter((s) => s.publish_on && s.publish_on < today).sort(by),
    dated: open.filter((s) => s.publish_on && s.publish_on >= today).sort(by),
    ideas: open.filter((s) => !s.publish_on),
    done: shoots.filter((s) => s.status === "publie").sort((a, b) => by(b, a))
  };
}

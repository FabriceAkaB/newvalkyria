import { cityByName, kmBetween, QC_CITIES } from "@/lib/club-map-core";
import { dayFr, deFr, hourFr, notForGirlsTrial, yearsOf, type TrialActivity } from "@/lib/trial-schedule";

/** « Trouver son groupe » (JP, 22 déc. 2026) : un quiz d'une minute, à la manière du « 100M$ roadmap » d'Alex Hormozi.
 *  Chaque famille repart avec un parcours clair : le bon groupe, le centre le plus proche et une vraie date d'essai lue
 *  dans l'horaire. Jamais un groupe, un lieu ou une date qui n'existe pas ; jamais de prix. Règles pures, testées. */

export const LEVELS = [
  { id: "debute", label: "Elle débute", hint: "Première saison, ou elle a envie d'essayer" },
  { id: "p3", label: "P3 ou D3", hint: "Elle joue en club et veut progresser" },
  { id: "p2", label: "P2 ou D2", hint: "Elle joue souvent et suit bien son groupe" },
  { id: "p1", label: "P1 ou D1", hint: "Le plus haut calibre de son âge" }
] as const;
export type Level = (typeof LEVELS)[number]["id"];

export const GOALS = [
  { id: "confiance", label: "Prendre confiance", promise: "On la fait réussir vite de petites choses, puis de plus grandes." },
  { id: "technique", label: "Mieux contrôler le ballon", promise: "Chaque pratique commence par du ball mastery : elle touche beaucoup le ballon." },
  { id: "plaisir", label: "S'amuser et se faire des amies", promise: "Elle s'entraîne seulement avec des filles, dans des équipes qui changent souvent." },
  { id: "haut-niveau", label: "Viser plus haut", promise: "Elle s'entraîne avec des filles qui la poussent, et une coach lui dit quoi travailler." }
] as const;
export type Goal = (typeof GOALS)[number]["id"];

export const levelOf = (id: unknown) => LEVELS.find((l) => l.id === id) ?? null;
export const goalOf = (id: unknown) => GOALS.find((g) => g.id === id) ?? null;

export interface QuizAnswers {
  birthYear: number;
  city: string;
  level: Level;
  goal: Goal;
  /** Jours possibles, 1 = lundi … 7 = dimanche ; vide = peu importe. */
  days: number[];
}

export const isoDay = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7;
export const DAY_NAMES = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** La ville d'une pratique, lue dans son lieu ; null = pas reconnue. */
export function placeCity(location: string | null): string | null {
  const l = strip(location ?? "");
  // Le nom le plus long d'abord : « Sainte-Anne-des-Plaines » avant un nom plus court.
  return [...QC_CITIES].sort((a, b) => b.name.length - a.name.length).find((c) => l.includes(strip(c.name)))?.name ?? null;
}

export interface QuizActivity extends TrialActivity {
  city: string;
  years: number[];
  elite: boolean;
}
/** Seulement les pratiques de groupe des filles (« Filles 2016-2017 », « … avancé ») : ni équipe, ni solo, ni privé. */
export function quizActivities(acts: (TrialActivity & { organization?: string | null })[]): QuizActivity[] {
  return acts.flatMap((a) => {
    const city = placeCity(a.location);
    const years = yearsOf(a.title);
    if (!/^filles\s+20\d\d/i.test(a.title.trim()) || !/pratique/i.test(a.type) || notForGirlsTrial(a) || !city || !years.length) return [];
    return [{ id: a.id, date: a.date, start: a.start, end: a.end, title: a.title, type: a.type, location: a.location, city, years, elite: /avanc|\bAV\b/i.test(a.title) }];
  });
}

/** Mêmes catégories que l'inscription (`birthYearFromDob`) : 2018 joue avec 2017, 2013 avec 2014. */
const groupYear = (year: number) => (year === 2018 ? 2017 : year === 2013 ? 2014 : year);
export const fitsYear = (a: Pick<QuizActivity, "years">, year: number) => groupYear(year) >= Math.min(...a.years) && groupYear(year) <= Math.max(...a.years);

export interface Recommendation {
  status: "date" | "attente";
  best: QuizActivity | null;
  others: QuizActivity[];
  km: number | null;
  /** Elle a le niveau du groupe élite, mais aucun n'est à l'horaire pour son âge en ce moment. */
  eliteLater: boolean;
  /** Aucun de ses jours ne marche : on propose quand même le meilleur. */
  daysIgnored: boolean;
}

export function recommend(q: QuizAnswers, acts: QuizActivity[], today: string): Recommendation {
  // Deux jours au moins, pour que l'équipe ait le temps de confirmer.
  const soonest = new Date(Date.parse(`${today}T12:00:00Z`) + 2 * 86_400_000).toISOString().slice(0, 10);
  const mine = acts.filter((a) => a.date >= soonest && fitsYear(a, q.birthYear));
  const elite = mine.filter((a) => a.elite);
  const base = mine.filter((a) => !a.elite);
  const wantsElite = q.level === "p1";
  const pool = wantsElite && elite.length ? elite : base;
  const eliteLater = wantsElite && !elite.length;
  if (!pool.length) return { status: "attente", best: null, others: [], km: null, eliteLater, daysIgnored: false };
  const onDays = q.days.length ? pool.filter((a) => q.days.includes(isoDay(a.date))) : pool;
  const list = onDays.length ? onDays : pool;
  const home = cityByName(q.city);
  const km = (a: QuizActivity) => {
    const c = home ? cityByName(a.city) : null;
    return home && c ? kmBetween(home, c) : null;
  };
  // Proche et bientôt : un jour d'attente pèse autant qu'un kilomètre.
  const score = (a: QuizActivity) => (km(a) ?? 0) + (Date.parse(a.date) - Date.parse(today)) / 86_400_000;
  const sorted = [...list].sort((a, b) => score(a) - score(b) || a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const best = sorted[0];
  const d = km(best);
  return { status: "date", best, others: sorted.slice(1, 3), km: d === null ? null : Math.round(d), eliteLater, daysIgnored: q.days.length > 0 && !onDays.length };
}

export const groupName = (a: Pick<QuizActivity, "years" | "elite">) => {
  const y = [...new Set(a.years)].sort();
  return `${a.elite ? "Groupe élite" : "Groupe"} ${y.length > 1 ? `${y[0]}-${y[y.length - 1]}` : y[0]}`;
};
export const slotLabel = (a: QuizActivity) => `${dayFr(a.date)}, ${a.end ? `de ${hourFr(a.start)} à ${hourFr(a.end)}` : `à ${hourFr(a.start)}`}, à ${a.city}`;

export interface RoadStep {
  title: string;
  text: string;
}
/** La feuille de route : trois étapes, ce qui arrive et qui s'en occupe. */
export function roadmap(girl: string, q: QuizAnswers, r: Recommendation): RoadStep[] {
  const name = girl.trim() || "votre fille";
  if (r.status === "attente")
    return [
      { title: "On n'a pas encore de groupe à l'horaire pour son âge", text: `On préfère vous le dire tout de suite. Laissez vos coordonnées : on vous écrit dès qu'un groupe convient à ${name}.` },
      { title: "En attendant, 10 minutes à la maison", text: "Notre routine de ballon gratuite, à faire dans le salon." }
    ];
  return [
    { title: `Un essai gratuit avec le ${groupName(r.best!).toLowerCase()}`, text: `Une vraie pratique avec des filles de son âge. ${goalOf(q.goal)!.promise}` },
    {
      title: "Une coach vous dit où elle en est",
      text: r.eliteLater
        ? `Son niveau est celui de notre groupe élite, qui n'est pas à l'horaire pour son âge en ce moment. La coach regarde ${name} jouer et vous dit la suite.`
        : q.level === "p1"
          ? `Le groupe élite demande beaucoup. La coach regarde ${name} jouer et confirme avec vous si c'est le bon groupe.`
          : `À la fin de la pratique, elle vous dit ce que ${name} fait bien, quoi travailler, et si ce groupe lui convient.`
    },
    { title: "Vous décidez ensemble", text: "Aucun engagement. Si elle a aimé ça, on vous explique la suite de vive voix." }
  ];
}

export interface SavedQuiz {
  level: Level;
  goal: Goal;
  days: number[];
  birthYear: number;
  status: Recommendation["status"];
  wishActivityId: string | null;
  /** « Groupe élite 2016-2017 · lundi 11 janvier, de 18 h à 19 h 25, à Blainville ». */
  wish: string | null;
}
export function parseSavedQuiz(raw: unknown): SavedQuiz | null {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, any> | null;
  if (!r || !levelOf(r.level) || !goalOf(r.goal)) return null;
  return {
    level: r.level,
    goal: r.goal,
    days: Array.isArray(r.days) ? r.days.filter((d: unknown): d is number => typeof d === "number" && d >= 1 && d <= 7) : [],
    birthYear: Number(r.birthYear) || 0,
    status: r.status === "date" ? "date" : "attente",
    wishActivityId: typeof r.wishActivityId === "string" ? r.wishActivityId : null,
    wish: typeof r.wish === "string" ? r.wish.slice(0, 200) : null
  };
}
export const quizLine = (q: SavedQuiz) => [levelOf(q.level)!.label, goalOf(q.goal)!.label, q.wish ? `souhaite : ${q.wish}` : "aucun groupe à l'horaire pour son âge"].join(" · ");

/** « J7Z1A1 » → « J7Z 1A1 » ; null = pas un code postal canadien. */
export function postalCode(raw: unknown): string | null {
  const s = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(s) ? `${s.slice(0, 3)} ${s.slice(3)}` : null;
}

/* ── La lettre par la poste ─────────────────────────────── */

export interface LetterInput {
  parentName: string;
  girl: string;
  quiz: SavedQuiz;
}
/** Lettre de bienvenue : son prénom, ce que la famille a répondu, la prochaine étape. Jamais un prix ni une offre. */
export function welcomeLetter(i: LetterInput): string[] {
  const g = i.girl.trim().split(/\s+/)[0] || "votre fille";
  const first = i.parentName.trim().split(/\s+/)[0];
  return [
    first ? `Bonjour ${first},` : "Bonjour,",
    `Merci d'avoir pris une minute pour nous parler ${deFr(g)}. Vous nous avez dit que le plus important pour elle, c'est : ${goalOf(i.quiz.goal)!.label.toLowerCase()}. On l'a noté, et sa coach le saura avant son arrivée.`,
    goalOf(i.quiz.goal)!.promise,
    i.quiz.wish ? `Voici le groupe qui lui correspond : ${i.quiz.wish}. Si la date ne marche plus, écrivez-nous et on en trouve une autre.` : `On n'a pas encore de groupe pour son âge à l'horaire. On vous écrit dès que ça change.`,
    `En attendant, essayez ceci à la maison : un ballon, 10 minutes, et ${g} vous montre ce qu'elle sait faire. Notre routine gratuite est sur newvalkyria.com/routine-maison.`,
    "Au plaisir de la voir sur le terrain,"
  ];
}

export interface QuizStat {
  label: string;
  count: number;
}
export function quizStats(rows: { quiz: SavedQuiz; city: string | null }[]): { levels: QuizStat[]; goals: QuizStat[]; cities: QuizStat[]; waiting: number } {
  const tally = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
  return {
    levels: tally(rows.map((r) => levelOf(r.quiz.level)!.label)),
    goals: tally(rows.map((r) => goalOf(r.quiz.goal)!.label)),
    cities: tally(rows.map((r) => cityByName(r.city ?? "")?.name ?? (r.city?.trim() || "Ville inconnue"))),
    waiting: rows.filter((r) => r.quiz.status === "attente").length
  };
}

/* ── Le tunnel de l'académie, /academie (JP, 25 déc. 2026) : les coordonnées d'abord, gardées même si la famille part. ── */

export const isLeadToken = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
export interface LeadContact {
  name: string;
  email: string | null;
  phone: string | null;
}
/** Un courriel ou un cellulaire suffit pour garder la famille ; ni l'un ni l'autre = rien à garder. */
export function readLeadContact(raw: Record<string, unknown>): LeadContact | null {
  const t = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const email = t(raw.email, 160).toLowerCase();
  const phone = t(raw.phone, 30);
  const digits = phone.replace(/\D/g, "").length;
  const c = { name: t(raw.name, 80), email: /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(email) ? email : null, phone: digits >= 10 && digits <= 15 ? phone : null };
  return c.email || c.phone ? c : null;
}
/** Le premier champ à corriger, ou null. */
export function leadContactError(raw: { name: string; email: string; phone: string }): string | null {
  const c = readLeadContact(raw);
  if (raw.name.trim().length < 2) return "Écrivez votre nom.";
  if (!c?.phone) return "Entrez un numéro de cellulaire à 10 chiffres.";
  return c.email ? null : "Entrez votre courriel.";
}

export interface LeadDraft {
  girl: string;
  birthYear: number | null;
  city: string;
  level: Level | null;
  goal: Goal | null;
}
export function readLeadDraft(raw: unknown): LeadDraft {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const y = Number(r.birthYear);
  return { girl: t(r.girl, 60), birthYear: Number.isInteger(y) && y >= 2005 && y <= 2025 ? y : null, city: t(r.city, 80), level: levelOf(r.level)?.id ?? null, goal: goalOf(r.goal)?.id ?? null };
}
/** Ce qu'on sait déjà d'elle, pour l'appel. */
export const leadDraftLine = (d: LeadDraft) => [d.girl, d.birthYear ? `née en ${d.birthYear}` : "", d.city, levelOf(d.level)?.label ?? "", goalOf(d.goal)?.label ?? ""].filter(Boolean).join(", ");

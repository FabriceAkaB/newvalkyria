import { STRIPE_PERCENT } from "@/lib/launch-calculator";
import type { LoyaltyBox } from "@/lib/loyalty-box";

/** Les paris de la saison (JP, 22 déc. 2026 : « à la fin de la saison, voir si c'est un bon concept ou même pas »).
 *  Chaque stratégie a sa règle écrite d'avance : ce qu'on mesure, quand on tranche, et ce qui veut dire oui ou non.
 *  Trop peu de données = « trop tôt », jamais un verdict au hasard. Règles pures, testées. */

export type Verdict = "trop-tot" | "marche" | "ajuster" | "arreter" | "inconnu";
export const VERDICTS: Record<Verdict, { label: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  "trop-tot": { label: "Trop tôt", tone: "muted" },
  marche: { label: "Ça marche", tone: "good" },
  ajuster: { label: "À ajuster", tone: "warn" },
  arreter: { label: "Ça ne marche pas", tone: "bad" },
  inconnu: { label: "Pas lisible", tone: "muted" }
};

export interface FunnelCount {
  /** Demandes d'essai. */
  requests: number;
  /** Essais dont la date est passée. */
  trials: number;
  /** Devenues inscriptions payées. */
  signed: number;
  /** Demandes de plus de 30 jours, et celles d'entre elles qui se sont inscrites : les seules comparées. */
  matureRequests: number;
  matureSigned: number;
}
export interface QuizFacts {
  quiz: FunnelCount;
  /** L'ancien formulaire d'essai, même saison. */
  form: FunnelCount;
}
export interface BetResult {
  verdict: Verdict;
  why: string;
}

export const QUIZ_MIN = 20;
export const QUIZ_DECIDE_ON = "2027-05-01";
export const BOX_DECIDE_ON = "2028-01-15";
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Sans assez de demandes à l'ancien formulaire pour comparer : au moins une inscription sur quatre demandes. */
export const QUIZ_TARGET = 0.25;

/** Le quiz marche s'il amène autant d'inscriptions par demande que l'ancien formulaire, ou plus. */
export function quizVerdict(f: QuizFacts | null): BetResult {
  if (!f) return { verdict: "inconnu", why: "Les demandes d'essai n'ont pas pu être lues." };
  if (f.quiz.matureRequests < QUIZ_MIN) return { verdict: "trop-tot", why: `Il faut ${QUIZ_MIN} demandes de plus de 30 jours pour juger. Il y en a ${f.quiz.matureRequests}.` };
  const quiz = f.quiz.matureSigned / f.quiz.matureRequests;
  const enough = f.form.matureRequests >= QUIZ_MIN;
  const form = enough ? f.form.matureSigned / f.form.matureRequests : QUIZ_TARGET;
  const why = `${pct(quiz)} des demandes du quiz deviennent des inscriptions, ${enough ? `contre ${pct(form)} avec l'ancien formulaire` : `pour un but de ${pct(form)}`}.`;
  if (quiz >= form && quiz > 0) return { verdict: "marche", why };
  return { verdict: quiz >= form * 0.7 && quiz > 0 ? "ajuster" : "arreter", why };
}

/** Ce qui s'est vraiment passé avec la box, noté par JP. null = pas encore noté. */
export interface LoyaltyActual {
  /** Nouvelles filles amenées par une amie. */
  friends: number | null;
  /** Filles inscrites à l'été et à l'hiver ensemble. */
  annual: number | null;
  /** Parmi elles, celles qui disent que l'offre les a décidées. */
  thanks: number | null;
  boxes: number | null;
  /** Rabais donnés à la place de la box. */
  rebateCents: number | null;
  /** Coût réel d'une box. */
  boxCents: number | null;
  /** Vidéos d'ouverture publiées par les familles. */
  posts: number | null;
}
export const EMPTY_ACTUAL: LoyaltyActual = { friends: null, annual: null, thanks: null, boxes: null, rebateCents: null, boxCents: null, posts: null };
export function normalizeActual(raw: unknown): LoyaltyActual {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.keys(EMPTY_ACTUAL).map((k) => [k, typeof r[k] === "number" && Number.isFinite(r[k]) && (r[k] as number) >= 0 ? Math.min(100_000_000, Math.round(r[k] as number)) : null])) as unknown as LoyaltyActual;
}

export interface BoxResult extends BetResult {
  /** Ce que les filles de plus laissent, ce que l'offre a coûté, et la différence. */
  gainCents: number | null;
  costCents: number | null;
  netCents: number | null;
}
/** On compte seulement les filles venues ou restées GRÂCE à l'offre : une fille qui serait revenue quand même ne rapporte rien de plus. */
export function boxVerdict(b: LoyaltyBox, kitCents: number): BoxResult {
  const a = b.actual ?? EMPTY_ACTUAL;
  const missing = [a.friends === null && "les amies inscrites", a.thanks === null && "les filles décidées par l'offre", a.boxes === null && "les box remises", a.rebateCents === null && "les rabais donnés", a.boxCents === null && "le vrai coût d'une box"].filter((x): x is string => Boolean(x));
  if (missing.length) return { verdict: "trop-tot", why: `À noter : ${missing.join(", ")}.`, gainCents: null, costCents: null, netCents: null };
  const margin = (price: number) => Math.round(price * (1 - STRIPE_PERCENT)) - kitCents;
  const gainCents = a.friends! * margin(b.summerCents) + a.thanks! * margin(b.winterCents);
  const costCents = a.friends! * Math.round(b.summerCents * b.friendPct) + a.rebateCents! + a.boxes! * a.boxCents!;
  const netCents = gainCents - costCents;
  if (!a.friends && !a.thanks) return { verdict: costCents ? "arreter" : "trop-tot", why: costCents ? "L'offre a coûté de l'argent, et aucune fille n'est venue ou restée grâce à elle." : "Aucune famille n'a encore pris l'offre.", gainCents, costCents, netCents };
  // Au moins 1,50 $ rentré pour chaque dollar donné : sinon, l'effort ne vaut pas la peine.
  const verdict: Verdict = netCents <= 0 ? "arreter" : gainCents >= costCents * 1.5 ? "marche" : "ajuster";
  return { verdict, why: costCents ? `Chaque dollar donné en a ramené ${(gainCents / costCents).toFixed(2).replace(".", ",")}.` : "Des filles de plus, sans rien donner.", gainCents, costCents, netCents };
}

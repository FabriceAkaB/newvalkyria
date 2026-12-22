/** Possibilités de financement (JP et Christine, 22 déc. 2026) : chaque idée pour payer un projet sans toucher aux
 *  finances de l'académie, ce qu'elle peut rapporter, et ce qu'il faut régler avant de la lancer. Règles pures, testées. */

export type IdeaStatus = "verifier" | "idee" | "oui" | "faite" | "non";
export const IDEA_STATUSES: { key: IdeaStatus; label: string }[] = [
  { key: "idee", label: "Idée" },
  { key: "verifier", label: "À vérifier avant" },
  { key: "oui", label: "On y va" },
  { key: "faite", label: "Faite" },
  { key: "non", label: "Non" }
];

/** Un montant vraiment reçu : combien, quand, par qui ou par quoi. */
export interface FundGift {
  id: string;
  cents: number;
  on: string;
  note: string;
  by: string;
}

export interface FundIdea {
  id: string;
  title: string;
  detail: string;
  project: string;
  by: string;
  /** Ce que chaque fille ramasse, et combien de filles participent ; null = pas chiffré. */
  perGirlCents: number | null;
  girls: number | null;
  /** Ce que l'idée coûte ; null = pas encore connu. */
  costCents: number | null;
  /** À régler avant de commencer. */
  before: string;
  status: IdeaStatus;
  /** L'argent vraiment ramassé, montant par montant. */
  gifts: FundGift[];
}

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const num = (x: unknown, max = 100_000_000) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), max) : null);

export function normalizeIdeas(raw: unknown): FundIdea[] {
  return (Array.isArray(raw) ? raw.slice(0, 60) : [])
    .map((r: Record<string, unknown>, i) => ({
      id: text(r?.id, 40) || `i${i}`,
      title: text(r?.title, 120),
      detail: text(r?.detail, 800),
      project: text(r?.project, 80),
      by: text(r?.by, 40),
      perGirlCents: num(r?.perGirlCents),
      girls: num(r?.girls, 1000),
      costCents: num(r?.costCents),
      before: text(r?.before, 600),
      status: IDEA_STATUSES.some((s) => s.key === r?.status) ? (r.status as IdeaStatus) : ("idee" as const),
      gifts: (Array.isArray(r?.gifts) ? r.gifts.slice(0, 500) : [])
        .map((g: Record<string, unknown>, j: number) => ({ id: text(g?.id, 40) || `g${j}`, cents: num(g?.cents) ?? 0, on: /^\d{4}-\d{2}-\d{2}$/.test(String(g?.on)) ? String(g.on) : "", note: text(g?.note, 160), by: text(g?.by, 40) }))
        .filter((g) => g.cents > 0)
    }))
    .filter((x) => x.title);
}

/** Ce que l'idée peut rapporter. `atMost` : le coût n'est pas connu, donc c'est un maximum. */
export function ideaPotential(x: FundIdea): { cents: number; atMost: boolean } | null {
  if (x.perGirlCents === null || x.girls === null) return null;
  return { cents: x.perGirlCents * x.girls - (x.costCents ?? 0), atMost: x.costCents === null };
}

export const ideaRaised = (x: FundIdea) => x.gifts.reduce((s, g) => s + g.cents, 0);
export const raisedTotal = (xs: FundIdea[]) => xs.reduce((s, x) => s + ideaRaised(x), 0);

/** Le voyage de 2028 : le projet que ces idées paient, préparé dès la saison d'été. */
export const TRIP_PROJECT = "Voyage en France 2028";
export const TOURNAMENTS_IDEA = "trois-tournois";

export interface FundProject {
  title: string;
  /** Ce que les idées retenues ou à l'étude visent, sans les refusées. */
  goalCents: number;
  raisedCents: number;
  girls: number;
  /** Ce que l'argent ramassé enlève déjà au prix de chaque famille. */
  offPerGirlCents: number;
  pct: number;
}
export function fundProject(title: string, ideas: FundIdea[], girls: number): FundProject {
  const mine = ideas.filter((x) => x.project === title);
  const raisedCents = raisedTotal(mine);
  const goalCents = mine.filter((x) => x.status !== "non").reduce((s, x) => s + Math.max(0, ideaPotential(x)?.cents ?? 0), 0);
  return { title, goalCents, raisedCents, girls, offPerGirlCents: girls ? Math.floor(raisedCents / girls) : 0, pct: goalCents ? Math.min(100, Math.round((raisedCents / goalCents) * 100)) : 0 };
}

/** Du plus gros montant possible au plus petit ; pas chiffrées ensuite, refusées à la fin. */
export function sortIdeas(xs: FundIdea[]): FundIdea[] {
  return [...xs].sort((a, b) => Number(a.status === "non") - Number(b.status === "non") || (ideaPotential(b)?.cents ?? -1) - (ideaPotential(a)?.cents ?? -1));
}

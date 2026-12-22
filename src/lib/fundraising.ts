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
  /** Jour de l'activité ; null = date à choisir (`when` dit quand à peu près). */
  on: string | null;
  when: string;
  /** L'argent vraiment ramassé, montant par montant. */
  gifts: FundGift[];
}

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const num = (x: unknown, max = 100_000_000) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), max) : null);

const isoOrNull = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);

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
      on: isoOrNull(r?.on),
      when: text(r?.when, 60),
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
/** Une activité par tournoi du plan du voyage (« tournoi-t1 ») : son montant vient toujours du plan. */
export const TOURNAMENT_PREFIX = "tournoi-";
export const isTournamentIdea = (id: string) => id.startsWith(TOURNAMENT_PREFIX);
/** Une activité retenue (ou faite) va au calendrier ; le reste est dans la boîte à idées. */
export const isActivity = (x: Pick<FundIdea, "status">) => x.status === "oui" || x.status === "faite";

export interface FundProject {
  title: string;
  /** Ce que visent les activités retenues ; une idée pas encore décidée ne compte pas. */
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
  const goalCents = mine.filter(isActivity).reduce((s, x) => s + Math.max(0, ideaPotential(x)?.cents ?? 0), 0);
  return { title, goalCents, raisedCents, girls, offPerGirlCents: girls ? Math.floor(raisedCents / girls) : 0, pct: goalCents ? Math.min(100, Math.round((raisedCents / goalCents) * 100)) : 0 };
}

/** Du plus gros montant possible au plus petit ; pas chiffrées ensuite, refusées à la fin. */
export function sortIdeas(xs: FundIdea[]): FundIdea[] {
  return [...xs].sort((a, b) => Number(a.status === "non") - Number(b.status === "non") || (ideaPotential(b)?.cents ?? -1) - (ideaPotential(a)?.cents ?? -1));
}

/* ── La cagnotte ─────────────────────────────────────────────
 * Tout l'argent des activités va dans un seul pot, partagé également entre les joueuses confirmées. Quand une joueuse
 * ne continue pas, sa part reste dans le pot : elle se redistribue également aux autres (JP, 22 déc. 2026). */

export interface TripGirl {
  id: string;
  name: string;
  /** Jour où elle n'est plus du voyage ; null = elle part. */
  leftOn: string | null;
}
export interface FundMeeting {
  id: string;
  on: string;
  time: string;
  place: string;
  topic: string;
  /** Ce qui a été décidé. */
  notes: string;
}
export interface Campaign {
  girls: TripGirl[];
  meetings: FundMeeting[];
}

export function normalizeCampaign(raw: unknown): Campaign {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max) : []) as Record<string, unknown>[];
  return {
    girls: list(r.girls, 100).map((g, i) => ({ id: text(g.id, 40) || `g${i}`, name: text(g.name, 60), leftOn: isoOrNull(g.leftOn) })).filter((g) => g.name),
    meetings: list(r.meetings, 200)
      .map((m, i) => ({ id: text(m.id, 40) || `m${i}`, on: isoOrNull(m.on) ?? "", time: /^\d{2}:\d{2}$/.test(String(m.time)) ? String(m.time) : "", place: text(m.place, 120), topic: text(m.topic, 160), notes: text(m.notes, 1000) }))
      .filter((m) => m.on)
  };
}

export interface Pot {
  totalCents: number;
  /** Joueuses qui partagent la cagnotte ; `planned` = aucune confirmée, on montre pour le nombre prévu. */
  sharing: number;
  planned: boolean;
  shareCents: number;
  /** Sous que le partage égal ne peut pas diviser : ils restent dans la cagnotte. */
  restCents: number;
  /** Prix complet d'une joueuse, et ce que sa famille aurait encore à payer aujourd'hui. */
  priceCents: number;
  leftCents: number;
  departures: { girl: TripGirl; shareCents: number; others: number; eachCents: number }[];
}

export function computePot(ideas: FundIdea[], c: Campaign, plannedGirls: number, priceCents: number): Pot {
  const gifts = ideas.flatMap((x) => x.gifts);
  const totalCents = raisedTotal(ideas);
  const staying = c.girls.filter((g) => !g.leftOn);
  const planned = c.girls.length === 0;
  const sharing = planned ? plannedGirls : staying.length;
  const shareCents = sharing ? Math.floor(totalCents / sharing) : 0;
  const gone = c.girls.filter((g) => g.leftOn).sort((a, b) => a.leftOn!.localeCompare(b.leftOn!));
  const departures = gone.map((girl, i) => {
    // Le pot et le groupe du jour de son départ : ce qui est ramassé ensuite n'a jamais été à elle.
    const pot = gifts.filter((g) => !g.on || g.on <= girl.leftOn!).reduce((s, g) => s + g.cents, 0);
    const before = c.girls.length - i;
    const share = Math.floor(pot / before);
    return { girl, shareCents: share, others: before - 1, eachCents: before > 1 ? Math.floor(share / (before - 1)) : 0 };
  });
  return { totalCents, sharing, planned, shareCents, restCents: totalCents - shareCents * sharing, priceCents, leftCents: Math.max(0, priceCents - shareCents), departures };
}

export type CalendarItem = { kind: "activite"; on: string | null; when: string; idea: FundIdea } | { kind: "reunion"; on: string; when: string; meeting: FundMeeting };
/** Activités et réunions dans l'ordre ; celles sans date à la fin. */
export function campaignCalendar(ideas: FundIdea[], meetings: FundMeeting[]): CalendarItem[] {
  return [
    ...ideas.filter(isActivity).map((idea) => ({ kind: "activite" as const, on: idea.on, when: idea.when, idea })),
    ...meetings.map((meeting) => ({ kind: "reunion" as const, on: meeting.on, when: meeting.time, meeting }))
  ].sort((a, b) => (a.on ?? "9999").localeCompare(b.on ?? "9999") || (a.kind === "activite" && b.kind === "activite" ? a.idea.title.localeCompare(b.idea.title, "fr", { numeric: true }) : a.when.localeCompare(b.when)));
}

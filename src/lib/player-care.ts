/** Joueuses prises en charge (JP, 20 déc. 2026) : aux premières séances d'une saison, chaque coach prend 1 ou 2 filles à
 *  part, leur demande leurs objectifs, ce qu'elles veulent travailler et ce qu'elles aimeraient faire, le note, puis les
 *  suit toute la saison. Règles pures, testées. */

export interface CareUpdate {
  at: string;
  text: string;
}

export interface CareEntry {
  id: string;
  coachId: string;
  coachName: string;
  registrationId: string;
  goals: string;
  wantsToWork: string;
  wouldLike: string;
  myPlan: string;
  updates: CareUpdate[];
}

export const CARE_QUESTIONS = [
  { key: "goals", label: "Ses objectifs cette saison", ask: "« Si cette saison était parfaite, tu aurais réussi quoi ? »" },
  { key: "wantsToWork", label: "Ce qu'elle veut travailler", ask: "« Qu'est-ce que tu veux qu'on travaille ensemble ? »" },
  { key: "wouldLike", label: "Ce qu'elle aimerait faire", ask: "« C'est quoi, la pratique dont tu rêves ? »" },
  { key: "myPlan", label: "Ce que je fais pour elle", ask: "Un geste précis, à chaque pratique." }
] as const;
export type CareField = (typeof CARE_QUESTIONS)[number]["key"];

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Trois semaines au début de la saison, et trois semaines au retour des Fêtes : le moment de prendre ses filles. */
export function careWindow(today: string, seasonStart: string | null): { open: boolean; until: string | null } {
  const y = today.slice(0, 4);
  const windows = [...(seasonStart ? [[seasonStart, addDays(seasonStart, 21)]] : []), [`${y}-01-04`, `${y}-01-25`]];
  const w = windows.find(([from, to]) => today >= from && today <= to);
  return { open: Boolean(w), until: w?.[1] ?? null };
}

/** Les filles de la séance que personne ne suit encore, et celles que je suis déjà. */
export function careForPractice<E extends CareEntry>(roster: { registrationId: string; name: string }[], entries: E[], coachId: string) {
  const byGirl = new Map(entries.map((e) => [e.registrationId, e]));
  return {
    mine: roster.filter((g) => byGirl.get(g.registrationId)?.coachId === coachId).map((g) => ({ ...g, entry: byGirl.get(g.registrationId)! })),
    free: roster.filter((g) => !byGirl.has(g.registrationId))
  };
}

/** Sans nouvelle note depuis 4 semaines : le coach reparle à la fille. */
export function needsNews(e: CareEntry & { updatedAt?: string }, today: string): boolean {
  const last = [...e.updates.map((u) => u.at.slice(0, 10)), e.updatedAt?.slice(0, 10) ?? ""].sort().pop() ?? "";
  return Boolean(last) && addDays(last, 28) <= today;
}

export const cleanText = (v: unknown, max = 600) => (typeof v === "string" ? v.trim().slice(0, max) : "");

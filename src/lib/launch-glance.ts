/** La saison en un coup d'œil (JP, 23 déc. 2026) : la satisfaction des parents d'une saison à l'autre, d'après les
 *  sondages. Seule la question « Recommanderiez-vous ? » a été posée aux deux saisons : c'est la seule qu'on compare. */

export interface SurveyAnswerRow {
  recommend: number | null;
  answers: Record<string, unknown>;
}
export interface SatisfactionSeason {
  label: string;
  responses: number;
  average: number;
  /** Nombre de familles par note : 10, 9, puis 8 et moins. */
  tens: number;
  nines: number;
  lower: number;
}
export interface SatisfactionPart {
  key: string;
  label: string;
  average: number;
  responses: number;
}
export interface Satisfaction {
  seasons: SatisfactionSeason[];
  /** Notes sur 5 du dernier sondage qui les pose, de la plus haute à la plus basse. */
  parts: SatisfactionPart[];
  partsFrom: string | null;
  /** Plaisir des filles à la borne, sur 10, mois par mois. */
  girls: { month: string; average: number; responses: number }[];
}

export const SATISFACTION_PARTS = [
  { key: "sat_terrain", label: "Sur le terrain" },
  { key: "sat_organisation", label: "L'organisation" },
  { key: "sat_admin", label: "L'administratif" }
];

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** « Été 2026 : bilan des parents (…) » → « Été 2026 » ; « Avant le bulletin de mi-saison (Saison 2026-2027) » → « Mi-saison 2026-2027 ». */
export function surveyLabel(title: string): string {
  const years = title.match(/20\d\d-20\d\d/)?.[0];
  if (years && /mi-saison/i.test(title)) return `Mi-saison ${years}`;
  if (years && /fin de saison/i.test(title)) return `Fin de saison ${years}`;
  return title.split(/\s*[:(]/)[0].trim();
}

/** null = personne n'a répondu : on ne montre jamais une saison vide. */
export function seasonSatisfaction(label: string, rows: SurveyAnswerRow[]): SatisfactionSeason | null {
  const notes = rows.map((r) => r.recommend).filter((n): n is number => typeof n === "number" && n >= 0 && n <= 10);
  if (!notes.length) return null;
  return { label, responses: notes.length, average: mean(notes), tens: notes.filter((n) => n === 10).length, nines: notes.filter((n) => n === 9).length, lower: notes.filter((n) => n < 9).length };
}

export function satisfactionParts(rows: SurveyAnswerRow[]): SatisfactionPart[] {
  return SATISFACTION_PARTS.map((p) => {
    const notes = rows.map((r) => Number(r.answers[p.key])).filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
    return { ...p, average: mean(notes), responses: notes.length };
  })
    .filter((p) => p.responses)
    .sort((a, b) => b.average - a.average);
}

export const note = (n: number) => n.toFixed(1).replace(".", ",");

/** Une phrase vraie : monte, baisse ou pareil, et ce qui tire vers le bas. */
export function satisfactionHeadline(s: Satisfaction): string {
  const last = s.seasons.at(-1);
  if (!last) return "Pas encore de réponse des parents.";
  const before = s.seasons.at(-2);
  const diff = before ? Math.round((last.average - before.average) * 10) / 10 : 0;
  const move = !before ? `${note(last.average)} sur 10.` : Math.abs(diff) < 0.1 ? `${note(last.average)} sur 10, comme avant.` : `${note(last.average)} sur 10, ${diff > 0 ? "en hausse" : "en baisse"} de ${note(Math.abs(diff))} depuis ${before.label}.`;
  const weak = s.parts.at(-1);
  return `${move}${weak && s.parts.length > 1 ? ` À améliorer d'abord : ${weak.label.toLowerCase()}.` : ""}`;
}

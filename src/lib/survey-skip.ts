/** « Le sondage n'a pas pu être complété » (JP, 29 nov. 2026) : règles pures. Une note estimée est la moyenne des
 *  réponses passées de la fille (à défaut, celle de son groupe). Elle s'affiche avec « ≈ », vit dans ses propres colonnes
 *  et ne compte jamais comme une vraie réponse (moyennes, bulletin, entraîneur du mois, thème compris). */

export const SKIP_REASONS = [
  { key: "temps", label: "Manque de temps à la fin" },
  { key: "borne", label: "Borne ou réseau en panne" },
  { key: "oubli", label: "Oublié" },
  { key: "depart", label: "Filles parties avant le sondage" },
  { key: "autre", label: "Autre raison" }
] as const;

export type SkipReason = (typeof SKIP_REASONS)[number]["key"];

export const SKIP_NOTE_MAX = 200;
export const isSkipReason = (x: unknown): x is SkipReason => SKIP_REASONS.some((r) => r.key === x);
export const skipReasonLabel = (key: string | null | undefined): string => SKIP_REASONS.find((r) => r.key === key)?.label ?? "Autre raison";

export interface PastAnswer {
  registrationId: string;
  rating: number | null;
  fatigue: number | null;
}

export interface SurveyEstimate {
  registrationId: string;
  /** null = elle a déjà répondu à cette question, ou personne du groupe n'a de réponse passée. */
  rating: number | null;
  fatigue: number | null;
  /** D'où vient la note : ses propres réponses, ou la moyenne du groupe si elle n'en a aucune. */
  source: "elle" | "groupe" | "aucune";
}

const mean = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number" && x >= 1 && x <= 10);
  return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null;
};

/** Une estimation par fille présente qui n'a pas tout répondu ; une vraie réponse n'est jamais remplacée. */
export function estimateAnswers(present: PastAnswer[], history: PastAnswer[]): SurveyEstimate[] {
  const ids = new Set(present.map((p) => p.registrationId));
  const group = history.filter((h) => ids.has(h.registrationId));
  const groupRating = mean(group.map((h) => h.rating));
  const groupFatigue = mean(group.map((h) => h.fatigue));
  return present
    .filter((p) => p.rating == null || p.fatigue == null)
    .map((p) => {
      const own = group.filter((h) => h.registrationId === p.registrationId);
      const ownRating = mean(own.map((h) => h.rating));
      const ownFatigue = mean(own.map((h) => h.fatigue));
      const rating = p.rating == null ? ownRating ?? groupRating : null;
      const fatigue = p.fatigue == null ? ownFatigue ?? groupFatigue : null;
      return { registrationId: p.registrationId, rating, fatigue, source: ownRating != null || ownFatigue != null ? "elle" : rating != null || fatigue != null ? "groupe" : "aucune" };
    });
}

export interface SurveySkip {
  reason: SkipReason;
  note: string | null;
  at: string;
  by: string | null;
  /** Accepté par JP ou la gérante : le rapport n'attend plus le sondage. */
  approved: boolean;
}

export function readSkip(a: { survey_skipped_reason?: string | null; survey_skipped_note?: string | null; survey_skipped_at?: string | null; survey_skipped_by?: string | null; survey_skip_approved_at?: string | null } | null | undefined): SurveySkip | null {
  if (!a?.survey_skipped_at) return null;
  return { reason: isSkipReason(a.survey_skipped_reason) ? a.survey_skipped_reason : "autre", note: a.survey_skipped_note ?? null, at: a.survey_skipped_at, by: a.survey_skipped_by ?? null, approved: Boolean(a.survey_skip_approved_at) };
}

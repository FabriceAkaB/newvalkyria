/** Espace du consultant (JP, 30 nov. 2026) : règles pures. Il consulte tout le volet technique et n'écrit que ses
 *  propres analyses, rangées à part des évaluations des éducateurs. */

import { QUICK_CRITERIA } from "@/lib/coach-report";
import { cleanCriteria, scoreOn10 } from "@/lib/match-evaluation";

export interface ConsultantReview {
  id: string;
  coachId: string;
  activityId: string;
  /** null = l'analyse de toute l'activité. */
  registrationId: string | null;
  positionCode: string | null;
  criteria: Record<string, number>;
  strengths: string | null;
  toImprove: string | null;
  comment: string | null;
  updatedAt: string;
}

export interface ReviewInput {
  registrationId: string | null;
  positionCode: string | null;
  criteria: Record<string, number>;
  strengths: string | null;
  toImprove: string | null;
  comment: string | null;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 4000) : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Les critères d'une pratique (ball mastery, prestation, attitude), de 1 à 5. */
export function cleanPracticeCriteria(input: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of QUICK_CRITERIA) {
    const v = Number((input as Record<string, unknown> | null)?.[k]);
    if (Number.isInteger(v) && v >= 1 && v <= 5) out[k] = v;
  }
  return out;
}

/** Ce qui peut être enregistré ; null = rien à enregistrer (fiche vide ou joueuse illisible). */
export function readReview(body: unknown, kind: "match" | "pratique"): ReviewInput | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.registrationId !== undefined && b.registrationId !== null && !(typeof b.registrationId === "string" && UUID.test(b.registrationId))) return null;
  const registrationId = (b.registrationId as string | null | undefined) ?? null;
  const criteria = !registrationId ? {} : kind === "match" ? cleanCriteria(b.criteria) : cleanPracticeCriteria(b.criteria);
  const out: ReviewInput = { registrationId, criteria, positionCode: kind === "match" && registrationId ? text(b.positionCode)?.slice(0, 8) ?? null : null, strengths: text(b.strengths), toImprove: text(b.toImprove), comment: text(b.comment) };
  return out.strengths || out.toImprove || out.comment || Object.keys(criteria).length ? out : null;
}

/** La note sur 10 d'une analyse de joueuse (match : 14 critères ; pratique : moyenne des 3 critères ramenée sur 10). */
export function reviewScore(r: Pick<ConsultantReview, "criteria">): number | null {
  const values = Object.values(r.criteria);
  if (!values.length) return null;
  return QUICK_CRITERIA.some((k) => k in r.criteria) ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 20) / 10 : scoreOn10(r.criteria);
}

export interface CalendarItem {
  key: string;
  date: string;
  start: string;
  label: string;
  kind: "pratique" | "match" | "privee";
  activityId: string | null;
}

/** Une activité du site et la même dans l'horaire ou MonClubSportif (même jour, à 15 minutes près) = une seule ligne. */
export function mergeCalendar(site: CalendarItem[], others: CalendarItem[]): CalendarItem[] {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const out = [...site];
  for (const o of others) {
    const same = out.filter((x) => x.date === o.date && (x.kind === "match") === (o.kind === "match") && Math.abs(min(x.start) - min(o.start)) <= 15);
    if (o.activityId ? out.some((x) => x.activityId === o.activityId) : same.some((x) => x.activityId || x.label === o.label)) continue;
    out.push(o);
  }
  return out.sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`) || a.label.localeCompare(b.label, "fr"));
}

import { clashes, peakCoaches, summerWeek, travels, winterWeek, type Slot } from "@/lib/plan-maitre-annee";
import { persoSlots, PLAN_ID, type PersoPlan } from "@/lib/perso-plan";
import { BASELINE_PROGRAMS, SCOPE_ORDER, type FillKey, type ScopeKey } from "@/lib/plan-maitre-ete-2027";
import type { Side } from "@/lib/plan-maitre-hiver-2027";

/** Le calendrier préliminaire (JP, 27 déc. 2026) : la semaine type qui découle du Lancement de saison. Pur, testé. */

export type WeekKey = "ete" | "A" | "B";
export const CALENDAR_PATH = "/admin/lancement/calendrier-preliminaire";

/** Le ou les programmes du lancement qui créent chaque plage. */
const PROGRAM_OF: [RegExp, string[]][] = [
  [/^Pré-académie Rosemère/, ["rosemere"]],
  [/^Pré-académie Saint-Jérôme/, ["st-jerome"]],
  [/^Camp de jour/, ["camp"]],
  [/^Clinique de finition/, ["vendredi"]],
  [/^Élite · bloc/, ["academie"]],
  [/^Garçons Été/, ["garcons-ete"]],
  [/^Élite · match/, ["terrebonne"]],
  [/^Élite/, ["elite"]],
  [/^Formule 2/, ["pre-f2"]],
  [/^Pré-académie|^Ligue interne/, ["pre-f1", "pre-f2"]],
  [/garçons|^Garçons/, ["garcons"]],
  [/^Semi-privé/, ["semi-prive"]],
  [/^Clinique solo/, ["cliniques"]],
  [/^Privé/, ["prives"]]
];
export const programsOf = (s: Slot): string[] => PROGRAM_OF.find(([re]) => re.test(s.title))?.[1] ?? [];

export function prelimWeek(week: WeekKey, off: string[] = [], plan: PersoPlan | null = null): Slot[] {
  const all = week === "ete" ? summerWeek(true) : winterWeek(week);
  return [...all.filter((s) => { const p = programsOf(s); return !p.length || p.some((id) => !off.includes(id)); }), ...persoSlots(plan, week, off)];
}

/** Les programmes retirés par les réglages du Lancement de saison. */
export function offOf(o: { scope?: ScopeKey; summerOn?: boolean; planOn?: boolean; off?: string[] }): string[] {
  const scope = SCOPE_ORDER.indexOf(o.scope ?? "all");
  const summer = BASELINE_PROGRAMS.filter((p) => SCOPE_ORDER.indexOf(p.group) > scope).map((p) => p.id);
  return [...summer, ...(o.planOn === false ? [PLAN_ID] : []), ...(o.summerOn === false && !o.planOn ? ["garcons-ete"] : []), ...(o.off ?? [])];
}

export function calendarHref(week: WeekKey, off: string[] = [], fill: FillKey = "85"): string {
  const q = new URLSearchParams({ semaine: week });
  if (off.length) q.set("sans", off.join(","));
  if (fill !== "85") q.set("remplissage", fill);
  return `${CALENDAR_PATH}?${q}`;
}

export function readCalendarQuery(q: { semaine?: string; sans?: string; remplissage?: string }) {
  const week: WeekKey = q.semaine === "A" || q.semaine === "B" ? q.semaine : "ete";
  const fill: FillKey = q.remplissage === "70" || q.remplissage === "100" ? q.remplissage : "85";
  const off = (q.sans ?? "").split(",").map((x) => x.trim()).filter((x) => /^[a-z0-9-]{1,30}$/.test(x)).slice(0, 30);
  return { week, fill, off };
}

export interface PlaceUse { place: string; sides: Side[]; hours: number; slots: number; maxCoaches: number; days: number[] }

/** Les terrains utilisés dans la semaine, avec le plus de coachs présents en même temps sur chacun. */
export function placesOf(slots: Slot[]): PlaceUse[] {
  const names = [...new Set(slots.map((s) => s.place))];
  return names.map((place) => {
    const mine = slots.filter((s) => s.place === place);
    return {
      place,
      sides: [...new Set(mine.map((s) => s.side))],
      hours: mine.reduce((n, s) => n + (s.end - s.start) / 60, 0),
      slots: mine.length,
      maxCoaches: peakCoaches(mine).count,
      days: [...new Set(mine.map((s) => s.day))].sort((a, b) => a - b)
    };
  }).sort((a, b) => b.hours - a.hours);
}

export function prelimSummary(slots: Slot[]) {
  const places = placesOf(slots);
  const onSite = places.reduce<PlaceUse | null>((best, p) => (!best || p.maxCoaches > best.maxCoaches ? p : best), null);
  return { clashes: clashes(slots), trips: travels(slots), peak: peakCoaches(slots), places, onSite, nv: slots.filter((s) => s.side === "nv").length, perso: slots.filter((s) => s.side === "perso").length };
}

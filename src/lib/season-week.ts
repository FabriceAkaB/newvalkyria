import type { LaunchInputs } from "@/lib/launch-calculator";
import { durationHours, minutesOf } from "@/lib/launch-schedule";
import { jpOnField, ledByJp } from "@/lib/project-simulator";

/** La semaine type d'une saison, programme par programme (JP, 27 déc. 2026 : « comme ça je sais quels jours et quelles heures je
 *  travaille »). Tout vient des fiches du lancement (jours, heures, lieu), les mêmes que « Mettre dans mes programmes » de l'horaire
 *  préliminaire remplit : rien n'est recopié ailleurs. Pur, testé. */

export type WeekFields = Pick<LaunchInputs, "format" | "days" | "startTime" | "endTime" | "location" | "startDate" | "endDate" | "hoursPerSession" | "weeks" | "jpLed" | "coachLines">;
export interface WeekProgram {
  id: string;
  name: string;
  launched: boolean;
  inputs: WeekFields;
}
export interface WeekBlock {
  id: string;
  name: string;
  launched: boolean;
  camp: boolean;
  /** 1 = lundi … 7 = dimanche. */
  day: number;
  /** null = le jour est choisi, pas l'heure. */
  start: string | null;
  end: string | null;
  /** Du début à la fin ; sans heures, la durée d'une séance. */
  hours: number;
  location: string;
  /** « seul » : il le donne ; « equipe » : il y est avec des coachs payés. */
  jp: "seul" | "equipe" | null;
}
export type ClashKind = "jp" | "terrain" | "equipe";
export interface Clash {
  /** Tous les jours où les deux se croisent. */
  days: number[];
  kind: ClashKind;
  names: [string, string];
}
export interface SeasonWeek {
  blocks: WeekBlock[];
  /** Pas encore de jour. */
  unplaced: { id: string; name: string; jp: boolean; hours: number }[];
  /** Heures de JP dans une semaine ordinaire ; les camps à part, ils ne durent que quelques semaines. */
  jpHours: number;
  jpCampHours: number;
  clashes: Clash[];
  /** Du lundi au vendredi, de 17 h à 22 h : aucun programme, puis aucun programme de JP. */
  freeEvenings: number[];
  jpFreeEvenings: number[];
}
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const overlap = (a: WeekBlock, b: WeekBlock) => {
  const [s1, e1, s2, e2] = [a.start, a.end, b.start, b.end].map(minutesOf);
  return s1 !== null && e1 !== null && s2 !== null && e2 !== null && s1 < e2 && s2 < e1;
};
/** Deux programmes à des dates qui ne se touchent pas ne peuvent pas être en conflit. Une date vide = toute la saison. */
const sameDates = (a: WeekFields, b: WeekFields) => (a.startDate ?? "0") <= (b.endDate ?? "9") && (b.startDate ?? "0") <= (a.endDate ?? "9");
const evening = (b: WeekBlock) => (minutesOf(b.start) === null ? true : minutesOf(b.start)! < 22 * 60 && minutesOf(b.end)! > 17 * 60);
const round = (n: number) => Math.round(n * 100) / 100;

export function seasonWeek(programs: WeekProgram[]): SeasonWeek {
  const by = new Map(programs.map((p) => [p.id, p]));
  const blocks = programs.flatMap((p): WeekBlock[] => {
    const i = p.inputs;
    const span = durationHours(i.startTime, i.endTime);
    return i.days.map((day) => ({ id: p.id, name: p.name, launched: p.launched, camp: i.format === "camp", day, start: span === null ? null : i.startTime, end: span === null ? null : i.endTime, hours: round(span ?? i.hoursPerSession), location: i.location.trim(), jp: ledByJp(i) ? "seul" : jpOnField(i) ? "equipe" : null }));
  }).sort((a, b) => a.day - b.day || (a.start ?? "99").localeCompare(b.start ?? "99") || a.name.localeCompare(b.name, "fr"));
  const clashes: Clash[] = [];
  const seen = new Map<string, Clash>();
  blocks.forEach((a, n) => {
    for (const b of blocks.slice(n + 1)) {
      if (a.day !== b.day || a.id === b.id || !overlap(a, b) || !sameDates(by.get(a.id)!.inputs, by.get(b.id)!.inputs)) continue;
      const sameField = Boolean(a.location) && plain(a.location) === plain(b.location);
      const kind: ClashKind = a.jp && b.jp ? "jp" : sameField ? "terrain" : "equipe";
      const known = seen.get([a.id, b.id].sort().join());
      if (known) known.days.push(a.day);
      else {
        const clash: Clash = { days: [a.day], kind, names: [a.name, b.name] };
        seen.set([a.id, b.id].sort().join(), clash);
        clashes.push(clash);
      }
    }
  });
  const jp = blocks.filter((b) => b.jp);
  const week = [1, 2, 3, 4, 5];
  // Un camp de jour ne prend pas un soir de toute la saison.
  const nights = blocks.filter((b) => !b.camp && evening(b));
  return {
    blocks,
    unplaced: programs.filter((p) => !p.inputs.days.length).map((p) => ({ id: p.id, name: p.name, jp: jpOnField(p.inputs), hours: p.inputs.hoursPerSession })),
    jpHours: round(jp.filter((b) => !b.camp).reduce((n, b) => n + b.hours, 0)),
    jpCampHours: round(jp.filter((b) => b.camp).reduce((n, b) => n + b.hours, 0)),
    clashes,
    freeEvenings: week.filter((d) => !nights.some((b) => b.day === d)),
    jpFreeEvenings: week.filter((d) => !nights.some((b) => b.day === d && b.jp))
  };
}

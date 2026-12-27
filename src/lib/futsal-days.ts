import { usualDates } from "@/lib/salary-18";

/** L'élite l'hiver (JP, 27 déc. 2026) : une pratique par semaine, une de plus aux 2 semaines, et des matchs amicaux de futsal à 5 contre 5
 *  « comme le RSEQ » : des journées à dates fixes, connues avant le début de la saison. La même plage de fin de semaine sert aux deux, une
 *  semaine sur deux. Les dates sont un point de départ, à confirmer avec le gymnase et les autres équipes. Pur, testé. */

export const HOLIDAYS = [
  { from: "12-20", to: "01-03", label: "congé des Fêtes" },
  { from: "03-01", to: "03-07", label: "relâche" }
] as const;
export interface WeekendDay {
  date: string;
  kind: "pratique" | "match";
}
/** Les pratiques commencent à la mi-octobre, comme cette saison (24 semaines) ; la fin suit les dates habituelles de l'hiver. `day` : 5 = samedi, 6 = dimanche. */
export function weekendDays(season: string, day: 5 | 6): WeekendDay[] {
  const { startsOn, endsOn } = usualDates(season);
  const d = new Date(`${startsOn.slice(0, 4)}-10-15T12:00:00Z`);
  while ((d.getUTCDay() + 6) % 7 !== day) d.setUTCDate(d.getUTCDate() + 1);
  const out: WeekendDay[] = [];
  for (; d.toISOString().slice(0, 10) <= endsOn; d.setUTCDate(d.getUTCDate() + 7)) {
    const date = d.toISOString().slice(0, 10);
    const md = date.slice(5);
    if (HOLIDAYS.some((h) => (h.from <= h.to ? md >= h.from && md <= h.to : md >= h.from || md <= h.to))) continue;
    // La première journée est une pratique : elles se connaissent avant de jouer ensemble.
    out.push({ date, kind: out.length % 2 ? "match" : "pratique" });
  }
  return out;
}
/** Plafond gymnase l'hiver (JP, 27 déc. 2026) : 12 joueuses max par gymnase pour un entraînement productif. */
export const GROUP_GOAL = 12;
/** 5 contre 5 en gymnase (5 sur le terrain + 1 remplaçante) : 2 équipes de 6 par groupe complet de 12. */
export const FUTSAL_TEAM = 6;
export const futsalTeams = (girls: number) => Math.max(1, Math.round(girls / FUTSAL_TEAM));

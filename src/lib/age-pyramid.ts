import { birthYearBreakdown, type BirthYearInput } from "@/lib/birth-years";

/** Effectifs et pyramide d'âges (JP, 27 déc. 2026). Loi 25 : seulement des totaux par année de naissance, jamais un nom ni un identifiant. Pur, testé. */

export interface AgeCounts { season: string; total: number; unknown: number; years: Record<number, number> }

/** Ne garde que des nombres : les identifiants du calcul ne sortent jamais d'ici. */
export function ageCounts(season: string, rows: BirthYearInput[], seasonYear: number): AgeCounts {
  const b = birthYearBreakdown(rows, seasonYear);
  return { season, total: rows.length, unknown: b.missing.length + b.invalid.length, years: Object.fromEntries(b.years.map((y) => [y.year, y.ids.length])) };
}

export const RECRUIT_MIN = 40;
export const RECRUIT_MAX = 50;

/** Répartition visée des places du cœur de l'académie : 136 l'été (Rosemère, Saint-Jérôme, Élite), 112 l'hiver (Élite et Pré-académie). */
export const COHORTS: { year: number | null; label: string; role: string; target: string; summer: number; winter: number }[] = [
  { year: 2019, label: "2019", role: "Priorité de recrutement", target: "20 à 25", summer: 22, winter: 20 },
  { year: 2018, label: "2018", role: "Priorité de recrutement", target: "20 à 25", summer: 23, winter: 20 },
  { year: 2017, label: "2017", role: "Relève Élite 2028-2029", target: "20 à 24", summer: 22, winter: 20 },
  { year: 2016, label: "2016", role: "Élite · voyage de mars 2028", target: "20 Élite", summer: 32, winter: 26 },
  { year: 2015, label: "2015", role: "Élite · voyage de mars 2028, départ en sept. 2028", target: "20 Élite", summer: 32, winter: 26 },
  { year: null, label: "Autres années", role: "2014 et avant, ou 2020", target: "—", summer: 5, winter: 0 }
];

export function pyramid(now: AgeCounts | null, fill = 0.85) {
  const known = new Set(COHORTS.flatMap((c) => (c.year ? [c.year] : [])));
  const rows = COHORTS.map((c) => ({
    ...c,
    now: now ? (c.year ? (now.years[c.year] ?? 0) : Object.entries(now.years).reduce((n, [y, v]) => n + (known.has(Number(y)) ? 0 : v), 0)) : null,
    summerAt: Math.round(c.summer * fill),
    winterAt: Math.round(c.winter * fill)
  }));
  const recruits = now ? (now.years[2018] ?? 0) + (now.years[2019] ?? 0) : null;
  return {
    rows,
    summer: rows.reduce((n, r) => n + r.summer, 0),
    winter: rows.reduce((n, r) => n + r.winter, 0),
    recruits,
    toFind: recruits === null ? null : Math.max(0, RECRUIT_MIN - recruits),
    toFindMax: recruits === null ? null : Math.max(0, RECRUIT_MAX - recruits)
  };
}

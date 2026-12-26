/** « Hiver 2027-2028 » commence à l'automne : c'est ainsi que JP l'appelle. */
export const seasonTitle = (s: string) => s.replace(/^Hiver/, "Automne-hiver");
/** Les deux sous-sections d'une année. */
export const PARTS = ["ete", "automne"] as const;
export type YearPart = (typeof PARTS)[number];
export const partTitle = (part: YearPart, year: number) => (part === "ete" ? `Été ${year}` : `Automne ${year}`);
export const partSeason = (part: YearPart, year: number) => (part === "ete" ? `Été ${year}` : `Hiver ${year}-${year + 1}`);
/** « Hiver 2027-2028 » → année 2027, automne. */
export function partOf(season: string): { year: number; part: YearPart } | null {
  const m = season.match(/^(Été|Hiver) (20\d\d)/);
  return m ? { year: Number(m[2]), part: m[1] === "Été" ? "ete" : "automne" } : null;
}

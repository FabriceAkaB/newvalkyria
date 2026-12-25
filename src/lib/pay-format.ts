/** Dates et montants de Ma paie, les mêmes à l'écran et dans le rapport. */

export const monthName = (m: string, year = true) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
/** Au cent près quand il y a des cents : « 8 176,47 $ », « 8 000 $ ». */
export const cash = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const percent = (x: number, digits = 0) => `${(x * 100).toLocaleString("fr-CA", { maximumFractionDigits: digits })} %`;
export const readCents = (s: string): number | null => {
  const t = s.replace(/[\s\u00a0\u202f$]/g, "").replace(",", ".");
  return t === "" || !Number.isFinite(Number(t)) || Number(t) < 0 ? null : Math.round(Number(t) * 100);
};
export const show = (c: number | null | undefined) => (c === null || c === undefined ? "" : String(c / 100).replace(".", ","));

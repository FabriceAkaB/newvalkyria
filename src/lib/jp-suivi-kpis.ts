import type { Milestone, MoneyPoint, Offer } from "@/lib/jp-suivi";

/** Les chiffres du plan d’année : ventes de JP Coach contre ses cibles, rythme, argent projeté. New Valkyria et JP Coach restent toujours
 *  séparés ; rien n'est projeté sans vraie vente. Seulement des totaux, jamais un nom. Pur, testé. */

export interface WeekNumbers {
  on: string;
  /** Total vendu depuis l'ouverture, par offre ; absent = pas noté. */
  sold: Record<string, number>;
  /** Totaux depuis le début. */
  diagnostics: number | null;
  families: number | null;
  adCents: number | null;
}
const whole = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100_000_000 ? (v as number) : null);
export function cleanNumbers(raw: any, offers: Offer[]): WeekNumbers {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(raw?.on ?? "")) throw new Error("Date invalide");
  const sold = Object.fromEntries(offers.flatMap((o) => (whole(raw.sold?.[o.key]) === null ? [] : [[o.key, raw.sold[o.key]]])));
  return { on: raw.on, sold, diagnostics: whole(raw.diagnostics), families: whole(raw.families), adCents: whole(raw.adCents) };
}
/** Le dernier chiffre noté de chaque case : une case laissée vide cette semaine garde celle d'avant. */
export function latest(log: WeekNumbers[]): WeekNumbers | null {
  if (!log.length) return null;
  return [...log].sort((a, b) => a.on.localeCompare(b.on)).reduce((a, b) => ({ on: b.on, sold: { ...a.sold, ...b.sold }, diagnostics: b.diagnostics ?? a.diagnostics, families: b.families ?? a.families, adCents: b.adCents ?? a.adCents }));
}
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
/** Où on devrait être ce jour-là : ligne droite entre deux jalons, zéro à l'ouverture. */
export function targetOn(milestones: Milestone[], offer: string, opensOn: string, day: string): number {
  const points = [{ on: opensOn, n: 0 }, ...milestones.map((m) => ({ on: m.on, n: m.values[offer] ?? 0 }))].sort((a, b) => a.on.localeCompare(b.on));
  if (day <= points[0].on) return 0;
  const i = points.findIndex((p) => p.on >= day);
  if (i < 0) return points[points.length - 1].n;
  const [a, b] = [points[i - 1], points[i]];
  return a.n + ((b.n - a.n) * (at(day) - at(a.on))) / (at(b.on) - at(a.on));
}
/** Rythme en argent : ce qui est vendu sur ce qui devrait l'être. null = trop tôt, ou rien de noté. */
export function pace(offers: Offer[], milestones: Milestone[], opensOn: string, n: WeekNumbers | null): number | null {
  if (!n) return null;
  const noted = offers.filter((o) => n.sold[o.key] !== undefined);
  const goal = noted.reduce((s, o) => s + targetOn(milestones, o.key, opensOn, n.on) * o.priceCents, 0);
  return goal > 0 ? noted.reduce((s, o) => s + n.sold[o.key] * o.priceCents, 0) / goal : null;
}
/** Argent à un remplissage donné, entre les points du plan ; sous le premier point, la même pente, jamais sous zéro. */
export function moneyAt(points: MoneyPoint[], key: "nv" | "perso" | "winter", fill: number): number {
  const p = [...points].sort((a, b) => a.fill - b.fill);
  const x = Math.max(0, Math.min(1, fill));
  const i = Math.min(Math.max(1, p.findIndex((q) => q.fill >= x) < 0 ? p.length - 1 : p.findIndex((q) => q.fill >= x)), p.length - 1);
  const [a, b] = [p[i - 1], p[i]];
  return Math.max(0, Math.round(a[key] + ((b[key] - a[key]) * (x - a.fill)) / (b.fill - a.fill)));
}
export const leadCost = (n: WeekNumbers | null) => (n?.adCents && n.diagnostics ? Math.round(n.adCents / n.diagnostics) : null);

/** Décisions et résultats (JP, 24 déc. 2026, d'après le reel de Pierre Richet) : un journal de ce qu'on décide, les
 *  chiffres de chaque jour, et le lien entre les deux. On garde ce qui a donné, on coupe le reste. Fichier PUR, testé.
 *  Un avant / après n'est pas une preuve : deux décisions en même temps sur le même chiffre sont signalées. */

export interface Metric {
  id: string;
  label: string;
  area: "Marketing" | "Ventes" | "Contenu";
  /** flux = on additionne les jours ; niveau = un compteur qu'on relit (abonnés). */
  kind: "flux" | "niveau" | "moyenne";
  unit?: "s";
  /** En dessous de ce total (avant + après), on ne conclut rien. */
  min: number;
  /** Un chiffre qu'on veut voir baisser (absences). */
  lower?: true;
}
export const METRICS: Metric[] = [
  { id: "visites", label: "Visites du site", area: "Marketing", kind: "flux", min: 60 },
  { id: "visites_google", label: "Visites venues de Google", area: "Marketing", kind: "flux", min: 30 },
  { id: "visites_reseaux", label: "Visites venues des réseaux", area: "Marketing", kind: "flux", min: 30 },
  { id: "temps_moyen", label: "Temps passé par visite", area: "Marketing", kind: "moyenne", unit: "s", min: 10 },
  { id: "google_page1", label: "Recherches en 1re page de Google", area: "Marketing", kind: "niveau", min: 0 },
  { id: "essais", label: "Essais demandés", area: "Ventes", kind: "flux", min: 6 },
  { id: "essais_dates", label: "Essais avec une date", area: "Ventes", kind: "flux", min: 6 },
  { id: "essais_venues", label: "Essais : venues", area: "Ventes", kind: "flux", min: 6 },
  { id: "essais_absentes", label: "Essais : absentes", area: "Ventes", kind: "flux", min: 6, lower: true },
  { id: "essais_reportes", label: "Essais reportés", area: "Ventes", kind: "flux", min: 6, lower: true },
  { id: "inscriptions", label: "Inscriptions payées", area: "Ventes", kind: "flux", min: 6 },
  { id: "publications", label: "Publications", area: "Contenu", kind: "flux", min: 6 },
  { id: "abonnes_instagram", label: "Abonnés Instagram", area: "Contenu", kind: "niveau", min: 0 },
  { id: "abonnes_facebook", label: "Abonnés Facebook", area: "Contenu", kind: "niveau", min: 0 }
];
export const metricOf = (id: string | null) => METRICS.find((m) => m.id === id) ?? null;

export type Verdict = "garder" | "couper" | "neutre" | "trop-tot" | "pas-assez";
export const VERDICT: Record<Verdict, { label: string; tone: string }> = {
  garder: { label: "À garder", tone: "good" },
  couper: { label: "À couper", tone: "bad" },
  neutre: { label: "Ça ne change rien", tone: "info" },
  "trop-tot": { label: "Trop tôt", tone: "warn" },
  "pas-assez": { label: "Pas assez de chiffres", tone: "warn" }
};
export interface Decision {
  id: string;
  madeOn: string;
  title: string;
  why: string | null;
  metric: string | null;
  days: number;
  final: "garder" | "couper" | "neutre" | null;
  finalNote: string | null;
  by: string;
}
export interface Reading {
  day: string;
  metric: string;
  value: number;
}
export interface Judged extends Decision {
  verdict: Verdict;
  before: number | null;
  after: number | null;
  changePct: number | null;
  /** Le jour où on pourra juger. */
  judgeOn: string;
  /** D'autres décisions sur le même chiffre, dans la même période : on ne sait pas laquelle a compté. */
  mixedWith: string[];
}
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Il faut un vrai écart : 15 % pour un total ou un temps. */
export const THRESHOLD = 0.15;

export function judge(d: Decision, readings: Reading[], all: Decision[], today: string): Judged {
  const m = metricOf(d.metric);
  const judgeOn = plus(d.madeOn, d.days);
  const from = plus(d.madeOn, -d.days);
  const mine = readings.filter((r) => r.metric === d.metric).sort((a, b) => a.day.localeCompare(b.day));
  const pre = mine.filter((r) => r.day >= from && r.day < d.madeOn);
  const post = mine.filter((r) => r.day >= d.madeOn && r.day < judgeOn);
  const sum = (x: Reading[]) => x.reduce((s, r) => s + r.value, 0);
  const mean = (x: Reading[]) => Math.round((sum(x) / x.length) * 10) / 10;
  const measure = (x: Reading[], side: "avant" | "apres"): number | null => (!x.length || !m ? null : m.kind === "flux" ? sum(x) : m.kind === "moyenne" ? mean(x) : side === "avant" ? x.at(-1)!.value : x.at(-1)!.value);
  const before = measure(pre, "avant");
  const after = measure(post, "apres");
  const mixedWith = all.filter((o) => o.id !== d.id && o.metric && o.metric === d.metric && Math.abs(Date.parse(o.madeOn) - Date.parse(d.madeOn)) < d.days * 86_400_000).map((o) => o.title);
  const base = { ...d, before, after, judgeOn, mixedWith, changePct: before && after !== null ? Math.round(((after - before) / before) * 100) : null };
  if (d.final) return { ...base, verdict: d.final };
  if (today < judgeOn) return { ...base, verdict: "trop-tot" };
  if (before === null || after === null || !m || (m.kind === "flux" && before + after < m.min) || (m.kind === "moyenne" && (pre.length < 5 || post.length < 5))) return { ...base, verdict: "pas-assez" };
  const move = before === 0 ? (after > 0 ? 1 : 0) : (after - before) / before;
  const rate = m.lower ? -move : move;
  return { ...base, verdict: rate >= THRESHOLD ? "garder" : rate <= -THRESHOLD ? "couper" : "neutre" };
}
/** Ce que les agents gardent en tête : ce qui a donné, ce qui n'a rien donné. */
export function lessons(list: Judged[]): { garder: string[]; couper: string[]; enCours: string[] } {
  const line = (j: Judged) => `${j.title}${j.changePct !== null ? ` (${metricOf(j.metric)?.label} : ${j.changePct > 0 ? "+" : ""}${j.changePct} %)` : ""}`;
  return { garder: list.filter((j) => j.verdict === "garder").map(line), couper: list.filter((j) => j.verdict === "couper").map(line), enCours: list.filter((j) => j.verdict === "trop-tot").map((j) => `${j.title} (verdict le ${j.judgeOn})`) };
}

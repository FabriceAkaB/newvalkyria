import type { Slot } from "@/lib/plan-maitre-annee";

/** Le côté perso du plan 300K de JP (JP Coach, garçons), compté dans la simulation de saison et dans le calendrier préliminaire
 *  (JP, 1er janv. 2027 : « que le total comprenne le plan 300K »). Les prix, places et montants vivent en base seulement
 *  (`suivi_plan.perso`) : le dépôt est public. Le résultat n'existe qu'aux remplissages écrits dans le plan. Pur, testé. */

/** Repère « retiré » du calendrier quand le plan n'est pas compté. */
export const PLAN_ID = "jp-coach";

export interface PersoOffer {
  key: string;
  season: "ete" | "hiver";
  name: string;
  format: string;
  unit: string;
  cap: number;
  priceCents: number;
  /** Ce qui reste après les coûts directs à 85 %, seul remplissage détaillé offre par offre dans le plan. */
  left85Cents: number | null;
}
export interface PersoPoint { fill: number; leftCents: number; acquisitionCents: number; coordinationCents: number; bufferCents: number }
export interface PersoSlot { weeks: ("ete" | "A" | "B")[]; day: number; start: number; end: number; title: string; place: string; coaches: number; jp: boolean }
export interface DatedBlock { side: "nv" | "perso"; when: string; title: string; note: string }
export interface PersoPlan {
  offers: PersoOffer[];
  points: PersoPoint[];
  slots: PersoSlot[];
  dated: DatedBlock[];
  goal: number;
  /** Ce que le plan écrit au total, pour le comparer aux chiffres d'aujourd'hui. */
  written: { fill: number; nv: number; perso: number; winter: number }[];
}

export interface PersoOfferRow extends PersoOffer { sold: number; sales: number; left: number | null }
export interface PersoYear { rows: PersoOfferRow[]; sales: number; direct: number; left: number; acquisition: number; coordination: number; buffer: number; net: number }

const near = (a: number, b: number) => Math.abs(a - b) < 0.001;
/** L'année de JP Coach à un remplissage du plan ; null si le plan ne l'a pas écrit : jamais un chiffre inventé entre deux. */
export function persoAt(plan: PersoPlan, fill: number): PersoYear | null {
  const p = plan.points.find((x) => near(x.fill, fill));
  if (!p) return null;
  const rows = plan.offers.map((o) => {
    const sold = Math.round(o.cap * fill);
    return { ...o, sold, sales: (sold * o.priceCents) / 100, left: near(fill, 0.85) && o.left85Cents !== null ? o.left85Cents / 100 : null };
  });
  const sales = rows.reduce((n, r) => n + r.sales, 0);
  const left = p.leftCents / 100;
  const [acquisition, coordination, buffer] = [p.acquisitionCents, p.coordinationCents, p.bufferCents].map((c) => c / 100);
  return { rows, sales, left, direct: sales - left, acquisition, coordination, buffer, net: left - acquisition - coordination - buffer };
}

/** Les plages du plan pour une semaine type. Toutes en pointillé : aucun lieu n'est encore confirmé. */
export function persoSlots(plan: PersoPlan | null | undefined, week: "ete" | "A" | "B", off: string[] = []): Slot[] {
  if (!plan || off.includes(PLAN_ID)) return [];
  return plan.slots.flatMap((s, i) => (s.weeks.includes(week) ? [{ id: `p${i}`, day: s.day, start: s.start, end: s.end, side: "perso" as const, title: s.title, place: s.place, coaches: s.coaches, jp: s.jp, tentative: true }] : []));
}

/** Le remplissage où l'objectif est atteint, entre deux points calculés ; null si même le plus haut ne suffit pas. */
export function fillForGoal(points: { fill: number; gross: number }[], goal: number): number | null {
  const i = points.findIndex((p) => p.gross >= goal);
  if (i < 0) return null;
  if (i === 0) return points[0].fill;
  const [a, b] = [points[i - 1], points[i]];
  return a.fill + ((goal - a.gross) / (b.gross - a.gross)) * (b.fill - a.fill);
}

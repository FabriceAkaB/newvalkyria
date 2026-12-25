/** Bonus des coachs à partir d'une saison à venir (JP, 22 déc. 2026 : « qu'on sache par palier qui a quoi et combien, et
 *  ce qu'ils peuvent faire d'autre ») : des paliers avec un montant et un privilège, des conditions, et d'autres façons
 *  de gagner. C'est une PROPOSITION tant que JP ne l'a pas approuvée : un coach ne voit jamais une promesse de paie que
 *  JP n'a pas faite. Règles pures, testées ; les montants vivent en base. */

import { bonusProgress, type BonusTier, type CoachBonus } from "@/lib/coach-bonus";

export interface PlanTier extends BonusTier {
  /** Ce que le palier donne en plus de l'argent. */
  perk: string;
}
export interface BonusExtra {
  id: string;
  label: string;
  how: string;
  cents: number;
  /** Nombre de fois payé au maximum dans la saison. */
  max: number;
}
/** « Ils ont droit à trois rapports remis en retard. » */
export const DEFAULT_MAX_LATE = 3;

export interface BonusPlan {
  season: string;
  tiers: PlanTier[];
  conditions: string[];
  /** Assiduité (JP, 24 déc. 2026) : plus de rapports en retard que ça dans la saison = aucun bonus ; null = pas de règle. */
  reports: { maxLate: number } | null;
  extras: BonusExtra[];
  /** Coach → façon de gagner → combien de fois, noté par JP. */
  counts: Record<string, Record<string, number>>;
  approvedAt: string | null;
}

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const int = (x: unknown) => {
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000_000) : 0;
};
/** Un plan déjà approuvé ne change jamais tout seul : la règle s'ajoute d'office seulement à une proposition. */
const reportsRule = (x: unknown, approved: boolean): BonusPlan["reports"] => {
  if (x === undefined) return approved ? null : { maxLate: DEFAULT_MAX_LATE };
  const n = Math.round(Number((x as { maxLate?: unknown } | null)?.maxLate));
  return x && Number.isFinite(n) && n >= 0 ? { maxLate: Math.min(n, 50) } : null;
};
const arr = (x: unknown) => (Array.isArray(x) ? x.slice(0, 12) : []) as Record<string, unknown>[];

export function normalizePlan(raw: unknown): BonusPlan | null {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r || !text(r.season, 40)) return null;
  const extras = arr(r.extras).map((e, i) => ({ id: text(e.id, 40) || `e${i}`, label: text(e.label, 100), how: text(e.how, 300), cents: int(e.cents), max: Math.max(1, int(e.max)) }));
  const counts: BonusPlan["counts"] = {};
  for (const [coach, c] of Object.entries((r.counts ?? {}) as Record<string, Record<string, unknown>>)) {
    for (const e of extras) if (int(c?.[e.id])) (counts[coach] ??= {})[e.id] = Math.min(int(c[e.id]), e.max);
  }
  return {
    season: text(r.season, 40),
    tiers: arr(r.tiers).map((t) => ({ helps: int(t.helps), cents: t.cents === null || t.cents === undefined ? null : int(t.cents), perk: text(t.perk, 200) })).filter((t) => t.helps > 0).sort((a, b) => a.helps - b.helps),
    conditions: (Array.isArray(r.conditions) ? r.conditions : []).map((c) => text(c, 300)).filter(Boolean).slice(0, 8),
    reports: reportsRule(r.reports, Boolean(text(r.approvedAt, 30))),
    extras,
    counts,
    approvedAt: text(r.approvedAt, 30) || null
  };
}

/** Le plan approuvé s'applique quand sa saison devient la saison active (« Saison Été 2027 » = « Été 2027 »). */
export const planApplies = (p: BonusPlan | null, seasonLabel: string) => Boolean(p?.approvedAt && seasonLabel.toLowerCase().includes(p.season.toLowerCase()));

export interface PlanLine {
  coachId: string;
  name: string;
  helps: number;
  tier: PlanTier | null;
  toNext: number;
  next: PlanTier | null;
  tierCents: number;
  extras: { id: string; label: string; times: number; cents: number }[];
  extrasCents: number;
  /** Rapports en retard dans la saison ; null = pas lu. */
  late: number | null;
  /** Trop de rapports en retard : le bonus est perdu, peu importe le palier. */
  lost: boolean;
  totalCents: number;
}

/** Les deux critères sont obligatoires : un palier d'aide atteint ET pas plus de retards que permis.
 *  Qui aurait quoi. `simulate` : au rythme actuel étiré jusqu'à la fin de la saison, sans les autres façons de gagner. */
export function planLines(p: BonusPlan, coaches: Pick<CoachBonus, "coachId" | "name" | "count" | "projected">[], simulate: boolean, lateOf: Map<string, number> | null = null): PlanLine[] {
  return coaches.map((c) => {
    const helps = simulate ? (c.projected ?? c.count) : c.count;
    const g = bonusProgress(helps, p.tiers);
    const tier = (g.reached as PlanTier | null) ?? null;
    const extras = simulate ? [] : p.extras.map((e) => ({ id: e.id, label: e.label, times: p.counts[c.coachId]?.[e.id] ?? 0, cents: (p.counts[c.coachId]?.[e.id] ?? 0) * e.cents })).filter((e) => e.times > 0);
    const extrasCents = extras.reduce((s, e) => s + e.cents, 0);
    const tierCents = tier?.cents ?? 0;
    const late = lateOf ? (lateOf.get(c.coachId) ?? 0) : null;
    const lost = Boolean(p.reports && late !== null && late > p.reports.maxLate);
    return { coachId: c.coachId, name: c.name, helps, tier, toNext: g.toNext, next: (g.next as PlanTier | null) ?? null, tierCents, extras, extrasCents, late, lost, totalCents: lost ? 0 : tierCents + extrasCents };
  });
}

/** Les deux critères, dans les mots qui s'adressent au coach. */
export const bothRules = (p: Pick<BonusPlan, "reports" | "tiers">, days: number, closedDays: number): string[] =>
  p.reports
    ? [
        `Atteindre au moins le palier de ${p.tiers[0]?.helps ?? 0} fois aidé.`,
        `Remettre tes rapports dans les ${days} jours après la pratique. Tu as droit à ${p.reports.maxLate} rapport${p.reports.maxLate > 1 ? "s" : ""} en retard dans la saison ; un de plus et il n'y a pas de bonus.`,
        `Après ${closedDays} jours, un rapport est fermé pour le bonus : il compte comme un retard, même si tu le finis.`
      ]
    : [];

/** Le plus que ça peut coûter : chaque coach au plus haut palier, avec toutes les autres façons de gagner. */
export const planMaxCents = (p: BonusPlan, coaches: number) => coaches * ((p.tiers[p.tiers.length - 1]?.cents ?? 0) + p.extras.reduce((s, e) => s + e.cents * e.max, 0));

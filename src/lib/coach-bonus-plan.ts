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
export interface BonusPlan {
  season: string;
  tiers: PlanTier[];
  conditions: string[];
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
  totalCents: number;
}

/** Qui aurait quoi. `simulate` : au rythme actuel étiré jusqu'à la fin de la saison, sans les autres façons de gagner. */
export function planLines(p: BonusPlan, coaches: Pick<CoachBonus, "coachId" | "name" | "count" | "projected">[], simulate: boolean): PlanLine[] {
  return coaches.map((c) => {
    const helps = simulate ? (c.projected ?? c.count) : c.count;
    const g = bonusProgress(helps, p.tiers);
    const tier = (g.reached as PlanTier | null) ?? null;
    const extras = simulate ? [] : p.extras.map((e) => ({ id: e.id, label: e.label, times: p.counts[c.coachId]?.[e.id] ?? 0, cents: (p.counts[c.coachId]?.[e.id] ?? 0) * e.cents })).filter((e) => e.times > 0);
    const extrasCents = extras.reduce((s, e) => s + e.cents, 0);
    const tierCents = tier?.cents ?? 0;
    return { coachId: c.coachId, name: c.name, helps, tier, toNext: g.toNext, next: (g.next as PlanTier | null) ?? null, tierCents, extras, extrasCents, totalCents: tierCents + extrasCents };
  });
}

/** Le plus que ça peut coûter : chaque coach au plus haut palier, avec toutes les autres façons de gagner. */
export const planMaxCents = (p: BonusPlan, coaches: number) => coaches * ((p.tiers[p.tiers.length - 1]?.cents ?? 0) + p.extras.reduce((s, e) => s + e.cents * e.max, 0));

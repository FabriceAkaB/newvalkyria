import { normalizeActual, type LoyaltyActual } from "@/lib/season-bets";

/** « Rabais ou box de Noël » (JP, 22 déc. 2026) : la box ne s'achète jamais, elle se gagne en amenant une amie ou en
 *  prenant l'été et l'hiver ensemble, et elle est remise en décembre seulement. La famille choisit : le rabais, ou la box.
 *  Règles pures, testées (loyalty-box.test.ts). Une seule box par fille et par année. */

export interface LoyaltyBox {
  /** Compté dans le résultat de la saison. */
  on: boolean;
  /** Familles qui amènent une amie inscrite. */
  friends: number;
  /** Filles inscrites à l'été et à l'hiver ensemble. */
  annual: number;
  /** Part des familles qui prennent la box plutôt que le rabais (0 à 1). */
  boxShare: number;
  /** Coût d'une box, remise au gymnase ; null = pas chiffré. */
  boxCents: number | null;
  summerCents: number;
  winterCents: number;
  /** Rabais de l'amie, et de la famille qui l'amène (0,25 = 25 %). */
  friendPct: number;
  /** Rabais de l'inscription été + hiver. */
  annualRebateCents: number;
  /** Versements de l'inscription été + hiver. */
  payments: number;
  /** Ce qui s'est vraiment passé, pour juger à la fin (season-bets.ts). */
  actual?: LoyaltyActual;
}

export const DEFAULT_LOYALTY: LoyaltyBox = { on: false, friends: 0, annual: 0, boxShare: 1, boxCents: null, summerCents: 0, winterCents: 0, friendPct: 0.25, annualRebateCents: 0, payments: 7 };

const n = (v: unknown, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(max, v) : d);
export function normalizeLoyalty(raw: unknown): LoyaltyBox {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const D = DEFAULT_LOYALTY;
  return {
    on: r.on === true,
    friends: Math.round(n(r.friends, 5000, D.friends)),
    annual: Math.round(n(r.annual, 5000, D.annual)),
    boxShare: n(r.boxShare, 1, D.boxShare),
    boxCents: typeof r.boxCents === "number" && r.boxCents >= 0 ? Math.round(n(r.boxCents, 1_000_000, 0)) : null,
    summerCents: Math.round(n(r.summerCents, 10_000_000, D.summerCents)),
    winterCents: Math.round(n(r.winterCents, 10_000_000, D.winterCents)),
    friendPct: n(r.friendPct, 1, D.friendPct),
    annualRebateCents: Math.round(n(r.annualRebateCents, 10_000_000, D.annualRebateCents)),
    payments: Math.max(2, Math.round(n(r.payments, 12, D.payments))),
    actual: normalizeActual(r.actual)
  };
}

export interface LoyaltyCost {
  boxes: number;
  /** Rabais des amies : le même, quoi que choisisse la famille qui les amène. */
  welcomeCents: number;
  /** Rabais des familles qui n'ont pas pris la box. */
  rebateCents: number;
  boxesCents: number;
  /** Ce que coûtent les récompenses, sans le rabais des amies. */
  rewardCents: number;
}
export function loyaltyCost(b: LoyaltyBox, share = b.boxShare): LoyaltyCost {
  const perFriend = Math.round(b.summerCents * b.friendPct);
  const friendBoxes = Math.round(b.friends * share);
  const annualBoxes = Math.round(b.annual * share);
  const rebateCents = (b.friends - friendBoxes) * perFriend + (b.annual - annualBoxes) * b.annualRebateCents;
  const boxesCents = (friendBoxes + annualBoxes) * (b.boxCents ?? 0);
  return { boxes: friendBoxes + annualBoxes, welcomeCents: b.friends * perFriend, rebateCents, boxesCents, rewardCents: rebateCents + boxesCents };
}

/** Une famille qui amène une amie et prend la box au lieu du rabais : ce qu'on garde de plus (négatif = la box coûte plus). */
export const keptPerFriend = (b: LoyaltyBox): number | null => (b.boxCents === null ? null : Math.round(b.summerCents * b.friendPct) - b.boxCents);

/** Versement de l'inscription été + hiver ; le premier prend les cents qui restent. */
export function installment(b: LoyaltyBox): { firstCents: number; eachCents: number } {
  const total = b.summerCents + b.winterCents;
  const each = Math.floor(total / b.payments);
  return { firstCents: total - each * (b.payments - 1), eachCents: each };
}

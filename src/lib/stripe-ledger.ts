/** Le vrai mouvement d'argent dans Stripe, mois par mois (JP, 25 déc. 2026) : ce que les familles ont payé, les frais
 *  gardés par Stripe, ce qui a été remboursé et ce qui est vraiment arrivé en banque. Lu chaque nuit, jamais saisi.
 *  Les frais et les remboursements deviennent des dépenses du mois ; tout est refait à chaque lecture. Pur, testé. */

export interface StripeMove {
  /** Mois de Montréal, « 2026-10 ». */
  month: string;
  /** `reporting_category` de Stripe : charge, refund, payout, payout_reversal, fee… */
  category: string;
  amountCents: number;
  feeCents: number;
}
export interface LedgerMonth {
  month: string;
  chargedCents: number;
  feeCents: number;
  refundedCents: number;
  /** Déposé en banque, moins les dépôts refusés ou repris. */
  depositedCents: number;
  /** Remboursé dans Stripe, mais la vente est encore comptée au complet dans le site. */
  countedRefundCents: number;
}
export interface StripeLedger {
  readAt: string;
  /** Gardé en réserve par Stripe : à nous, mais pas encore versé. */
  heldCents: number;
  months: LedgerMonth[];
}

export function ledgerOf(moves: StripeMove[], countedRefunds: { month: string; cents: number }[], readAt: string, heldCents = 0): StripeLedger {
  const map = new Map<string, LedgerMonth>();
  const at = (month: string) => {
    const m = map.get(month) ?? { month, chargedCents: 0, feeCents: 0, refundedCents: 0, depositedCents: 0, countedRefundCents: 0 };
    map.set(month, m);
    return m;
  };
  for (const x of moves) {
    const m = at(x.month);
    m.feeCents += x.feeCents;
    if (x.category === "charge") m.chargedCents += x.amountCents;
    else if (x.category === "refund" || x.category === "refund_failure") m.refundedCents -= x.amountCents;
    else if (x.category === "payout" || x.category === "payout_reversal") m.depositedCents -= x.amountCents;
    // Un frais facturé seul est une sortie : son montant est négatif.
    else if (x.category === "fee") m.feeCents -= x.amountCents;
  }
  for (const r of countedRefunds) at(r.month).countedRefundCents += r.cents;
  return { readAt, heldCents: Math.max(0, heldCents), months: [...map.values()].sort((a, b) => a.month.localeCompare(b.month)) };
}

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" });
export const AUTO_MARK = "(lu dans Stripe)";
export interface AutoExpense {
  label: string;
  category: string;
  amountCents: number;
  date: string;
}
/** Les dépenses que Stripe prouve, une ligne par mois et par sorte ; le libellé sert de clé. */
export function stripeExpenses(l: StripeLedger, today: string): AutoExpense[] {
  const last = (m: string) => {
    const end = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10);
    return end < today ? end : today;
  };
  return l.months.flatMap((m) => [
    ...(m.feeCents > 0 ? [{ label: `Frais de Stripe, ${monthName(m.month)} ${AUTO_MARK}`, category: "Frais Stripe / Bancaires", amountCents: m.feeCents, date: last(m.month) }] : []),
    ...(m.countedRefundCents > 0 ? [{ label: `Remboursements aux familles, ${monthName(m.month)} ${AUTO_MARK}`, category: "Autre", amountCents: m.countedRefundCents, date: last(m.month) }] : [])
  ]);
}

/** Ce qu'il faut ajouter, changer ou enlever pour que le site dise la même chose que Stripe. */
export function expenseDiff(want: AutoExpense[], have: { id: string; label: string; amount_cents: number; expense_date: string }[]) {
  const auto = have.filter((h) => h.label.endsWith(AUTO_MARK));
  const by = new Map(want.map((w) => [w.label, w]));
  const seen = new Set<string>();
  const update: { id: string; amountCents: number; date: string }[] = [];
  const remove: string[] = [];
  for (const h of auto) {
    const w = by.get(h.label);
    if (!w || seen.has(h.label)) remove.push(h.id);
    else if (w.amountCents !== h.amount_cents || w.date !== h.expense_date.slice(0, 10)) update.push({ id: h.id, amountCents: w.amountCents, date: w.date });
    if (w) seen.add(h.label);
  }
  return { add: want.filter((w) => !seen.has(w.label)), update, remove };
}

export interface BankTrail {
  depositedCents: number;
  feeCents: number;
  refundedCents: number;
  chargedCents: number;
  heldCents: number;
  /** Dépenses payées et notées dans le site, sans celles que Stripe garde lui-même. */
  notedCents: number;
  /** Arrivé en banque et jamais expliqué. */
  unexplainedCents: number;
}
export function bankTrail(l: StripeLedger, notedCents: number, bankCents: number): BankTrail {
  const t = (f: (m: LedgerMonth) => number) => l.months.reduce((s, m) => s + f(m), 0);
  const depositedCents = t((m) => m.depositedCents);
  return { depositedCents, feeCents: t((m) => m.feeCents), refundedCents: t((m) => m.refundedCents), chargedCents: t((m) => m.chargedCents), heldCents: l.heldCents ?? 0, notedCents, unexplainedCents: depositedCents - notedCents - bankCents };
}

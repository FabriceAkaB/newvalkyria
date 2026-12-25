import { describe, expect, it } from "vitest";
import { bankTrail, expenseDiff, ledgerOf, stripeExpenses } from "@/lib/stripe-ledger";

const moves = [
  { month: "2026-10", category: "charge", amountCents: 100_000, feeCents: 3_200 },
  { month: "2026-10", category: "refund", amountCents: -20_000, feeCents: 0 },
  { month: "2026-10", category: "payout", amountCents: -70_000, feeCents: 0 },
  { month: "2026-10", category: "payout_reversal", amountCents: 10_000, feeCents: 0 },
  { month: "2026-10", category: "fee", amountCents: -500, feeCents: 0 },
  { month: "2026-10", category: "advance", amountCents: 5_000, feeCents: 0 },
  { month: "2026-10", category: "advance_funding", amountCents: -5_000, feeCents: 0 }
];
const l = ledgerOf(moves, [{ month: "2026-10", cents: 15_000 }], "2026-12-25");

describe("mouvements de Stripe", () => {
  it("frais, remboursements et dépôts du mois ; une avance ne compte pas", () => {
    expect(l.months).toEqual([{ month: "2026-10", chargedCents: 100_000, feeCents: 3_700, refundedCents: 20_000, depositedCents: 60_000, countedRefundCents: 15_000 }]);
  });
  it("seul un remboursement dont la vente est encore comptée devient une dépense", () => {
    expect(stripeExpenses(l, "2026-12-25")).toEqual([
      { label: "Frais de Stripe, octobre 2026 (lu dans Stripe)", category: "Frais Stripe / Bancaires", amountCents: 3_700, date: "2026-10-31" },
      { label: "Remboursements aux familles, octobre 2026 (lu dans Stripe)", category: "Autre", amountCents: 15_000, date: "2026-10-31" }
    ]);
    expect(stripeExpenses(l, "2026-10-12")[0].date).toBe("2026-10-12");
  });
  it("relire deux fois ne double rien ; une dépense de JP n'est jamais touchée", () => {
    const want = stripeExpenses(l, "2026-12-25");
    const have = want.map((w, i) => ({ id: String(i), label: w.label, amount_cents: w.amountCents, expense_date: w.date }));
    const mine = { id: "jp", label: "Frais de Stripe payés à la main", amount_cents: 5, expense_date: "2026-10-01" };
    expect(expenseDiff(want, [...have, mine])).toEqual({ add: [], update: [], remove: [] });
    expect(expenseDiff(want, [mine]).add).toHaveLength(2);
    expect(expenseDiff(want, [{ ...have[0], amount_cents: 1 }, have[1], { ...have[1], id: "double" }])).toEqual({ add: [], update: [{ id: "0", amountCents: 3_700, date: "2026-10-31" }], remove: ["double"] });
    expect(expenseDiff([want[0]], have).remove).toEqual(["1"]);
  });
  it("la réserve gardée par Stripe se dit, et n'est jamais négative", () => {
    expect([ledgerOf(moves, [], "2026-12-25", 362_515).heldCents, ledgerOf(moves, [], "2026-12-25", -4).heldCents]).toEqual([362_515, 0]);
  });
  it("ce qui est arrivé en banque et que personne n'explique", () => {
    expect(bankTrail(l, 25_000, 10_000)).toMatchObject({ depositedCents: 60_000, unexplainedCents: 25_000 });
  });
});

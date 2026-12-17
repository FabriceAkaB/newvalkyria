import { describe, expect, it } from "vitest";

import { monthlyOf, normalizeItems, recurringExpensesPerMonth, summarizeSide, upsertItem } from "@/lib/debts-charges";

describe("dettes et charges, perso et entreprise", () => {
  const items = normalizeItems([
    { id: "a", side: "perso", kind: "dette", label: "Prêt auto", balanceCents: 1_200_000, amountCents: 45_000, ratePct: 7.9 },
    { id: "b", side: "perso", kind: "charge", label: "Téléphone", amountCents: 8_000 },
    { id: "c", side: "perso", kind: "charge", label: "Assurance", amountCents: null },
    { id: "d", side: "entreprise", kind: "dette", label: "Marge BMO", balanceCents: 500_000, amountCents: 10_000, ratePct: 9.5 },
    { id: "e", side: "entreprise", kind: "charge", label: "Logiciel", amountCents: 120_000, frequency: "annuel" },
    { side: "perso", label: "" },
    { side: "autre", label: "x" }
  ]);

  it("garde seulement les lignes valides", () => {
    expect(items.map((i) => i.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("chaque côté se calcule seul, jamais mélangé", () => {
    const p = summarizeSide(items, "perso");
    expect(p.debtCents).toBe(1_200_000);
    expect(p.outPerMonthCents).toBe(53_000);
    expect(p.inPerMonthCents).toBeNull();
    expect(p.leftPerMonthCents).toBeNull();
    expect(p.missing).toBe(1);
    expect(p.costliest).toEqual({ label: "Prêt auto", ratePct: 7.9 });
    const e = summarizeSide(items, "entreprise", 5_000);
    expect(e.debtCents).toBe(500_000);
    expect(e.outPerMonthCents).toBe(10_000 + 10_000 + 5_000);
  });

  it("inconnu reste null (« — »), jamais 0", () => {
    expect(summarizeSide([], "perso").debtCents).toBeNull();
    expect(summarizeSide([], "perso").outPerMonthCents).toBeNull();
    expect(monthlyOf({ amountCents: null, frequency: "mensuel" })).toBeNull();
    expect(monthlyOf({ amountCents: 1_000, frequency: "aux-2-semaines" })).toBe(2167);
  });

  it("revenu connu : ce qui reste par mois", () => {
    const list = upsertItem(items, { side: "perso", kind: "revenu", label: "Salaire", amountCents: 400_000 });
    expect(summarizeSide(list, "perso").leftPerMonthCents).toBe(400_000 - 53_000);
    expect(() => upsertItem(items, { side: "perso", label: " " })).toThrow();
  });

  it("charges récurrentes déjà dans les dépenses, encore actives", () => {
    const rows = [
      { amount_cents: 3_000, is_recurring: true, recurrence_end_date: null },
      { amount_cents: 5_000, is_recurring: true, recurrence_end_date: "2026-01-01" },
      { amount_cents: 9_000, is_recurring: false, recurrence_end_date: null }
    ];
    expect(recurringExpensesPerMonth(rows, "2026-12-16")).toBe(3_000);
  });
});

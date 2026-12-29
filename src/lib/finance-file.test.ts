import { describe, expect, it } from "vitest";
import { compareMonths, fileChecks, fileScore, hiddenTax, missingCosts, normalizeStore, position, type CheckInput } from "@/lib/finance-file";
import { EMPTY_INPUTS, computeLaunch, normalizeInputs } from "@/lib/launch-calculator";
import { EMPTY_PLAN } from "@/lib/salary-18";
import { breakEvenFill, computeSalary, forecastMonths, stressTests, type SalaryInput } from "@/lib/salary-season";
import { DEFAULT_SEASON_SETTINGS } from "@/lib/season-budget";
import { normalizeLaunch } from "@/lib/season-launch";

const good: CheckInput = { today: "2027-01-10", bank: { cents: 5_000_000, on: "2027-01-08" }, computedCents: 5_020_000, expenseCount: 90, missingCosts: [], tax: { registered: true, over: true, salesCents: 9_000_000 }, overdue: { count: 0, cents: 0 }, debts: 3, missingAmounts: [], unwritten: 0, reserveCents: 1_000_000, planned: 100, sure: 70, probable: 30, gaps: [], manual: { incorporation: "2027-01-02", retenues: "2027-01-02", comptes: "2027-01-02" }, baselineOn: "2027-01-09" };
const state = (i: Partial<CheckInput>, key: string) => fileChecks({ ...good, ...i }).find((c) => c.key === key)!.state;

describe("dossier financier", () => {
  it("béton quand tout est réglé, pas crédible quand rien n'est noté", () => {
    expect(fileScore(fileChecks(good))).toMatchObject({ percent: 100, word: "Béton" });
    const bad = fileChecks({ ...good, bank: null, missingCosts: ["Frais de Stripe"], tax: { registered: false, over: true, salesCents: 9_000_000 }, overdue: { count: 5, cents: 1 }, debts: 0, missingAmounts: Array(30).fill("x"), unwritten: 3, reserveCents: null, sure: 0, probable: 0, gaps: [{ name: "a", what: ["le lieu"] }, { name: "b", what: ["le lieu"] }], manual: {}, baselineOn: null });
    expect(fileScore(bad)).toMatchObject({ solid: 0, percent: 0, word: "Pas encore crédible" });
    expect(bad.every((c) => c.fact && c.why && (c.action || c.manual))).toBe(true);
  });
  it("un vieux solde, un écart avec la banque et des inscriptions sans filles se voient", () => {
    expect([state({ bank: { cents: 5_000_000, on: "2026-12-20" } }, "banque"), state({ bank: { cents: 5_000_000, on: "2026-11-02" } }, "banque")]).toEqual(["moyen", "manque"]);
    expect([state({ computedCents: 9_312_389, bank: { cents: 0, on: "2027-01-08" } }, "trace"), state({ computedCents: 5_300_000 }, "trace")]).toEqual(["manque", "moyen"]);
    expect([state({ planned: 500 }, "clientes"), state({ planned: 150 }, "clientes")]).toEqual(["manque", "moyen"]);
  });
  it("la vraie position enlève tout ce qui est dû ; sans solde noté, aucun total inventé", () => {
    const p = { bank: { cents: 1_000_000, on: "2027-01-08" }, incomingCents: 50_000, billsCents: 700_000, payrollCents: 100_000, taxCents: 400_000, employerCents: 130_000, debtsCents: 0 };
    expect(position(p).totalCents).toBe(-280_000);
    expect(position({ ...p, bank: null }).totalCents).toBeNull();
    expect(position(p).lines.filter((l) => l.estimate)).toHaveLength(2);
  });
  it("taxes cachées : dès la vente qui dépasse 30 000 $ dans un trimestre, sinon un mois après le trimestre ; jamais une fois inscrit", () => {
    const months = [{ month: "2026-08", revenueCents: 4_000_000 }, { month: "2026-10", revenueCents: 1_149_750 }];
    expect(hiddenTax(months, "2026-T3", false, "2026-12-25", 0.14975)).toEqual({ cents: Math.round((2_149_750 * 0.14975) / 1.14975), from: "2026-08" });
    const slow = [{ month: "2026-04", revenueCents: 2_500_000 }, { month: "2026-08", revenueCents: 2_500_000 }, { month: "2026-10", revenueCents: 900_000 }, { month: "2026-11", revenueCents: 1_149_750 }];
    expect(hiddenTax(slow, "2026-T3", false, "2026-12-25", 0.14975)).toEqual({ cents: 149_750, from: "2026-11" });
    expect([hiddenTax(months, "2026-T3", true, "2026-12-25", 0.14975), hiddenTax(months, null, false, "2026-12-25", 0.14975)]).toEqual([null, null]);
  });
  it("nomme les dépenses qui n'existent nulle part ; compare les mois finis seulement", () => {
    const m = missingCosts(["Uniformes d'hiver", "Frais Stripe octobre"]);
    expect(m).not.toContain("Frais de Stripe");
    expect(m).toContain("Publicité");
    expect(missingCosts(["Paie des éducateurs, montant donné par JP"])).toContain("L'argent que tu as pris pour toi");
    expect(missingCosts(["Virement à JP, salaire de janvier"])).not.toContain("L'argent que tu as pris pour toi");
    const rows = compareMonths([{ month: "2027-01", inCents: 5, outCents: 5 }], [{ month: "2026-12", inCents: 7, outCents: 1 }], "2027-01-10", 1, 1);
    expect(rows.map((r) => [r.month, r.done, r.real?.inCents ?? null, r.plan?.inCents ?? null])).toEqual([["2026-12", true, 7, null], ["2027-01", false, 0, 5], ["2027-02", false, null, null]]);
    expect(normalizeStore({ taxPayMonth: "2027-04" }).taxPayMonth).toBe("2027-04");
    expect(normalizeStore({ taxPayMonth: "2027-13" }).taxPayMonth).toBeUndefined();
    const base = { bank: null, incomingCents: 0, billsCents: 0, payrollCents: 0, taxCents: 100, employerCents: 0, debtsCents: 0 };
    expect(position({ ...base, taxPayMonth: "2027-04" }).lines.find((l) => l.label.startsWith("TPS"))?.estimate).toBe("à payer en avril 2027, montant à confirmer avec ton comptable");
    expect(position(base).lines.find((l) => l.label.startsWith("TPS"))?.estimate).toBe("à confirmer avec ton comptable");
    expect(normalizeStore("{brisé")).toEqual({ manual: {}, baseline: null });
    expect(normalizeStore({ manual: { incorporation: "2027-01-02", pirate: "2027-01-02" }, baseline: { on: "2027-01-02", months: [{ month: "2027-01", inCents: 3, outCents: "x" }] } })).toEqual({ manual: { incorporation: "2027-01-02" }, baseline: { on: "2027-01-02", months: [{ month: "2027-01", inCents: 3, outCents: 0 }] } });
  });
});

describe("test de résistance", () => {
  const prog = (id: string, priceCents: number, capacity: number) => {
    const inputs = normalizeInputs({ ...EMPTY_INPUTS, season: "Été 2027", priceCents, capacity, sessions: 20, hoursPerSession: 1.5, fieldHourlyCents: 4_000, coachLines: [{ name: "", hours: null, hourlyCents: 4_000 }], coachCount: 0 });
    return { id, name: id, inputs, results: computeLaunch(inputs, "2026-12-25") };
  };
  const input: SalaryInput = { today: "2026-12-25", labels: ["Été 2027", "Hiver 2027-2028", "Été 2028"], packs: [{ season: "Été 2027", data: normalizeLaunch(null, "Été 2027"), settings: DEFAULT_SEASON_SETTINGS, weeks: {}, list: [prog("a", 67_500, 40), prog("b", 67_500, 80)] }], past: {}, dues: [{ month: "2027-01", cents: 200_000 }], bank: { cents: 0, on: null }, reserveCents: null, plan: EMPTY_PLAN };
  it("du pire au meilleur, avec les bons nombres d'inscriptions", () => {
    const s = stressTests(input, EMPTY_PLAN, { a: { sure: 10, probable: 5 }, b: { sure: 0, probable: 3 } });
    expect(s.map((x) => [x.key, x.signups])).toEqual([["sures", 10], ["appuyees", 13], ["plan", 84], ["couts", 84], ["rabais", 84], ["annule", 28], ["plein", 120]]);
    const at = (k: string) => s.find((x) => x.key === k)!.seasonCents;
    // Un programme sans fille sûre n'ouvre pas ; ouvert presque vide, il coûte plus qu'il rapporte.
    expect(at("appuyees")).toBeLessThan(at("plan"));
    expect(at("sures")).toBeLessThan(at("plan"));
    expect(at("couts")).toBeLessThan(at("plan"));
    expect(at("rabais")).toBeLessThan(at("plan"));
    expect(at("plein")).toBeGreaterThan(at("plan"));
  });
  it("le seuil est juste : dessous on perd, dessus non", () => {
    const b = breakEvenFill(input, EMPTY_PLAN)!;
    const left = (fill: number) => computeSalary(input, EMPTY_PLAN, { on: true, fill, programs: {} }).result.blocks.find((x) => x.season.source === "lancement")!.availableCents;
    expect(left(b)).toBeGreaterThanOrEqual(0);
    expect(left(b - 0.03)).toBeLessThan(0);
  });
  it("la prévision figée retombe sur le plan : tout ce qui rentre moins tout ce qui sort", () => {
    const m = forecastMonths(input, EMPTY_PLAN);
    const v = computeSalary(input, EMPTY_PLAN, null).result;
    const last = v.blocks.at(-1)!.months.at(-1)!;
    expect(Math.abs(m.reduce((s, x) => s + x.inCents - x.outCents, 0) - last.bankCents)).toBeLessThan(50);
  });
});

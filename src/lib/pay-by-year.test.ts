import { describe, expect, it } from "vitest";

import { computeLaunch, EMPTY_INPUTS, normalizeInputs } from "@/lib/launch-calculator";
import { coverYear, fillForYear, launchYears, payOfYear, seasonResults, seasonsNeeded, seasonsOfYear, setYearPay, simulationsFor, storeYearPay, yearHypothesis } from "@/lib/pay-by-year";
import { toggleLock, type PayContext } from "@/lib/pay-plan";
import { activeOf, normalizeStore } from "@/lib/pay-store";
import { EMPTY_PLAN, seasonChain, type SalaryPlan } from "@/lib/salary-18";
import { computeSalary, type LaunchPack, type SalaryInput } from "@/lib/salary-season";
import { DEFAULT_SEASON_SETTINGS } from "@/lib/season-budget";
import { normalizeLaunch } from "@/lib/season-launch";

const pack = (season: string, capacity: number, developing = false): LaunchPack => {
  const inputs = { ...normalizeInputs({ ...EMPTY_INPUTS, season, priceCents: 67_500, capacity, sessions: 20, hoursPerSession: 1.5, fieldHourlyCents: 4_000, coachLines: [{ name: "", hours: null, hourlyCents: 4_000 }], coachCount: 0 }), developing };
  return { season, data: normalizeLaunch(null, season), settings: DEFAULT_SEASON_SETTINGS, weeks: {}, list: [{ id: season, name: season, inputs, results: computeLaunch(inputs) }] };
};
const make = (year: number, packs: LaunchPack[]): SalaryInput => ({ today: "2026-12-26", labels: seasonChain("Été 2027", seasonsNeeded(year)), packs, past: {}, dues: [], bank: { cents: 0, on: null }, reserveCents: null, plan: EMPTY_PLAN, paid: [] });
const input = make(2027, [pack("Été 2027", 300), pack("Hiver 2027-2028", 200, true)]);
const net: SalaryPlan = { ...EMPTY_PLAN, mode: "net", monthlyCents: 800_000 };
const run = (plan: SalaryPlan, year = 2027, x = input) => {
  const p = coverYear(x, plan, year);
  return { p, v: computeSalary(x, p, yearHypothesis(x, 0.7, true)) };
};

describe("la paie d'une année civile", () => {
  it("une année lance son été et l'hiver qui commence à l'automne", () => {
    expect(seasonsOfYear(2027)).toEqual(["Été 2027", "Hiver 2027-2028"]);
    expect([launchYears("2026-12-26"), launchYears("2028-03-01")]).toEqual([[2027, 2028, 2029], [2028, 2029, 2030]]);
    expect([2027, 2028, 2029].map(seasonsNeeded)).toEqual([3, 4, 6]);
    expect(simulationsFor(input, 2027).map((p) => p.id)).toEqual(["Hiver 2027-2028"]);
  });
  it("toujours 12 mois, de janvier à décembre ; l'été paie dès mai, l'hiver dès novembre, rien avant", () => {
    const { p, v } = run(net);
    const y = payOfYear(v, p, 2027);
    expect([y.months.length, y.months[0].month, y.months[11].month]).toEqual([12, "2027-01", "2027-12"]);
    expect(y.months.map((m) => m.season)).toEqual([...Array(4).fill(null), ...Array(6).fill("Été 2027"), ...Array(2).fill("Hiver 2027-2028")]);
    expect(y.months.slice(0, 4).every((m) => m.wantCents === 0 && m.canCents === 0)).toBe(true);
    expect(y.want.net).toBe(8 * 800_000);
  });
  it("le montant de l'année tombe au cent près, en net ou en brut, sans toucher aux autres années", () => {
    const { p, v } = run(net);
    const a = payOfYear(computeSalary(input, setYearPay(p, v.ctx, 2027, 6_000_001, "net").plan, null), setYearPay(p, v.ctx, 2027, 6_000_001, "net").plan, 2027);
    expect(a.want.net).toBe(6_000_001);
    const b = setYearPay(p, v.ctx, 2027, 9_000_000, "brut").plan;
    expect(Math.abs(payOfYear(computeSalary(input, b, null), b, 2027).want.brut - 9_000_000)).toBeLessThan(20);
    expect(Object.keys(b.months).every((m) => m.startsWith("2027-"))).toBe(true);
    expect(payOfYear(computeSalary(input, b, null), b, 2028).months[2].wantCents).toBe(800_000);
  });
  it("trop demandé : jamais plus que ce que l'académie peut, et on dit combien il manque", () => {
    const { p, v } = run(net);
    const t = setYearPay(p, v.ctx, 2027, 50_000_000, "net").plan;
    const y = payOfYear(computeSalary(input, t, yearHypothesis(input, 0.7, true)), t, 2027);
    expect(y.want.net).toBe(50_000_000);
    expect(y.can.net).toBeLessThan(y.want.net);
    expect(y.can.net).toBeGreaterThan(0);
    expect(y.missingNet).toBe(y.want.net - y.can.net);
    expect(y.can.brut).toBeLessThan(y.want.brut);
    expect(fillForYear(input, t, 2027, true)).toBeNull();
    // Une petite paie passe telle quelle.
    const small = setYearPay(p, v.ctx, 2027, 1_000_000, "net").plan;
    expect(payOfYear(computeSalary(input, small, yearHypothesis(input, 0.7, true)), small, 2027).can.net).toBe(1_000_000);
  });
  it("un mois verrouillé ou payé ne bouge pas ; impossible, on le dit", () => {
    const { p, v } = run(net);
    const lock = toggleLock(p, v.ctx, "2027-06");
    const t = setYearPay(lock, v.ctx, 2027, 4_000_000, "net");
    expect(t.plan.months["2027-06"]).toBe(800_000);
    expect(Math.abs(payOfYear(computeSalary(input, t.plan, null), t.plan, 2027).want.net - 4_000_000)).toBeLessThan(20);
    expect(setYearPay(lock, v.ctx, 2027, 100_000, "net").problem).toContain("dépassent");
    const all: PayContext = { ...v.ctx, today: "2028-01-05" };
    expect(setYearPay(p, all, 2027, 100, "net").problem).toContain("Aucun mois libre");
  });
  it("2028 : janvier à avril viennent de l'hiver d'avant, et le plan va jusqu'à la fin de l'hiver suivant", () => {
    const x = make(2028, input.packs);
    const { p, v } = run(net, 2028, x);
    expect([p.payTo, v.ctx.months.at(-1)]).toEqual(["2029-04", "2029-04"]);
    expect(payOfYear(v, p, 2028).months.map((m) => m.season)).toEqual([...Array(4).fill("Hiver 2027-2028"), ...Array(6).fill("Été 2028"), ...Array(2).fill("Hiver 2028-2029")]);
    expect(seasonResults(v, 2028).map((s) => [s.season, s.source])).toEqual([["Été 2028", "estimation"], ["Hiver 2028-2029", "estimation"]]);
    // 2027 garde le plan de Ma paie tel quel.
    expect(coverYear(input, net, 2027).payTo).toBe("2028-10");
  });
  it("le résumé ajoute les deux saisons ; les projets en simulation comptent seulement si on le demande", () => {
    const { v, p } = run(net);
    expect(seasonResults(v, 2027).map((s) => s.source)).toEqual(["lancement", "lancement"]);
    for (const s of seasonResults(v, 2027)) expect(s.leftCents).toBe(s.inCents - s.fieldCents - s.coachCents - s.otherCents);
    expect(seasonResults(computeSalary(input, p, yearHypothesis(input, 0.7, false)), 2027)[1].source).toBe("vide");
  });
  it("« le plus possible » prend un montant pour l'année ; garder ne perd jamais un ancien plan", () => {
    const { p, v } = run(EMPTY_PLAN);
    expect(payOfYear(v, p, 2027).auto).toBe(true);
    const t = setYearPay(p, v.ctx, 2027, 2_000_000, "net").plan;
    const y = payOfYear(computeSalary(input, t, null), t, 2027);
    expect([y.auto, y.want.net]).toEqual([false, 2_000_000]);
    const store = normalizeStore({ rev: 4, active: "a", scenarios: [{ id: "a", name: "Mon plan", plan: EMPTY_PLAN }] });
    const one = storeYearPay(store, t, v.ctx)!;
    expect(one.scenarios.map((s) => s.name)).toEqual(["Mon plan", "Mon plan par année"]);
    expect(one.scenarios[0]).toEqual(store.scenarios[0]);
    expect(activeOf(normalizeStore(one)).plan.months).toEqual(t.months);
    // Ensuite, c'est cette copie qui change.
    expect(storeYearPay(one, p, v.ctx)!.scenarios).toHaveLength(2);
  });
});

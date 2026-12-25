import { describe, expect, it } from "vitest";
import { allocate, calculateAnnualPersonalTax, DEFAULT_PROFILE, simulateCorporateCost, simulatePayroll, solveCents, sum } from "@/lib/payroll-tax";
import { parametersFor } from "@/lib/tax-parameters";

const P = DEFAULT_PROFILE;
const marginal = (salary: number, dividends: number, kind: "salaire" | "ordinaire" | "determine") => {
  const profile = { ...P, dividendKind: kind === "determine" ? kind : ("ordinaire" as const) };
  const at = (x: number) => calculateAnnualPersonalTax(2027, salary + (kind === "salaire" ? x : 0), dividends + (kind === "salaire" ? 0 : x), profile);
  const [a, b] = [at(0), at(10_000_000)];
  return Math.round(((b.federalCents + b.quebecCents - a.federalCents - a.quebecCents) / 10_000_000) * 10_000) / 100;
};

describe("impôt et paie 2027", () => {
  it("retombe sur les taux combinés maximums publiés pour le Québec en 2027 : 53,31 %, 49,54 % et 40,11 %", () => {
    expect(marginal(40_000_000, 0, "salaire")).toBeCloseTo(53.3, 1);
    expect(marginal(40_000_000, 0, "ordinaire")).toBeCloseTo(49.54, 1);
    expect(marginal(40_000_000, 0, "determine")).toBeCloseTo(40.11, 1);
  });
  it("une paie de 11 206,48 $ : les mêmes retenues que les calculateurs officiels (CDRP et WebRAS, lus le 25 déc. 2026)", () => {
    const [x] = simulatePayroll(2027, [1_120_648], P);
    expect(x).toMatchObject({ federalCents: 145_638, quebecCents: 170_472, rrqCents: 68_763, rrq2Cents: 0, rqapCents: 4_819 });
    expect(x.employer).toMatchObject({ rrqCents: 68_763, rqapCents: 6_747, healthCents: 18_491 });
  });
  it("les cotisations de l'année s'arrêtent aux maximums officiels", () => {
    const x = simulatePayroll(2027, Array(12).fill(1_200_000), P);
    expect([sum(x, (m) => m.rrqCents), sum(x, (m) => m.rrq2Cents), sum(x, (m) => m.rqapCents)]).toEqual([461_160, 42_800, 45_580]);
    expect(sum(x, (m) => m.eiCents)).toBe(0);
    expect(sum(simulatePayroll(2027, Array(12).fill(1_200_000), { ...P, insurable: true }), (m) => m.eiCents)).toBe(91_332);
    expect(sum(x, (m) => m.employer.rqapCents)).toBeCloseTo(63_812, -1);
    // Janvier recommence à zéro.
    expect(simulatePayroll(2028, [1_200_000], P)[0].rrqCents).toBe(x[0].rrqCents);
  });
  it("une année de 12 paies égales : les retenues tombent presque pile sur l'impôt final", () => {
    for (const month of [400_000, 625_000, 1_000_000]) {
      const x = simulatePayroll(2027, Array(12).fill(month), P);
      const held = sum(x, (m) => m.grossCents - m.depositCents);
      expect(Math.abs(held - calculateAnnualPersonalTax(2027, month * 12, 0, P).totalCents)).toBeLessThan(6_000);
    }
  });
  it("huit mois de paie seulement : on retient trop, la déclaration rend la différence", () => {
    const x = simulatePayroll(2027, [0, 0, 0, 0, ...Array(8).fill(1_000_000)], P);
    expect(x[0]).toMatchObject({ depositCents: 0, rrqCents: 0, federalCents: 0 });
    expect(sum(x, (m) => m.grossCents - m.depositCents)).toBeGreaterThan(calculateAnnualPersonalTax(2027, 8_000_000, 0, P).totalCents + 100_000);
  });
  it("les parties font le total ; rien gagné, rien à payer", () => {
    const t = calculateAnnualPersonalTax(2027, 9_333_333, 2_000_001, P);
    expect(t.federalCents + t.quebecCents + t.rrqCents + t.rrq2Cents + t.rqapCents + t.eiCents + t.healthCents).toBe(t.totalCents);
    expect(calculateAnnualPersonalTax(2027, 0, 0, P).totalCents).toBe(0);
  });
  it("2028 n'est pas publié : même barème, dit « estimation »", () => {
    expect(parametersFor(2027).estimated).toBe(false);
    expect(parametersFor(2028)).toMatchObject({ estimated: true, p: { year: 2027 } });
  });
  it("coût d'un dividende : l'impôt de la compagnie à part, et jamais inventé", () => {
    expect(simulateCorporateCost(100, 10, 79_500, 0.205)).toEqual({ cashCents: 79_610, companyTaxCents: 20_500, totalCents: 100_110 });
    expect(simulateCorporateCost(0, 0, 79_500, null).companyTaxCents).toBe(0);
  });
  it("partage sans perdre un cent, division par zéro comprise", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([33, 33, 34]);
    expect(allocate(100, [0, 0])).toEqual([0, 0]);
    expect(solveCents((x) => x / 2, 50)).toBe(100);
  });
});

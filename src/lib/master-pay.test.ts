import { describe, expect, it } from "vitest";

import { loanSteps, paceOf, payLadder, payWays, planWith, savedGoal, storeMasterPay, yearGrossFor } from "@/lib/master-pay";
import { DEFAULT_MORTGAGE, homeCost, normalizeMortgage } from "@/lib/mortgage";
import { normalizeStore } from "@/lib/pay-store";
import { DEFAULT_PROFILE } from "@/lib/payroll-tax";
import { EMPTY_PLAN } from "@/lib/salary-18";

const M = DEFAULT_MORTGAGE;
describe("la paie du plan maître", () => {
  it("net, brut et sorti du compte se répondent", () => {
    const p = paceOf(yearGrossFor("net", 800_000, DEFAULT_PROFILE, M)!, DEFAULT_PROFILE);
    expect(Math.abs(p.netCents - 800_000)).toBeLessThanOrEqual(1);
    expect(p.grossCents).toBeGreaterThan(p.netCents);
    expect(p.outCents).toBe(Math.round((p.yearGrossCents + p.employerCents * 12) / 12));
    expect(p.outCents).toBeGreaterThan(p.grossCents);
    const back = paceOf(yearGrossFor("budget", p.outCents, DEFAULT_PROFILE, M)!, DEFAULT_PROFILE);
    expect(Math.abs(back.netCents - 800_000)).toBeLessThanOrEqual(5);
  });
  it("la maison visée donne le salaire que la banque exige", () => {
    const gross = yearGrossFor("maison", 45_000_000, DEFAULT_PROFILE, M)!;
    expect(gross).toBe(homeCost(M, 45_000_000)!.neededCents);
    expect(planWith(EMPTY_PLAN, "maison", 45_000_000, M)).toMatchObject({ mode: "brut", monthlyCents: Math.ceil(gross / 12) });
    expect(yearGrossFor("maison", 45_000_000, DEFAULT_PROFILE, { ...M, downCents: 100 })).toBeNull();
  });
  it("le même budget en salaire ou en dividendes : chaque dollar est compté une fois", () => {
    for (const w of payWays(10_000_000, 0.205, DEFAULT_PROFILE)) expect(Math.abs(w.netCents + w.taxCents + w.companyTaxCents + w.employerCents - 10_000_000)).toBeLessThanOrEqual(2);
    const [salary, , dividend] = payWays(10_000_000, 0.205, DEFAULT_PROFILE);
    expect([salary.dividendCents, dividend.salaryCents, dividend.rrspCents]).toEqual([0, 0, 0]);
  });
  it("plus de salaire, plus de maison", () => {
    const l = payLadder([800_000, 400_000, 800_000], DEFAULT_PROFILE, M);
    expect(l).toHaveLength(2);
    expect(l[1].home!.priceCents).toBeGreaterThan(l[0].home!.priceCents);
  });
  it("le dossier : ce qui bloque d'abord, et rien de coché sans preuve", () => {
    const base = { mortgage: M, done: {}, paidMonths: 0, firstPayYear: 2027, oldTax: true };
    expect(loanSteps(base)[0]).toMatchObject({ key: "taxes", state: "bloque" });
    expect(loanSteps(base).some((s) => s.state === "fait")).toBe(false);
    const later = loanSteps({ ...base, oldTax: false, done: { credit: "2027-01-04" }, mortgage: { ...M, debtsCents: 0, declared: { "2026": 1, "2027": 2 } } });
    expect(later.filter((s) => s.state === "fait").map((s) => s.key).sort()).toEqual(["avis", "credit", "dettes", "taxes"]);
    expect(normalizeMortgage({ file: { credit: "2027-01-04", x: 3 } }).file).toEqual({ credit: "2027-01-04" });
  });
  it("garder ne touche jamais aux autres plans", () => {
    const store = normalizeStore({ rev: 4, active: "a", scenarios: [{ id: "a", name: "Mon plan", plan: { ...EMPTY_PLAN, mode: "net", monthlyCents: 700_000 } }] });
    const next = storeMasterPay(store, planWith(store.scenarios[0].plan, "net", 800_000, M), { on: true, fill: 0.85, programs: { x: 0.85 } }, M)!;
    expect(next.scenarios[0]).toEqual(store.scenarios[0]);
    expect(savedGoal(next)).toEqual({ goal: "net", cents: 800_000 });
    expect(storeMasterPay(next, next.scenarios[1].plan, { on: false, fill: 0.7, programs: {} }, M)!.scenarios).toHaveLength(2);
  });
});

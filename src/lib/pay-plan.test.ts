import { describe, expect, it } from "vitest";
import { computeLaunch, EMPTY_INPUTS, normalizeInputs } from "@/lib/launch-calculator";
import { askedOf, dividendForGoal, evaluatePay, goalOf, groupRows, moneySplit, netFor, reachedOn, setMonths, solveTarget, stateOf, summarize, toggleLock, wantedPay, yearSheets, type PayContext } from "@/lib/pay-plan";
import { DEFAULT_PROFILE, sum } from "@/lib/payroll-tax";
import { EMPTY_PLAN, monthsOf, normalizePlan, type SalaryPlan } from "@/lib/salary-18";
import { computeSalary, type SalaryInput } from "@/lib/salary-season";
import { DEFAULT_SEASON_SETTINGS } from "@/lib/season-budget";
import { normalizeLaunch } from "@/lib/season-launch";

const ctx: PayContext = { months: monthsOf("2027-05", "2028-10"), today: "2026-12-25", paid: [] };
const plan: SalaryPlan = { ...EMPTY_PLAN, mode: "net", monthlyCents: 800_000 };
const goal = 14_400_000;
const total = (p: SalaryPlan, c = ctx) => sum(wantedPay(p, c).rows, (r) => netFor(p.mode, r));
const by = (p: SalaryPlan, c = ctx) => Object.fromEntries(wantedPay(p, c).rows.map((r) => [r.month, netFor(p.mode, r)]));

describe("plan de paie : les exemples du cahier de JP", () => {
  it("18 mois, de mai 2027 à octobre 2028 : 18 × 8 000 $ = 144 000 $ nets, au cent près", () => {
    expect([ctx.months.length, ctx.months[0], ctx.months[17]]).toEqual([18, "2027-05", "2028-10"]);
    expect([goalOf(plan, 18), total(plan)]).toEqual([goal, goal]);
    expect(Object.values(by(plan)).every((c) => c === 800_000)).toBe(true);
  });
  it("mai à 5 000 $ : 141 000 $, les autres mois ne bougent pas ; août à 11 000 $ comble le trou", () => {
    const may = setMonths(plan, ctx, ["2027-05"], 500_000);
    expect([total(may), goalOf(may, 18)! - total(may)]).toEqual([14_100_000, 300_000]);
    expect(by(may)["2027-06"]).toBe(800_000);
    expect(total(setMonths(may, ctx, ["2027-08"], 1_100_000))).toBe(goal);
  });
  it("rééquilibrer : 17 mois à 8 176,47 $ et le cent qui manque au dernier", () => {
    const r = solveTarget(setMonths(plan, ctx, ["2027-05"], 500_000), ctx, goal);
    expect(r.problem).toBeNull();
    expect(r.changes).toHaveLength(17);
    expect([r.changes[0].after, r.changes[16].after]).toEqual([817_647, 817_648]);
    expect(total(r.plan)).toBe(goal);
  });
  it("un mois verrouillé ou payé ne bouge jamais, même en changeant tous les autres", () => {
    const locked = toggleLock(setMonths(plan, ctx, ["2027-05"], 500_000), ctx, "2027-07");
    expect(setMonths(locked, ctx, ctx.months, 0).months["2027-07"]).toBe(800_000);
    const r = solveTarget(locked, ctx, 15_000_000, true);
    expect(r.changes.map((c) => c.month)).not.toContain("2027-07");
    expect(total(r.plan)).toBe(15_000_000);
    const real: PayContext = { ...ctx, today: "2027-06-02", paid: [{ id: "a", month: "2027-05", paidOn: "2027-05-31", grossCents: 1_000_000, netCents: 700_000, proof: "virement" }] };
    expect(stateOf(plan, real, "2027-05")).toBe("verse");
    const after = wantedPay(setMonths(plan, real, ["2027-05"], 1), real).rows[0];
    expect([after.line.grossCents, after.depositCents]).toEqual([1_000_000, 700_000]);
    // Un mois passé sans paie notée n'a rien versé.
    expect(by(plan, { ...real, paid: [] })["2027-05"]).toBe(0);
  });
  it("objectif impossible : on le dit, rien ne change", () => {
    const all = ctx.months.reduce((p, m) => toggleLock(p, ctx, m), plan);
    expect(solveTarget(all, ctx, goal + 1)).toMatchObject({ changes: [], problem: expect.stringContaining("libère") });
    expect(solveTarget(setMonths(plan, ctx, ["2027-05"], 99_000_000), ctx, goal).problem).toContain("dépassent");
  });
  it("net déposé, brut et budget de l'employeur : chacun tombe sur ce qui est demandé", () => {
    const paie = wantedPay({ ...plan, mode: "paie" }, ctx).rows;
    expect(paie.every((r) => Math.abs(r.depositCents - 800_000) <= 1)).toBe(true);
    expect(wantedPay({ ...plan, mode: "brut" }, ctx).rows.every((r) => r.line.grossCents === 800_000)).toBe(true);
    expect(wantedPay({ ...plan, mode: "budget" }, ctx).rows.every((r) => Math.abs(r.cashCents - 800_000) <= 1)).toBe(true);
    // Déposé et final ne sont pas le même net.
    const brut = summarize(wantedPay({ ...plan, mode: "brut" }, ctx).rows);
    expect(brut.netCents).toBeGreaterThan(brut.depositCents);
    const r = solveTarget({ ...plan, mode: "brut" }, ctx, goal);
    expect(Math.abs(sum(wantedPay(r.plan, ctx).rows, (x) => x.netCents) - goal)).toBeLessThan(20);
  });
  it("les mois font toujours l'année, dividendes compris ; où va l'argent fait 100 %", () => {
    const e = wantedPay({ ...plan, dividends: { "2027-12": 2_000_000 }, companyTax: 0.205 }, ctx);
    for (const y of e.years) expect(sum(e.rows.filter((r) => r.year === y.year), (r) => r.netCents)).toBe(y.netCents);
    expect(sum(moneySplit(e), (x) => x.cents)).toBe(summarize(e.rows).costCents);
    expect(e.years.map((y) => [y.year, y.estimated])).toEqual([[2027, false], [2028, true]]);
    expect(groupRows(e.rows, "trimestre")).toHaveLength(7);
    expect(sum(groupRows(e.rows, "annee"), (g) => g.netCents)).toBe(summarize(e.rows).netCents);
  });
  it("le dividende qui complète l'objectif, impôt compris", () => {
    const low = { ...plan, monthlyCents: 700_000, goalCents: goal };
    const d = dividendForGoal(low, ctx, "2027-12", goal);
    expect(d).toBeGreaterThan(1_800_000);
    expect(Math.abs(total({ ...low, dividends: { "2027-12": d } }) - goal)).toBeLessThanOrEqual(1);
    expect(dividendForGoal(plan, ctx, "2027-12", goal)).toBe(0);
  });
  it("la fiche de l'année : les impôts un par un font le total, reçu moins impôts = net", () => {
    const sheets = yearSheets(wantedPay({ ...plan, dividends: { "2027-12": 2_000_000 }, profile: { ...DEFAULT_PROFILE, otherIncomeCents: 1_000_000 } }, ctx));
    for (const s of sheets) {
      expect(s.quebecCents + s.federalCents + s.rrqCents + s.rqapCents + s.eiCents + s.healthCents).toBe(s.taxCents);
      expect(s.receivedCents - s.taxCents).toBe(s.netCents);
    }
    expect(sheets.map((s) => [s.year, s.paidMonths, s.first, s.last])).toEqual([[2027, 8, "2027-05", "2027-12"], [2028, 10, "2028-01", "2028-10"]]);
  });
  it("« le plus possible » n'efface rien : les montants reviennent avec l'ancien choix", () => {
    const auto = { ...plan, goalCents: goal, mode: "auto" as const };
    expect([goalOf(auto, 18), askedOf(auto, ctx)[3]]).toEqual([null, null]);
    expect(total({ ...auto, mode: "net" })).toBe(goal);
  });
  it("durée d'un mois, tout à zéro et mois vides ne cassent rien", () => {
    const one = { ...ctx, months: ["2027-05"] };
    expect(total(plan, one)).toBe(800_000);
    const zero = wantedPay({ ...plan, monthlyCents: 0 }, ctx);
    expect([summarize(zero.rows).costCents, moneySplit(zero).length, reachedOn(zero.rows, "net", 1)]).toEqual([0, 0, null]);
    expect(evaluatePay([], DEFAULT_PROFILE, null)).toEqual({ rows: [], years: [] });
    expect(reachedOn(wantedPay(plan, ctx).rows, "net", 1_600_000)).toBe("2027-06");
  });
  it("un vieux plan reste en brut ; une valeur invalide est jetée", () => {
    expect(normalizePlan({ monthlyCents: 800_000 }).mode).toBe("brut");
    expect(normalizePlan({ mode: "pirate", locked: ["x", "2027-05"], goalCents: -4, profile: { cnesstRate: 9 } })).toMatchObject({ mode: "auto", locked: ["2027-05"], goalCents: null, profile: DEFAULT_PROFILE });
  });
});

describe("le plan contre l'argent de l'académie", () => {
  const inputs = normalizeInputs({ ...EMPTY_INPUTS, season: "Été 2027", priceCents: 67_500, capacity: 300, sessions: 20, hoursPerSession: 1.5, fieldHourlyCents: 4_000, coachLines: [{ name: "", hours: null, hourlyCents: 4_000 }], coachCount: 0 });
  const input: SalaryInput = { today: "2026-12-25", labels: ["Été 2027", "Hiver 2027-2028", "Été 2028"], packs: [{ season: "Été 2027", data: normalizeLaunch(null, "Été 2027"), settings: DEFAULT_SEASON_SETTINGS, weeks: {}, list: [{ id: "a", name: "a", inputs, results: computeLaunch(inputs, "2026-12-25") }] }], past: {}, dues: [], bank: { cents: 0, on: null }, reserveCents: null, plan };
  it("ce que JP veut et ce qui est possible se lisent à part ; jamais plus possible que voulu", () => {
    const v = computeSalary(input, plan, null);
    expect(v.goalCents).toBe(goal);
    expect(summarize(v.want.rows).netCents).toBe(goal);
    expect(summarize(v.can.rows).netCents).toBeLessThan(goal);
    expect(v.missingCents).toBeGreaterThan(0);
    expect(v.can.rows.every((r, i) => r.line.grossCents <= v.want.rows[i].line.grossCents)).toBe(true);
  });
  it("de 1 à 60 mois : le nombre exact de mois, sans plantage", () => {
    for (const [to, n] of [["2027-05", 1], ["2027-07", 3], ["2027-12", 8], ["2028-10", 18], ["2029-04", 24], ["2032-04", 60]] as const) {
      const v = computeSalary(input, { ...plan, payTo: to }, null);
      expect([to, v.ctx.months.length, v.can.rows.length]).toEqual([to, n, n]);
    }
    expect(computeSalary(input, { ...plan, from: "2027-08" }, null).ctx.months).toHaveLength(15);
  });
  it("automatique : tout ce que l'académie peut, sans vider la banque", () => {
    const v = computeSalary(input, EMPTY_PLAN, null);
    expect(v.goalCents).toBeNull();
    expect(v.want).toBe(v.can);
    expect(v.missingCents).toBe(0);
    expect(v.result.blocks.flatMap((b) => b.months).every((m) => m.bankCents >= 0)).toBe(true);
  });
});

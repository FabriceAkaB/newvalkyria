import { describe, expect, it } from "vitest";
import { byYear, defaultStart, dividendPlan, EMPTY_PLAN, normalizePlan, payRuns, payWindows, roughFlows, salaryPlan, sameKindBefore, seasonChain, usualDates, withWritten, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";

const season = (label: string, n: SeasonNumbers, payLoad = 0): SalarySeason => ({ label, ...usualDates(label), ...n, source: "lancement", from: "", flows: roughFlows(n, usualDates(label)), payLoad });
const n = (inCents: number, fieldCents = 0, coachCents = 0, otherCents = 0) => ({ inCents, fieldCents, coachCents, otherCents });
const trio = () => [season("Été 2027", n(10_000_000, 1_000_000, 3_000_000)), season("Hiver 2027-2028", n(9_000_000, 3_000_000, 3_000_000)), season("Été 2028", n(12_000_000, 1_000_000, 5_000_000))];

describe("salaire sur 18 mois", () => {
  it("trois saisons de suite ; chacune paie 6 mois, 3 mois après l'ouverture de ses ventes", () => {
    expect(seasonChain("Été 2027")).toEqual(["Été 2027", "Hiver 2027-2028", "Été 2028"]);
    expect([sameKindBefore("Été 2028"), sameKindBefore("Hiver 2027-2028")]).toEqual(["Été 2027", "Hiver 2026-2027"]);
    expect(payWindows(["2027-02-01", "2027-08-01", "2028-02-01"])).toEqual([{ from: "2027-05", to: "2027-10" }, { from: "2027-11", to: "2028-04" }, { from: "2028-05", to: "2028-10" }]);
    expect(usualDates("Hiver 2027-2028")).toEqual({ opensOn: "2027-08-01", startsOn: "2027-09-01", endsOn: "2028-04-18" });
  });
  it("JP choisit de quand à quand : premier mois de chaque saison, dernier mois, jamais deux saisons mêlées", () => {
    const opens = ["2027-02-01", "2027-08-01", "2028-02-01"];
    expect(payWindows(opens, ["2027-03", null, "2028-06"], "2028-08")).toEqual([{ from: "2027-03", to: "2027-10" }, { from: "2027-11", to: "2028-05" }, { from: "2028-06", to: "2028-08" }]);
    expect(payWindows(opens, [null, "2027-01", null], "2027-01").map((w) => w.from <= w.to)).toEqual([true, true, true]);
    const r = salaryPlan(trio(), { ...EMPTY_PLAN, monthlyCents: 300_000, payFrom: { "Été 2027": "2027-07" }, months: { "2027-12": 0 }, payTo: "2028-08" }, [], 0, 0);
    expect(payRuns(r.blocks.flatMap((b) => b.months))).toEqual([{ from: "2027-07", to: "2027-11", cents: 300_000 }, { from: "2027-12", to: "2027-12", cents: 0 }, { from: "2028-01", to: "2028-08", cents: 300_000 }]);
  });
  it("les flux d'une saison retombent sur ses totaux", () => {
    const f = roughFlows(n(1_000_001, 333_333, 100_001, 7), usualDates("Hiver 2027-2028"));
    expect([f.reduce((s, x) => s + x.inCents, 0), f.reduce((s, x) => s + x.outCents, 0)]).toEqual([1_000_001, 433_341]);
  });
  it("terrains et coachs d'abord : il reçoit ce qui reste, saison par saison, sans vider la banque", () => {
    const r = salaryPlan(trio(), EMPTY_PLAN, [], 0, 0);
    expect(r.blocks.map((b) => b.months.length)).toEqual([6, 6, 6]);
    expect(r.blocks[0].payCents).toBeLessThanOrEqual(6_000_000);
    expect(r.totalCents).toBeGreaterThan(14_990_000);
    expect(r.totalCents + r.leftCents).toBe(15_000_000);
    expect(r.blocks.flatMap((b) => b.months).every((m) => m.bankCents >= 0)).toBe(true);
  });
  it("les ventes de l'hiver ne paient jamais l'été", () => {
    const [a, b, c] = trio();
    const poor = { ...a, ...n(4_000_000, 1_000_000, 3_000_000) };
    poor.flows = roughFlows(poor, poor);
    const r = salaryPlan([poor, b, c], EMPTY_PLAN, [], 0, 0);
    expect(r.blocks[0].payCents).toBe(0);
    expect(salaryPlan(trio(), EMPTY_PLAN, [{ month: "2027-05", cents: 20_000_000 }], 0, 0).hole).not.toBeNull();
    expect(salaryPlan(trio(), EMPTY_PLAN, [], 0, 0).hole).toBeNull();
    expect(r.blocks[0].months[3].selling).toBe("Hiver 2027-2028");
    expect(r.blocks[1].payCents).toBeGreaterThan(2_900_000);
  });
  it("un mois à zéro grossit les suivants ; un montant trop gros est coupé et ce qui manque est dit", () => {
    const zero = salaryPlan(trio(), { ...EMPTY_PLAN, months: { "2027-05": 0, "2027-06": 0 } }, [], 0, 0);
    expect(zero.blocks[0].months.slice(0, 2).map((m) => m.payCents)).toEqual([0, 0]);
    expect(zero.blocks[0].months[3].payCents).toBeGreaterThan(1_400_000);
    const big = salaryPlan(trio(), { ...EMPTY_PLAN, monthlyCents: 2_000_000 }, [], 0, 0);
    expect(big.missingCents).toBe(2_000_000 * 18 - big.totalCents);
    expect(big.leftCents).toBeGreaterThanOrEqual(0);
    const small = salaryPlan(trio(), { ...EMPTY_PLAN, monthlyCents: 100_000 }, [], 0, 0);
    expect([small.totalCents, small.missingCents, small.leftCents]).toEqual([1_800_000, 0, 13_200_000]);
  });
  it("les factures d'avant et la réserve passent avant lui ; l'argent en banque aide", () => {
    const base = salaryPlan(trio(), EMPTY_PLAN, [], 0, 0).totalCents;
    const dues = [{ month: "2027-01", cents: 1_000_000 }];
    expect(base - salaryPlan(trio(), EMPTY_PLAN, dues, 0, 0).totalCents).toBeGreaterThan(990_000);
    expect(Math.abs(base - salaryPlan(trio(), EMPTY_PLAN, dues, 1_000_000, 0).totalCents)).toBeLessThan(3_000);
    const kept = salaryPlan(trio(), EMPTY_PLAN, [], 0, 500_000);
    expect(kept.leftCents).toBeGreaterThanOrEqual(500_000);
    expect(kept.blocks.flatMap((b) => b.months).every((m) => m.bankCents >= 500_000)).toBe(true);
  });
  it("les charges de l'employeur se paient aussi", () => {
    const r = salaryPlan(trio().map((s) => ({ ...s, payLoad: 0.1 })), EMPTY_PLAN, [], 0, 0);
    expect(r.totalCents).toBeLessThan(13_640_000);
    expect(r.leftCents).toBeGreaterThanOrEqual(0);
  });
  it("les chiffres écrits remplacent une estimation, jamais un vrai lancement ; le plan se nettoie", () => {
    const list = trio().map((s, i) => (i ? { ...s, source: "estimation" as const } : s));
    const plan = { ...EMPTY_PLAN, seasons: { "Été 2027": n(1), "Été 2028": n(500) } };
    expect(withWritten(list, plan).map((s) => [s.source, s.inCents])).toEqual([["lancement", 10_000_000], ["estimation", 9_000_000], ["ecrit", 500]]);
    expect(normalizePlan(JSON.stringify({ monthlyCents: -5, months: { "2027-13": 4, "2027-05": 0 } }))).toEqual({ ...EMPTY_PLAN, mode: "brut", months: { "2027-05": 0 } });
  });
});

describe("janvier, dividendes et années", () => {
  it("en décembre, le plan part de janvier ; avant la prochaine saison, rien n'est payé sans demande", () => {
    expect([defaultStart("2026-12-25"), defaultStart("2027-03-02")]).toEqual(["2027-01", "2027-03"]);
    const r = salaryPlan(trio(), { ...EMPTY_PLAN, monthlyCents: 100_000 }, [], 500_000, 0, "2027-01");
    expect(r.blocks[0].season.source).toBe("cours");
    expect(r.blocks[0].months.map((m) => [m.month, m.payCents, m.missingCents])).toEqual(["2027-01", "2027-02", "2027-03", "2027-04"].map((m) => [m, 0, 0]));
    const asked = salaryPlan(trio(), { ...EMPTY_PLAN, months: { "2027-02": 800_000 } }, [], 500_000, 0, "2027-01");
    expect(asked.blocks[0].months[1]).toMatchObject({ payCents: 500_000, missingCents: 300_000 });
  });
  it("un dividende prend ce qui reste après tous les salaires, moins l'impôt de la compagnie", () => {
    const plan = { ...EMPTY_PLAN, monthlyCents: 100_000, dividends: { "2027-12": 3_000_000 } };
    const raw = salaryPlan(trio(), plan, [], 0, 200_000);
    const free = dividendPlan(raw, plan, 200_000);
    expect(free.list.map((d) => d.month)).toEqual(["2027-12", "2028-10"]);
    expect(free.list[0].payCents).toBe(3_000_000);
    expect(free.result.leftCents).toBe(raw.leftCents - 3_000_000);
    expect(free.result.blocks.flatMap((b) => b.months).every((m) => m.bankCents >= 200_000)).toBe(true);
    const taxed = dividendPlan(raw, { ...plan, companyTax: 0.2 }, 200_000);
    expect(taxed.list[0].costCents).toBe(3_750_000);
    const greedy = { ...plan, dividends: { "2027-12": 90_000_000, "2028-10": 90_000_000 } };
    const g = dividendPlan(raw, greedy, 200_000);
    expect(g.list.every((d) => d.payCents === d.maxCents && d.missingCents > 0)).toBe(true);
    expect(g.result.leftCents).toBeGreaterThanOrEqual(200_000);
    const auto = dividendPlan(salaryPlan(trio(), EMPTY_PLAN, [], 0, 0), EMPTY_PLAN, 0);
    expect(auto.list[1].maxCents).toBeLessThan(5_000);
    expect(byYear(raw, free.list)).toEqual([{ year: "2027", salaryCents: 800_000, dividendCents: 3_000_000 }, { year: "2028", salaryCents: 1_000_000, dividendCents: 0 }]);
  });
});

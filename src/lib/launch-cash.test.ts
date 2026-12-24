import { describe, expect, it } from "vitest";

import { cashMonths, DEFAULT_CASH, familyPlan, normalizeCash, paymentsFor, payPlan, payrollAccount, planFees, presaleShare, signupPace, startOfPeriod, type CashInput } from "@/lib/launch-cash";

const post = (key: string, cents: number) => ({ key, label: key, cents, replacesCents: 0, missing: [], section: "projets" as const });
const input = (over: Partial<CashInput> = {}): CashInput => ({
  m: { revenueCents: 1_000_003, costCents: 500_000, taxOutCents: 0, posts: [post("coachs", 200_000), post("trousse", 100_000), post("charges", 150_001), post("fidelite", 40_000)], catchUp: { totalCents: 60_000 } },
  campCents: 400_000,
  opensOn: "2027-02-01",
  startsOn: "2027-05-01",
  endsOn: "2027-08-31",
  settings: { ...DEFAULT_CASH, plan: { max: 4, feeCents: 1_575, share: 0.4 } },
  next: null,
  staffExtraCents: 10_000,
  seasonLabel: "Été 2027",
  ...over
});

describe("l'argent mois par mois", () => {
  it("quatre versements en février, un de moins chaque mois", () => {
    expect(["2027-02", "2027-03", "2027-04", "2027-05"].map((x) => paymentsFor(x, "2027-05-01", 4))).toEqual([4, 3, 2, 1]);
    expect(familyPlan(67_500, 4, 1_575)).toMatchObject({ totalCents: 73_800, feesCents: 6_300 });
    expect(familyPlan(67_500, 4, 1_575).each.reduce((a, b) => a + b, 0)).toBe(73_800);
    expect(familyPlan(67_500, 1, 1_575).feesCents).toBe(0);
    expect(signupPace("2027-02-01", "2027-05-01").map((x) => x.share)).toEqual([0.4, 0.3, 0.2, 0.1]);
    // 100 filles, 40 % en versements : 16×4 + 12×3 + 8×2 = 116 versements.
    expect(planFees(100, { max: 4, feeCents: 1_575, share: 0.4 }, "2027-02-01", "2027-05-01")).toEqual({ cents: 182_700, payments: 116 });
    expect(planFees(100, { max: 4, feeCents: 1_575, share: null }, "2027-02-01", "2027-05-01").cents).toBe(0);
  });

  it("rien ne se perd : la somme des mois retombe sur le résultat de la saison", () => {
    const rows = cashMonths(input(), "2027-01", 12);
    const sum = (k: "inCents" | "outCents" | "teamCents") => rows.reduce((s, x) => s + x[k], 0);
    expect(sum("inCents")).toBe(1_000_003);
    expect(sum("outCents")).toBe(560_000);
    expect(sum("teamCents")).toBe(210_000);
    expect(rows.find((x) => x.month === "2027-07")!.season).toBe("Été 2027");
    expect(rows.find((x) => x.month === "2027-10")!.season).toBeNull();
    // Commencer plus tard garde ce qui est déjà rentré.
    expect(cashMonths(input(), "2027-05", 12).reduce((s, x) => s + x.inCents, 0)).toBe(1_000_003);
  });

  it("les camps coûtent et rapportent pendant les camps ; un acompte ramène l'argent plus tôt sans rien changer au total", () => {
    const at = (rows: ReturnType<typeof cashMonths>, k: string) => rows.find((x) => x.month === k)!;
    const late = cashMonths(input({ campTeamCents: 120_000 }), "2027-02", 12);
    expect(at(late, "2027-05").teamCents).toBeLessThan(at(late, "2027-07").teamCents);
    const early = cashMonths(input({ settings: { ...input().settings, campAhead: 0.5 } }), "2027-02", 12);
    expect(at(early, "2027-02").inCents).toBeGreaterThan(at(late, "2027-02").inCents);
    expect(early.reduce((s, x) => s + x.inCents, 0)).toBe(1_000_003);
    expect(payPlan([{ month: "2027-01", season: null, inCents: 0, outCents: 500, teamCents: 0 }], 0, 0, 0, "2027-01").hole).toEqual({ month: "2027-01", cents: 500 });
  });

  it("le salaire sûr ne vide jamais la compagnie, et l'argent gardé paie après la saison", () => {
    const months = [100, 0, 0, 0].map((x, i) => ({ month: `2027-0${i + 1}`, season: null, inCents: x * 100, outCents: 0, teamCents: 0 }));
    const p = payPlan(months, 0, 2_000, 2_500, "2027-01");
    expect(p.safeMonthlyCents).toBe(2_000);
    expect([p.shortIn, p.shortCents]).toEqual(["2027-04", 2_000]);
    expect(payPlan(months, 0, 2_000, 2_000, "2027-01")).toMatchObject({ shortIn: null, shortCents: 0 });
  });

  it("conseille d'attendre que l'argent rentre avant de commencer à se payer", () => {
    const months = [0, 0, 900, 0].map((x, i) => ({ month: `2027-0${i + 1}`, season: null, inCents: x, outCents: 0, teamCents: 0 }));
    const p = payPlan(months, 0, 0, 225, "2027-01");
    expect(p.safeMonthlyCents).toBe(0);
    expect(p.best).toEqual({ from: "2027-03", monthlyCents: 450, yearCents: 900 });
  });

  it("le compte des employés a toujours la paie du mois et sa marge", () => {
    const a = payrollAccount([{ month: "2027-04", teamCents: 0 }, { month: "2027-05", teamCents: 10_000 }, { month: "2027-06", teamCents: 20_000 }], 0.02, 5_000);
    expect(a).toMatchObject({ totalCents: 30_000, marginCents: 400, nextMissingCents: 5_400 });
    expect(a.rows.map((x) => x.transferCents)).toEqual([10_400, 20_000]);
    expect(payrollAccount([], 0.02, 0).nextMissingCents).toBeNull();
  });

  it("prévente de 70 % : le reste arrive après le début, et les factures tombent le mois où elles sont dues", () => {
    const pace = signupPace("2027-02-01", "2027-05-01", 0.875);
    expect(pace.map((x) => x.month)).toEqual(["2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]);
    expect(pace.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1);
    expect(pace.slice(0, 3).reduce((s, x) => s + x.share, 0)).toBeCloseTo(0.875);
    expect([presaleShare(0.7, 0.8), presaleShare(0.7, 0.6)]).toEqual([0.7 / 0.8, 1]);
    const rows = cashMonths(input({ before: 0.875, dues: [{ month: "2027-01", cents: 30_000 }, { month: "2027-06", cents: 40_000 }, { month: "2027-03", cents: -10_000 }] }), "2027-01", 12);
    expect(rows[0].outCents).toBe(30_000);
    expect(rows.reduce((s, x) => s + x.inCents - x.outCents, 0)).toBe(1_000_003 - 500_000 - 60_000);
    expect(payPlan(rows, 0, 0, 0, "2027-08").calendarYear).toMatchObject({ year: "2027", months: 5 });
  });

  it("lit le début d'une saison dans la phrase du contrat", () => {
    expect(startOfPeriod("25 mai au 18 septembre 2026", "2026-09-18")).toBe("2026-05-25");
    expect(startOfPeriod("1er octobre 2026 au 1er avril 2027", "2027-04-01")).toBe("2026-10-01");
    expect(startOfPeriod("Saison automne-hiver 2026", "2027-04-01")).toBeNull();
  });

  it("nettoie les réglages", () => {
    expect(normalizeCash(null)).toEqual(DEFAULT_CASH);
    expect(normalizeCash({ payFrom: "2027-13", plan: { max: 40, share: 4 }, payrollMargin: 9 })).toMatchObject({ payFrom: null, plan: { max: 4, share: 1 }, payrollMargin: 0.02 });
  });
});

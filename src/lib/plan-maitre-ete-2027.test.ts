import { describe, expect, it } from "vitest";

import {
  applyApprovedSummer,
  sheetGaps,
  BASELINE_PROGRAMS,
  computeProgram,
  computeSector,
  computeTotals,
  keptPrice,
  mergeLiveScenarios,
  pageSalary,
  payHypothesis,
  programDetail,
  taxesOf,
} from "@/lib/plan-maitre-ete-2027";
import { EMPTY_PLAN } from "@/lib/salary-18";
import { computeSalary, type SalaryInput } from "@/lib/salary-season";
import { computeLaunch, EMPTY_INPUTS } from "@/lib/launch-calculator";
import type { LaunchScenario } from "@/lib/launch-scenarios-repo";

function fakeScenario(name: string, over: Partial<LaunchScenario["inputs"]>): LaunchScenario {
  const inputs = { ...EMPTY_INPUTS, season: "Été 2027", ...over };
  const results = computeLaunch(inputs, "2026-12-27");
  return {
    id: `sc-${name}`,
    name,
    sourceKind: null,
    sourceId: null,
    projectKey: null,
    checks: {},
    startDate: "2027-05-01",
    inputs,
    results,
    verdict: results.verdict,
    margin70: results.margin70,
    createdAt: "2026-12-27",
    updatedAt: "2026-12-27",
  };
}

describe("plan maître Été 2027", () => {
  it("calcule des marges >= 50 % à 85 % de remplissage sur les 8 programmes de base", () => {
    const rows = BASELINE_PROGRAMS.map((p) => computeProgram(p, "18x1.25", 0.85, 0.3, false));
    const totals = computeTotals(rows, true, false, 10_000, 5_000);
    expect(totals.margin).toBeGreaterThanOrEqual(0.5);
    expect(totals.availableForSalary).toBe(totals.contribution - 15_000);
    // L'Académie Élite garde son format 1h25
    const elite = rows.find((r) => r.def.id === "academie")!;
    expect(elite.sessionsLabel).toBe("18 × 1h25");
  });

  it("le plan approuvé passe devant une fiche pas à jour, et le sélecteur de tarif gagne", () => {
    const { programs } = mergeLiveScenarios([
      fakeScenario("Pré-académie Rosemère", { priceCents: 80000, capacity: 32, sessions: 18, hoursPerSession: 2, fieldMode: "hourly", fieldHourlyCents: 20000 }),
      fakeScenario("Pré-académie St-Jérôme", { priceCents: 67500, capacity: 24, sessions: 18, hoursPerSession: 1.25, fieldMode: "hourly", fieldHourlyCents: 20000 })
    ]);
    const ok = applyApprovedSummer(programs);
    const get = (id: string, l = ok) => l.find((p) => p.id === id)!;
    expect(get("rosemere")).toMatchObject({ cap: 48, blocks: 2, fieldRate: 110, price: 675, scenarioId: "sc-Pré-académie Rosemère" });
    expect(get("st-jerome")).toMatchObject({ cap: 48, blocks: 2, fieldRate: 138.8 });
    expect(computeProgram(get("rosemere"), "18x1.25", 0.85, 0.3, false).ratio).toBe(8);
    expect(computeProgram(get("academie"), "18x1.25", 0.85, 0.3, false).ratio).toBe(10);
    expect(get("vendredi")).toMatchObject({ fieldRate: 50, fixedDurH: 1.25 });
    expect(get("st-jerome", applyApprovedSummer(programs, "85")).fieldRate).toBe(85);
    for (const p of ok) {
      expect(p.price).toBeLessThanOrEqual(675);
      expect(Math.min(...p.coachRates)).toBeGreaterThanOrEqual(25);
    }
    expect(sheetGaps(programs).map((g) => g.id)).toEqual(["st-jerome", "rosemere"]);
  });

  it("synchronise les fiches réelles sans double comptage de trousse et respecte jpLed", () => {
    const scRosemere = fakeScenario("Pré-académie Rosemère", {
      priceCents: 67500,
      capacity: 32,
      hoursPerSession: 1.25,
      fieldMode: "hourly",
      fieldHourlyCents: 4200,
      includedItems: [
        { label: "Trousse", for: "inscrite", costCents: 2500, optionPriceCents: null, optionShare: 0 },
        { label: "Kit remis à chaque inscrite", for: "inscrite", costCents: 2000, optionPriceCents: null, optionShare: 0 },
      ],
    });
    const scBoys = fakeScenario("Projet Garçons", {
      priceCents: 25000,
      capacity: 20,
      months: 3,
      jpLed: true,
    });
    const { programs, extraScenarios, syncedCount } = mergeLiveScenarios([scRosemere, scBoys]);
    expect(syncedCount).toBe(1);
    const rose = programs.find((p) => p.id === "rosemere")!;
    expect(rose.syncedFromDb).toBe(true);
    expect(rose.fieldRate).toBe(42);
    expect(rose.kit).toBe(45);
    expect(extraScenarios).toHaveLength(1);
    expect(extraScenarios[0].jpLed).toBe(true);
  });

  it("compte les heures de la fiche une seule fois (deux blocs, camp au format programme)", () => {
    const { programs } = mergeLiveScenarios([
      fakeScenario("Pré-académie Rosemère", { priceCents: 67500, capacity: 32, sessions: 18, hoursPerSession: 2.5, fieldMode: "hourly", fieldHourlyCents: 5000 }),
      fakeScenario("Camp de jour", { priceCents: 24900, capacity: 288, sessions: 30, hoursPerSession: 3, weeks: 8, fieldMode: "hourly", fieldHourlyCents: 2500 }),
    ]);
    const cost = (id: string) => computeProgram(programs.find((p) => p.id === id)!, "18x1.25", 0.7, 0, false);
    expect(cost("rosemere").fieldCost).toBe(18 * 2.5 * 50);
    expect(cost("rosemere").sessionsLabel).toBe("18 × 1h15");
    expect(cost("camp").fieldCost).toBe(30 * 3 * 25);
  });

  it("le marché ne compte que les clubs du relevé, dans le rayon choisi", () => {
    const club = (name: string, lat: number, girls: number) => ({ name, lat, lng: -73.63, girls, counted: true, note: null });
    const clubs = [club("Proche", 45.71, 200), club("Moyen", 45.83, 400), club("Loin", 46.3, 900)];
    expect(computeSector("terrebonne", "10", "5", clubs).rows.map((r) => r.name)).toEqual(["Proche"]);
    expect(computeSector("terrebonne", "15", "5", clubs)).toMatchObject({ totalGirls: 600, expectedPlayers: 30, note: null });
    expect(computeSector("terrebonne", "25", "5", []).totalGirls).toBe(0);
  });

  it("le détail d'un programme arrive toujours à son profit", () => {
    for (const p of BASELINE_PROGRAMS) for (const grant of [false, true]) {
      const r = computeProgram(p, "18x1.25", 0.85, 0.3, grant);
      expect(programDetail(r, grant).reduce((n, l) => n + l.amount, 0)).toBeCloseTo(r.profit, 6);
    }
  });

  it("les taxes ne sont jamais dans les ventes : en plus, on perçoit ; comprises, le prix gardé baisse", () => {
    const sum = (mode: "ajoutees" | "comprises", exempt: boolean) => {
      const rows = BASELINE_PROGRAMS.map((p) => computeProgram(keptPrice(p, mode, exempt), "18x1.25", 1, 0, false));
      return { sales: rows.reduce((n, r) => n + r.netRev, 0), tax: taxesOf(rows, exempt).total };
    };
    const plus = sum("ajoutees", false);
    const within = sum("comprises", false);
    expect(plus.tax).toBeCloseTo(plus.sales * 0.14975, 4);
    expect(within.sales + within.tax).toBeCloseTo(plus.sales, 4);
    expect(sum("ajoutees", true)).toMatchObject({ sales: plus.sales });
    expect(sum("ajoutees", true).tax).toBeLessThan(plus.tax);
  });

  it("la paie suit les programmes activés : les autres comptent pour zéro", () => {
    const programs = BASELINE_PROGRAMS.map((p) => ({ ...p, scenarioId: p.id }));
    const rows = programs.filter((p) => p.group === "core").map((p) => computeProgram(p, "18x1.25", 1, 0.3, false));
    const h = payHypothesis(programs, rows, 1);
    expect([h.programs.rosemere, h.programs.camp]).toEqual([1, 0]);
  });

  it("la paie de l'été ne dépasse jamais ce que la page laisse, factures d'avant enlevées", () => {
    const input: SalaryInput = { today: "2026-12-27", labels: ["Été 2027", "Hiver 2027-2028", "Été 2028"], packs: [], past: {}, dues: [{ month: "2027-01", cents: 1_000_000 }], bank: { cents: 0, on: null }, reserveCents: null, plan: EMPTY_PLAN };
    const p = pageSalary(input, EMPTY_PLAN, { netRev: 100_000, fieldCost: 10_000, coachCost: 20_000, otherCost: 20_000, winterFixed: 0, winterShare: 0 }, 0.85);
    expect(p.winterSimulated).toBe(false);
    const summer = computeSalary(input, p.plan, p.hypothesis).result.blocks.find((b) => b.season.label === "Été 2027")!;
    expect([summer.season.source, summer.availableCents]).toEqual(["ecrit", 4_000_000]);
    expect(summer.payCents + summer.loadCents).toBeLessThanOrEqual(4_000_100);
    expect(summer.payCents).toBeGreaterThan(3_000_000);
  });
});

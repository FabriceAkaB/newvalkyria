import { describe, expect, it } from "vitest";

import {
  BASELINE_PROGRAMS,
  computeProgram,
  computeSector,
  computeTotals,
  mergeLiveScenarios,
} from "@/lib/plan-maitre-ete-2027";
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

  it("calcule le marché potentiel par rayon de déplacement (modèle succursales)", () => {
    const c15 = computeSector("terrebonne", "15", "3.5");
    const c20 = computeSector("terrebonne", "20", "3.5");
    expect(c15.activeRings).toHaveLength(2);
    expect(c20.activeRings).toHaveLength(4);
    expect(c20.expectedPlayers).toBeGreaterThan(c15.expectedPlayers);
  });
});

import { describe, expect, it } from "vitest";

import { computeLaunch, EMPTY_INPUTS, normalizeInputs, type LaunchInputs } from "@/lib/launch-calculator";
import { addBudgets, budgetProgram, marginOf } from "@/lib/program-budget";
import { partOf, partSeason, partTitle } from "@/lib/season-title";

const make = (id: string, over: Partial<LaunchInputs>) => {
  const inputs = normalizeInputs({ ...EMPTY_INPUTS, season: "Été 2027", priceCents: 72_500, capacity: 24, sessions: 17, hoursPerSession: 1.5, fieldHourlyCents: 5_000, coachCount: 0, coachLines: [4_000, 3_000, 2_500].map((hourlyCents) => ({ name: "", hours: null, hourlyCents })), ...over });
  return budgetProgram({ id, name: `Programme ( ${id} )`, inputs, results: computeLaunch(inputs) });
};
const a = make("a", {});
const b = make("b", { fieldHourlyCents: 15_000, equipmentCents: 10_000 });

describe("les budgets additionnés", () => {
  it("terrains et coachs s'ajoutent, avec les heures de chaque programme", () => {
    const rows = addBudgets([a, b], 0.75);
    const of = (k: string) => rows.find((r) => r.key === k)!;
    expect(of("terrain")).toMatchObject({ cents: 25.5 * 5_000 + 25.5 * 15_000, missing: 0 });
    expect(of("terrain").parts.map((p) => p.detail)).toEqual(["25,5 h à 50 $", "25,5 h à 150 $"]);
    expect(of("coachs").cents).toBe(2 * 25.5 * 9_500);
    expect(of("coachs").parts[0].detail).toBe("3 coachs, 76,5 h en tout");
    expect(of("materiel")).toMatchObject({ cents: 10_000, parts: [{ id: "b" }] });
    expect(a.name).toBe("Programme (a)");
  });
  it("une trousse de saison à moitié chiffrée ne cache pas celle, plus chère, de la fiche", () => {
    const own = make("t", { includedItems: [{ for: "inscrite", label: "Trousse", costCents: 11_700, optionShare: 0, optionPriceCents: null }] as LaunchInputs["includedItems"] });
    expect(marginOf(own, 0.7, 2_400).leftCents).toBe(marginOf(own, 0.7, 11_700).leftCents);
    expect(marginOf(own, 0.7, 15_000).leftCents).toBeLessThan(marginOf(own, 0.7, 2_400).leftCents);
  });
  it("un coût pas écrit reste à remplir, jamais zéro ; zéro confirmé compte pour zéro", () => {
    const empty = make("c", { fieldHourlyCents: 0, coachLines: [] });
    expect([empty.field, empty.coaches, marginOf(empty, 0.7, 0).margin]).toEqual([null, null, null]);
    expect(addBudgets([a, empty], 0.7).slice(0, 2).map((r) => r.missing)).toEqual([1, 1]);
    expect(make("d", { fieldHourlyCents: 0, zeroOk: ["field"] }).field?.cents).toBe(0);
  });
  it("la règle de 50 % : elle passe à 50 $ l'heure, pas à 150 $ ; la trousse compte", () => {
    const three = { ...a, capacity: 18 };
    // 18 filles à 725 $, 17 séances, 3 coachs, terrain à 50 $.
    const m = marginOf(three, 1, 13_500);
    expect([m.signups, m.salesCents, m.ok]).toEqual([18, 18 * 72_500, true]);
    expect(m.margin!).toBeGreaterThan(0.5);
    expect(marginOf(b, 0.75, 13_500).ok).toBe(false);
    expect(marginOf(three, 1, 0).leftCents - m.leftCents).toBe(18 * 13_500);
    expect(marginOf({ ...a, kind: "camp" }, 0.75, 13_500).leftCents).toBe(marginOf(a, 0.75, 0).leftCents);
  });
  it("le ratio des coachs : 40 places avec 3 coachs ne passent jamais au vert", () => {
    const big = make("e", { capacity: 40 });
    expect([a.covers, big.covers, marginOf(big, 1, 0).short, marginOf(big, 1, 0).ok]).toEqual([18, 18, 22, false]);
    const inputs = (over: Partial<LaunchInputs>) => normalizeInputs({ ...EMPTY_INPUTS, capacity: 40, priceCents: 67_500, sessions: 20, hoursPerSession: 2.5, coachCount: 0, coachLines: [4_000, 3_000, 2_500].map((hourlyCents) => ({ name: "", hours: null, hourlyCents })), ...over });
    // L'Académie : deux blocs de suite, 3 coachs pour 20 à chaque bloc.
    expect(budgetProgram({ id: "x", name: "Académie", inputs: inputs({}), results: computeLaunch(inputs({})) }).covers).toBe(40);
  });
  it("la trousse de la saison remplace les articles des fiches, jamais les deux", () => {
    const kit = { ...a, perSignupCents: 2_000 };
    expect(addBudgets([kit], 1).some((r) => r.key === "inclus")).toBe(true);
    expect(addBudgets([kit], 1, ["inclus"]).some((r) => r.key === "inclus")).toBe(false);
    expect(marginOf(kit, 1, 13_500).leftCents).toBe(marginOf(a, 1, 13_500).leftCents);
  });
  it("les sous-sections d'une année", () => {
    expect([partTitle("automne", 2027), partSeason("automne", 2027), partSeason("ete", 2028)]).toEqual(["Automne 2027", "Hiver 2027-2028", "Été 2028"]);
    expect([partOf("Hiver 2027-2028"), partOf("Été 2027"), partOf("Printemps 2027")]).toEqual([{ year: 2027, part: "automne" }, { year: 2027, part: "ete" }, null]);
  });
});

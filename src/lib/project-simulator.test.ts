import { describe, expect, it } from "vitest";
import { EMPTY_INPUTS, computeLaunch, normalizeInputs } from "@/lib/launch-calculator";
import { formOf, hiddenCosts, inputsOf, officerVerdict, type SimForm } from "@/lib/project-simulator";

const base = normalizeInputs(EMPTY_INPUTS);
const form: SimForm = { ...formOf("Académie", base), season: "Été 2027", priceCents: 67_500, players: 40, sessions: 20, hours: 1.5, fieldHourlyCents: 3_300, coaches: [{ name: "", hourlyCents: 4_000, hours: null }, { name: "", hourlyCents: 3_000, hours: null }], kitCents: 4_000 };
const run = (f: Partial<SimForm>) => computeLaunch(inputsOf({ ...form, ...f }, base, true), "2026-12-24");

describe("simulateur de projet", () => {
  it("valide à 50 % de marge, et dit quoi faire en dessous", () => {
    expect(officerVerdict(run({})).ok).toBe(true);
    const low = run({ priceCents: 25_000 });
    const v = officerVerdict(low);
    expect(v.ok).toBe(false);
    expect(v.fixes.length).toBeGreaterThan(0);
    // Chaque façon suffit vraiment : prix conseillé, puis coûts coupés.
    expect(officerVerdict(run({ priceCents: Math.ceil(low.goPriceCents! / 100) * 100 })).ok).toBe(true);
    const pub = officerVerdict(run({ marketingCents: 1_000_000 }));
    const cut = Number(pub.fixes.find((x) => x.startsWith("Couper"))!.replace(/\D/g, "")) * 100;
    expect(officerVerdict(run({ marketingCents: 1_000_000 - cut })).ok).toBe(true);
    expect(officerVerdict(run({ marketingCents: 1_000_000 - cut + 20_000 })).ok).toBe(false);
  });
  it("sans prix, sans places ou sans coût : aucune réponse inventée", () => {
    expect(officerVerdict(run({ priceCents: 0 })).ok).toBeNull();
    expect(officerVerdict(run({ players: 0 })).ok).toBeNull();
    expect(officerVerdict(run({ fieldHourlyCents: 0, coaches: [], kitCents: 0 })).ok).toBeNull();
  });
  it("ne perd rien de la fiche détaillée, et se relit pareil", () => {
    const full = normalizeInputs({ ...base, location: "Rosemère", days: [2], includedItems: [{ label: "Ballon", for: "inscrite", costCents: 1_500, optionPriceCents: null, optionShare: 0 }], costLines: [{ label: "Minibus", cents: 9_000, per: "seance" }] });
    const out = inputsOf(form, full, false);
    expect([out.location, out.days, out.developing]).toEqual(["Rosemère", [2], false]);
    expect(hiddenCosts(out)).toHaveLength(2);
    expect(formOf("Académie", out)).toEqual(form);
    expect(inputsOf(formOf("Académie", out), out, false)).toEqual(out);
  });
  it("un camp compte ses semaines", () => {
    const i = inputsOf({ ...form, format: "camp", weeks: 8, perWeek: 60 }, base, true);
    expect([i.capacity, i.sessions]).toEqual([480, 40]);
  });
});

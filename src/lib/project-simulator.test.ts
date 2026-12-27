import { describe, expect, it } from "vitest";
import { calculatorInputsSchema } from "@/lib/launch-inputs-schema";
import { EMPTY_INPUTS, computeLaunch, monthlyCents, normalizeInputs, type LaunchInputs } from "@/lib/launch-calculator";
import { doubleKit, formOf, hiddenCosts, inputsOf, ledByJp, mergeKits, officerVerdict, perGirl, switchFormat, type SimForm } from "@/lib/project-simulator";

const base = normalizeInputs(EMPTY_INPUTS);
const form: SimForm = { ...formOf("Académie", base), season: "Été 2027", priceCents: 67_500, players: 40, sessions: 20, hours: 1.5, fieldHourlyCents: 3_300, coaches: [{ name: "", hourlyCents: 4_000, hours: null }, { name: "", hourlyCents: 3_000, hours: null }], items: [{ label: "Trousse", for: "inscrite", costCents: 4_000 }] };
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
    expect(officerVerdict(run({ fieldHourlyCents: 0, coaches: [], items: [] })).ok).toBeNull();
  });
  it("ne perd rien de la fiche détaillée, et se relit pareil", () => {
    const full = normalizeInputs({ ...base, location: "Rosemère", days: [2], includedItems: [{ label: "Ballon", for: "inscrite", costCents: 1_500, optionPriceCents: null, optionShare: 0 }], costLines: [{ label: "Minibus", cents: 9_000, per: "seance" }] });
    const out = inputsOf(form, full, false);
    expect(out.developing).toBe(false);
    expect(hiddenCosts(out)).toEqual(["Minibus (90 $ par séance)"]);
    expect(out.includedItems).toHaveLength(1);
    const back = formOf("Académie", inputsOf(formOf("Académie", full), full, true));
    expect([back.items, back.location, back.days]).toEqual([[{ label: "Ballon", for: "inscrite", costCents: 1_500 }], "Rosemère", [2]]);
    expect(inputsOf(formOf("Académie", out), out, false)).toEqual(out);
  });
  it("un camp compte ses semaines", () => {
    const i = inputsOf({ ...form, format: "camp", weeks: 8, perWeek: 60 }, base, true);
    expect([i.capacity, i.sessions]).toEqual([480, 40]);
    const four = inputsOf({ ...form, format: "camp", weeks: 3, perWeek: 20, daysPerWeek: 4, hours: 7 }, base, true);
    expect([four.capacity, four.sessions, four.hoursPerSession]).toEqual([60, 12, 7]);
  });

  // Des fiches comme celles déjà enregistrées, avec des montants inventés.
  const olds: [string, Partial<LaunchInputs>][] = [
    ["kit et trousse", { capacity: 32, sessions: 18, hoursPerSession: 2.5, priceCents: 60_000, coachLines: [{ name: "", hours: null, hourlyCents: 3_000 }], fieldHourlyCents: 4_000, includedItems: [{ label: "Kit remis à chaque inscrite", for: "inscrite", costCents: 2_000, optionPriceCents: null, optionShare: 0 }, { label: "Trousse", for: "inscrite", costCents: 1_500, optionPriceCents: null, optionShare: 0 }] }],
    ["accueil et option payante", { capacity: 40, sessions: 18, hoursPerSession: 2, priceCents: 60_000, newShare: 0.4, coachLines: [{ name: "", hours: 20, hourlyCents: 4_000 }], fieldHours: 50, fieldHourlyCents: 5_000, includedItems: [{ label: "Ballon", for: "inscrite", costCents: 900, optionPriceCents: 2_500, optionShare: 0.3 }, { label: "Uniforme", for: "nouvelle", costCents: 4_000, optionPriceCents: null, optionShare: 0 }, { label: "Sac", for: "inscrite", costCents: null, optionPriceCents: null, optionShare: 0 }] }],
    ["donné par JP", { capacity: 24, sessions: 14, hoursPerSession: 2.5, priceCents: 90_000, fieldHourlyCents: 6_000, coachLines: [{ name: "JP", hours: null, hourlyCents: 0 }] }],
    ["camp", { format: "camp", weeks: 6, perWeek: 48, daysPerWeek: 4, hoursPerSession: 3, priceCents: 20_000, fieldHourlyCents: 5_000, weeksPerChild: 2, includedItems: [{ label: "Chandail", for: "enfant", costCents: 1_200, optionPriceCents: null, optionShare: 0 }] }]
  ];
  it.each(olds)("une fiche déjà enregistrée garde ses chiffres : %s", (_, raw) => {
    const i = normalizeInputs({ ...EMPTY_INPUTS, ...raw });
    const money = (x: LaunchInputs) => { const r = computeLaunch(x); return [r.margin70, r.scenarios, r.fixedLines, r.stripeCents, r.goPriceCents, r.unpricedItems]; };
    expect(money(inputsOf(formOf("x", i), i, i.developing))).toEqual(money(i));
  });
  it("la trousse : un seul total, et deux lignes fusionnées ne changent aucun montant", () => {
    const items = formOf("x", normalizeInputs({ ...EMPTY_INPUTS, ...olds[0][1] })).items;
    expect(perGirl(items).each).toBe(3_500);
    expect(doubleKit(items)).toHaveLength(2);
    const one = mergeKits(items);
    expect(one).toEqual([{ label: "Trousse", for: "inscrite", costCents: 3_500 }]);
    expect([doubleKit(one), mergeKits(one)]).toEqual([null, one]);
    expect(perGirl([{ label: "Chandail", for: "enfant", costCents: 1_200 }], 2).each).toBe(600);
  });
  it("un programme passé en camp garde ses places, ses heures et sa marge", () => {
    const p = { ...form, sessions: 30, players: 288, hours: 3, priceCents: 24_900 };
    const camp = switchFormat(p, "camp");
    expect([camp.weeks, camp.daysPerWeek, camp.perWeek]).toEqual([6, 5, 48]);
    expect(computeLaunch(inputsOf(camp, base, true)).scenarios).toEqual(computeLaunch(inputsOf(p, base, true)).scenarios);
    const clinic = switchFormat({ ...form, sessions: 10, players: 96 }, "camp");
    expect([clinic.weeks, clinic.perWeek]).toEqual([2, 48]);
    expect(switchFormat(camp, "program")).toMatchObject({ sessions: 30, players: 288, priceCents: 24_900 });
  });
  it("donné par JP : 0 $ d'éducateur, plus rien à compléter, et on peut revenir en arrière", () => {
    const jp = inputsOf({ ...form, jpLed: true }, base, true);
    const r = computeLaunch(jp);
    expect(r.fixedLines.find((l) => l.key === "coaches")!.cents).toBe(0);
    expect(r.gaps).not.toContain("coaches");
    expect(officerVerdict(r).missing).not.toContain("les coachs");
    expect(computeLaunch(inputsOf({ ...form, coaches: [] }, base, true)).gaps).toContain("coaches");
    expect(ledByJp(jp)).toBe(true);
    expect(ledByJp(normalizeInputs({ ...EMPTY_INPUTS, coachLines: [{ name: "JP", hours: null, hourlyCents: 0 }, { name: "Noura", hours: null, hourlyCents: 3_000 }] }))).toBe(false);
    const off = inputsOf({ ...formOf("x", jp), jpLed: false }, jp, true);
    expect([off.zeroOk, computeLaunch(off).gaps.includes("coaches")]).toEqual([[], true]);
  });
  it("au mois : prix × mois × places, et Stripe prend ses frais fixes chaque mois", () => {
    const f: SimForm = { ...form, format: "mensuel", priceCents: 12_000, months: 5, players: 10, perMonth: 4 };
    const i = inputsOf(f, base, true);
    expect([i.format, i.priceCents, i.sessions, i.paymentsPerFamily, monthlyCents(i)]).toEqual(["program", 60_000, 20, 5, 12_000]);
    const r = computeLaunch(i);
    expect(r.scenarios.find((s) => s.key === "pessimistic")!.revenueCents).toBe(7 * 60_000);
    expect(r.stripeCents).toBe(Math.round(60_000 * 0.029 + 5 * 30));
    expect(formOf("x", i)).toMatchObject({ format: "mensuel", priceCents: 12_000, months: 5, perMonth: 4 });
    // Le conseil de prix se dit par mois.
    const low = computeLaunch(inputsOf({ ...f, priceCents: 3_000 }, base, true));
    expect(officerVerdict(low, 5).fixes[0]).toMatch(/par mois$/);
    const odd = switchFormat({ ...form, sessions: 14 }, "mensuel");
    expect(inputsOf(odd, base, true).sessions).toBe(14);
    const back = inputsOf(switchFormat(formOf("x", i), "program"), i, true);
    expect([back.priceCents, back.months, back.paymentsPerFamily, back.sessions]).toEqual([60_000, 0, 1, 20]);
    expect(calculatorInputsSchema.parse(JSON.parse(JSON.stringify(i)))).toMatchObject({ months: 5, jpLed: false });
  });
});

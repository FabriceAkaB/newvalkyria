import { describe, expect, it } from "vitest";

import { bookMoney, cancelAlert, closeBook, createBook, DEFAULT_METHOD, gateOf, learnedFrom, nextStep, normalizeBook, normalizeMethod, openBook, putItem, repeats, reserved, setFields, stepFacts, type VenueBook } from "@/lib/venue-launch";
import { cityIn, familiesAround, groupVenues } from "@/lib/venue-launch-facts";

const T = "2026-12-24";
const M = DEFAULT_METHOD;
const camp = (x: object = {}): VenueBook => ({ ...createBook({ id: "a", name: "Parc A", city: "Blainville", program: "camp" }, M, T), ...x });
const fam = (id: string, kids: number, state = "reservee", weeks = 1) => ({ id, parent: `Parent ${id}`, email: null, kids, weeks, state: state as any, on: T });
const allMust = Object.fromEntries(M.steps.filter((s) => s.must).map((s) => [s.key, { done: true, skip: false, on: T, note: "" }]));

describe("règle numéro un : pas de lieu sans assez de familles", () => {
  it("un nouveau camp part avec les estimations ; un autre programme attend le chiffre de JP", () => {
    expect([camp().breakEven, camp().targetPresent, camp().required]).toEqual([17, 20, 25]);
    const soccer = createBook({ id: "b", name: "Gym B", city: "", program: "soccer" }, M, T);
    expect([soccer.required, gateOf(soccer, M).key]).toEqual([null, "seuil"]);
  });
  it("une famille intéressée ne compte pas, une réservée oui", () => {
    const b = camp({ families: [fam("1", 24), fam("2", 5, "interessee"), fam("3", 9, "non")] });
    expect(gateOf(b, M)).toMatchObject({ key: "pas-encore", reached: 24, missing: 1 });
    expect(gateOf({ ...b, families: [...b.families, fam("4", 1)] }, M)).toMatchObject({ key: "on-ouvre", ready: false });
  });
  it("un camp de plusieurs semaines compte la moyenne par semaine", () => {
    // 10 enfants 4 semaines + 5 enfants 2 semaines = 50 semaines d'enfant sur 8 semaines offertes.
    expect(reserved(camp({ weeks: 8, families: [fam("1", 10, "reservee", 4), fam("2", 5, "reservee", 2)] }))).toBe(6);
    // Jamais plus de semaines que le camp n'en offre.
    expect(reserved(camp({ weeks: 2, families: [fam("1", 10, "reservee", 9)] }))).toBe(10);
  });
  it("refuse d'ouvrir sans les familles, sans les étapes obligatoires ou dans le futur", () => {
    expect(() => openBook(camp({ steps: allMust }), M, T, T)).toThrow("Il manque 25 réservations");
    const full = camp({ families: [fam("1", 25)] });
    expect(() => openBook(full, M, T, T)).toThrow("Il reste à faire");
    expect(() => openBook({ ...full, steps: allMust }, M, "2027-06-28", T)).toThrow("une fois qu'il a eu lieu");
    expect(openBook({ ...full, steps: allMust }, M, T, T)).toMatchObject({ state: "ouvert", openedOn: T, reachedAtOpening: 25 });
  });
  it("changer un champ n'ouvre jamais un lieu", () => {
    expect(setFields(camp(), { openedOn: T, state: "ouvert" } as any, T)).toMatchObject({ state: "prepare", openedOn: null });
  });
  it("prévient avant la date pour annuler sans frais, jusqu'à ce qu'il y ait assez de familles", () => {
    expect(cancelAlert(camp({ cancelBy: "2027-01-08" }), M, T)).toBeNull();
    expect(cancelAlert(camp({ cancelBy: "2027-01-07" }), M, T)).toMatchObject({ late: false, days: 14 });
    expect(cancelAlert(camp({ cancelBy: T }), M, T)?.text).toContain("Dernier jour");
    expect(cancelAlert(camp({ cancelBy: "2026-12-20" }), M, T)?.late).toBe(true);
    expect(cancelAlert(camp({ cancelBy: T, families: [fam("1", 25)] }), M, T)).toBeNull();
  });
});

describe("le livre garde tout", () => {
  it("la même note envoyée deux fois n'est écrite qu'une fois", () => {
    const once = putItem(camp(), "log", { id: "n1", on: T, kind: "appel", text: "Appel à la ville" }, T);
    expect(putItem(once, "log", { id: "n1", on: T, kind: "appel", text: "Appel à la ville" }, T).log).toHaveLength(1);
    expect(() => putItem(once, "log", { id: "n2", text: "  " }, T)).toThrow();
  });
  it("fermer exige une raison et ne perd rien", () => {
    const b = putItem(camp(), "log", { id: "n1", on: T, kind: "note", text: "x" }, T);
    expect(() => closeBook(b, " ", T)).toThrow();
    expect(closeBook(b, "Terrain trop cher", T)).toMatchObject({ state: "abandonne", closedWhy: "Terrain trop cher", log: [{ id: "n1" }] });
  });
  it("un livre relu est identique, et des données abîmées ne plantent pas", () => {
    const b = putItem(camp({ families: [fam("1", 3)] }), "costs", { id: "c", label: "Terrain", plannedCents: 100000, actualCents: 0 }, T);
    expect(normalizeBook(JSON.parse(JSON.stringify(b)), T)).toEqual(b);
    expect(normalizeBook({ id: "z", name: "Z", families: [null, 4, {}], steps: { "a b": 1 }, log: "x" }, T)).toMatchObject({ families: [], steps: {}, log: [] });
  });
  it("montre l'argent avancé avant l'ouverture, et ce qui n'est pas chiffré", () => {
    const costs = [{ id: "1", label: "Dépôt", plannedCents: null, actualCents: 5000, paidOn: T }, { id: "2", label: "Coachs", plannedCents: 9000, actualCents: 9000, paidOn: "2027-07-01" }, { id: "3", label: "Assurance", plannedCents: null, actualCents: null, paidOn: null }];
    expect(bookMoney({ costs, openedOn: "2027-06-28", revenueCents: 20000 })).toEqual({ plannedCents: 9000, actualCents: 14000, unknown: ["Assurance"], advancedCents: 5000, leftCents: 6000 });
    expect(bookMoney({ costs: [costs[2]], openedOn: null, revenueCents: 20000 }).leftCents).toBeNull();
  });
});

describe("la méthode se nourrit des livres", () => {
  const done = (id: string, x: object = {}) => camp({ id, name: `Lieu ${id}`, state: "ouvert", openedOn: "2027-06-28", present: 22, withoutJp: true, costs: [{ id: "c", label: "Terrain", plannedCents: 10000, actualCents: 11000, paidOn: null }], ...x });
  it("une leçon va dans les autres livres, sauf si JP la garde dans le sien", () => {
    const b = putItem(putItem(camp(), "lessons", { id: "l1", kind: "eviter", text: "Signer avant", step: "ecrit" }, T), "lessons", { id: "l2", kind: "garder", text: "Privé", inMethod: false }, T);
    expect(learnedFrom([b]).map((l) => [l.id, l.book])).toEqual([["l1", "Parc A"]]);
    expect(learnedFrom([b], "a")).toEqual([]);
  });
  it("calcule quand une étape se fait d'habitude, sans les lieux ouverts avant la méthode", () => {
    const mark = (on: string) => ({ steps: { ecrit: { done: true, skip: false, on, note: "" } } });
    const books = [done("1", mark("2027-05-29")), done("2", mark("2027-04-29")), done("3", { ...mark("2020-01-01"), legacy: true })];
    expect(stepFacts(books, "ecrit")).toEqual({ done: 3, skipped: 0, daysBefore: 45 });
  });
  it("ne dit que ça se répète qu'avec 2 bilans complets et réussis", () => {
    expect(repeats([done("1"), done("2", { legacy: true }), done("3", { withoutJp: null })])).toMatchObject({ key: "trop-tot", complete: 1 });
    expect(repeats([done("1"), done("2")]).key).toBe("oui");
    const r = repeats([done("1"), done("2", { present: 12 })]);
    expect([r.key, r.detail]).toEqual(["pas-encore", "Lieu 2 : à régler, assez d'enfants pour ne pas perdre."]);
  });
  it("la prochaine étape suit l'ordre des phases, et une étape retirée ne bloque plus", () => {
    const m = normalizeMethod({ ...M, steps: [...M.steps.map((s) => (s.key === "familles-secteur" ? { ...s, off: true } : s)), { key: "e-1", phase: "secteur", label: "Nouvelle", how: "", must: false, off: false }] });
    expect(nextStep(camp(), m)?.key).toBe("programme");
    expect(nextStep(camp({ steps: { programme: { done: true, skip: false, on: T, note: "" } } }), m)?.key).toBe("e-1");
    expect(normalizeMethod(null)).toBe(DEFAULT_METHOD);
  });
});

describe("ce que le site sait déjà", () => {
  it("réunit les séances et les contrats d'un même lieu, et trouve sa ville sans se tromper de rue", () => {
    const rental = { id: "r", venue: "École de la Voltige", address: "191, rue Saint-Eustache, Sainte-Thérèse", space: "", period: "", hours: 10, totalCents: 1000, hourlyCents: 100, taxIncluded: false };
    const list = groupVenues([{ date: "2026-10-14", location: "École de la Voltige – 191, rue Saint-Eustache, Sainte-Thérèse" }, { date: "2026-10-07", location: "École de la Voltige" }, { date: "2026-11-01", location: "Club des Recrues" }], [rental]);
    expect(list.map((v) => [v.name, v.city, v.sessions, v.firstOn, v.rentals.length])).toEqual([["École de la Voltige", "Sainte-Thérèse", 2, "2026-10-07", 1], ["Club des Recrues", "", 1, "2026-11-01", 0]]);
    expect(cityIn("Centre multisports de Rosemère")).toBe("Rosemère");
  });
  it("les familles du secteur : à la bonne distance, jamais le nom d'un enfant", () => {
    const f = (email: string, city: string) => ({ email, parent: `Parent ${email}`, phone: "", children: [{ key: "zoe", name: "Zoé Secrète", year: 2016, gender: "fille" as const, status: "inscrite" as const }], status: "inscrite" as const, seasons: [], lastAt: "", city, address: "1, rue X" });
    const list = familiesAround([f("a", "Blainville"), f("b", "Sainte-Thérèse"), f("c", "Sherbrooke"), f("d", "")], "Blainville", 10);
    expect(list.map((x) => [x.email, x.kids, x.years])).toEqual([["a", 1, [2016]], ["b", 1, [2016]]]);
    expect(JSON.stringify(list)).not.toMatch(/Secrète|rue X/);
  });
});

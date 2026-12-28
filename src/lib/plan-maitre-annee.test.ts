import { describe, expect, it } from "vitest";

import { ageCounts, pyramid } from "@/lib/age-pyramid";
import { computeLaunch, EMPTY_INPUTS } from "@/lib/launch-calculator";
import { planTemplates } from "@/lib/plan-maitre-modeles";
import { inputsOf } from "@/lib/project-simulator";
import { clashes, clock, peakCoaches, summerBoys, summerPerso, summerPersoFields, summerWeek, winterWeek, yearTable } from "@/lib/plan-maitre-annee";
import { MAX_COACHES, sideTotals, winterBudget, winterFields, winterPlan, winterRows } from "@/lib/plan-maitre-hiver-2027";
import { areaOf, FIELD_SIZES, perPlayer, summerFields } from "@/lib/venue-dimensions";

describe("plan maître Hiver 2027-2028", () => {
  it("sépare New Valkyria et les activités perso", () => {
    const w = winterPlan({ fill: 0.85, fixed: 14_500, keepReserve: false });
    expect(Math.round(w.pay.available)).toBe(47_222);
    expect(Math.round(w.persoGross)).toBe(16_768);
    expect(w.nv.every((r) => r.side === "nv")).toBe(true);
    expect(w.perso.map((r) => r.id)).toEqual(["garcons", "prives", "semi-prive", "cliniques"]);
    expect(Math.round(winterPlan({ fill: 1, fixed: 14_500 }).pay.available)).toBe(66_398);
  });
  it("garde 20 % de réserve chez New Valkyria", () => {
    const w = winterPlan({ fill: 0.85 });
    expect(w.pay.reserve).toBeCloseTo(w.pay.available * 0.2);
    expect(w.pay.gross + w.pay.reserve).toBeCloseTo(w.pay.available);
  });
  it("toutes les lignes du budget égalent les coûts des programmes", () => {
    for (const fill of [0.7, 0.85, 1]) for (const share of ["capacity", "split"] as const) {
      const rows = winterRows({ fill, share });
      const b = winterBudget(rows);
      for (const side of ["nv", "perso"] as const) expect(b[side].reduce((n, l) => n + l.amount, 0)).toBeCloseTo(sideTotals(rows.filter((r) => r.side === side)).cost, 6);
    }
  });
  it("retirer un programme garde le budget juste", () => {
    const w = winterPlan({ fill: 0.85, off: ["elite", "pre-f2", "garcons"] });
    const rows = [...w.nv, ...w.perso];
    const b = winterBudget(rows);
    expect(b.nv.reduce((n, l) => n + l.amount, 0)).toBeCloseTo(w.nvT.cost, 6);
    expect(b.perso.reduce((n, l) => n + l.amount, 0)).toBeCloseTo(w.persoT.cost, 6);
  });
  it("chaque programme des deux saisons remplit le simulateur", () => {
    const all = planTemplates();
    expect(all.filter((t) => t.season === "Hiver 2027-2028")).toHaveLength(9);
    expect(all.filter((t) => t.side === "perso")).toHaveLength(5);
    for (const t of all) {
      const i = inputsOf(t.form, EMPTY_INPUTS, true);
      expect(i.capacity, t.id).toBeGreaterThan(0);
      expect(i.priceCents, t.id).toBeGreaterThan(0);
      expect(i.sessions, t.id).toBeGreaterThan(0);
      expect(computeLaunch(i, "2026-12-27")).toBeTruthy();
    }
    const elite = inputsOf(all.find((t) => t.id === "elite")!.form, EMPTY_INPUTS, true);
    expect([elite.priceCents, elite.capacity, elite.sessions]).toEqual([105_000, 40, 38]);
  });
  it("fixe un maximum de coachs sur place", () => {
    expect(MAX_COACHES.find((c) => c.program === "Élite")?.max).toBe(3);
    expect(peakCoaches(winterWeek("A")).count).toBe(3);
  });
});

describe("année de JP", () => {
  const input = { summerAt: (f: number) => ({ revenue: 100_000 * f, cost: 50_000 * f, profit: 50_000 * f, available: 40_000 * f }), winterFixed: 0, winterShare: 0 };
  it("montre 70, 85 et 100 % et additionne les deux volets", () => {
    const t = yearTable(input);
    expect(t.map((c) => c.fill)).toEqual([0.7, 0.85, 1]);
    for (const c of t) {
      expect(c.gross).toBeCloseTo(c.nv + c.perso);
      expect(c.net).toBeCloseTo(c.gross * 0.72);
      expect(c.summerPerso).toBeGreaterThan(0);
      expect(c.perso).toBeCloseTo(c.summerPerso + c.winter.persoGross);
    }
    expect(t[2].gross).toBeGreaterThan(t[0].gross);
    expect(yearTable({ ...input, withSummerPerso: false })[1].summerPerso).toBe(0);
  });
  it("l'été perso, ce sont les 4 équipes de garçons du jeudi", () => {
    const rows = summerPerso(1);
    expect(rows.map((r) => r.id)).toEqual(["garcons-ete"]);
    expect([rows[0].side, rows[0].cap, rows[0].revenue, rows[0].venue]).toEqual(["perso", 48, 48 * 650, 45 * 110]);
    expect(summerBoys({ rate: "85" }).fieldRate).toBe(85);
    expect(summerBoys().coachRates.every((r) => r >= 25)).toBe(true);
    expect(sideTotals(summerPerso(0.85)).margin).toBeGreaterThan(0.5);
    const thu = summerWeek(true).filter((s) => s.side === "perso");
    expect(thu.map((s) => [s.day, clock(s.start), clock(s.end), s.coaches])).toEqual([[3, "18 h 00", "19 h 15", 3], [3, "19 h 15", "20 h 30", 3]]);
    expect(perPlayer(summerPersoFields(1)[0].fields[0])).toBeCloseTo(2030 / 24);
  });
  it("le calendrier commun n'a aucun conflit", () => {
    for (const w of [summerWeek(true), winterWeek("A"), winterWeek("B")]) expect(clashes(w)).toEqual([]);
    const s = summerWeek(false);
    const elite = s.find((x) => x.title === "Élite · bloc 1")!;
    expect([elite.day, clock(elite.start), clock(elite.end)]).toEqual([5, "17 h 00", "18 h 25"]);
    const fri = s.find((x) => x.day === 4 && x.start > 12 * 60)!;
    expect([clock(fri.start), fri.end - fri.start]).toEqual(["18 h 00", 90]);
    expect(clashes([...s, { ...elite, id: "x", side: "perso", place: "Ailleurs" }]).length).toBeGreaterThan(0);
  });
});

describe("terrains et pyramide", () => {
  it("calcule l'espace par joueuse et garde le terrain inconnu", () => {
    expect(areaOf(FIELD_SIZES.cmr)).toBe(2030);
    const g = summerFields([{ def: { id: "rosemere", name: "R", cap: 48, blocks: 2, coachRates: [35, 25, 25], kind: "season" }, players: 48 }, { def: { id: "lsl", name: "L", cap: 32, blocks: 2, coachRates: [35, 25], kind: "season" }, players: 20 }]);
    expect(perPlayer(g[0].fields[0])).toBeCloseTo(2030 / 24);
    expect(g[1].fields[0].name).toBe("Terrain inconnu");
    expect(winterFields(winterRows({ fill: 1 }), 1)[0].fields).toHaveLength(3);
  });
  it("ne rend que des totaux par année", () => {
    const c = ageCounts("Saison", [{ id: "a", player_dob: "2018-04-01", category_label: null }, { id: "b", player_dob: "2015-01-01", category_label: null }, { id: "c", player_dob: null, category_label: null }], 2026);
    expect(c).toEqual({ season: "Saison", total: 3, unknown: 1, years: { 2015: 1, 2018: 1 } });
    const p = pyramid(c);
    expect([p.summer, p.winter, p.recruits, p.toFind, p.toFindMax]).toEqual([136, 112, 1, 39, 49]);
  });
});

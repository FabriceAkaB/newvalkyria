import { describe, expect, it } from "vitest";

import { offOf, prelimSummary, prelimWeek } from "@/lib/calendrier-preliminaire";
import { fillForGoal, persoAt, persoSlots, PLAN_ID, type PersoPlan } from "@/lib/perso-plan";
import { yearAt, yearTable } from "@/lib/plan-maitre-annee";

// Chiffres inventés : les vrais vivent en base.
const plan: PersoPlan = {
  offers: [
    { key: "a", season: "ete", name: "A", format: "", unit: "place", cap: 20, priceCents: 10_000, left85Cents: 90_000 },
    { key: "b", season: "hiver", name: "B", format: "", unit: "place", cap: 10, priceCents: 20_000, left85Cents: null }
  ],
  points: [0.7, 0.85, 1].map((fill) => ({ fill, leftCents: 200_000 * fill, acquisitionCents: 10_000, coordinationCents: 20_000, bufferCents: 5_000 })),
  slots: [
    { weeks: ["ete"], day: 2, start: 1080, end: 1230, title: "Mercredi", place: "X", coaches: 3, jp: false },
    { weeks: ["A", "B"], day: 6, start: 540, end: 630, title: "Dimanche", place: "Y", coaches: 2, jp: false }
  ],
  dated: [], goal: 50_000, written: []
};
const input = { summerAt: (f: number) => ({ revenue: 0, cost: 0, profit: 0, available: 40_000 * f }), winterFixed: 0, winterShare: 0 };

describe("plan perso 300K", () => {
  it("additionne les ventes et enlève les coûts communs", () => {
    const c = persoAt(plan, 0.85)!;
    expect(c.rows.map((r) => r.sold)).toEqual([17, 9]);
    expect([c.sales, c.left, c.direct, c.net]).toEqual([3500, 1700, 1800, 1350]);
    expect(c.rows.map((r) => r.left)).toEqual([900, null]);
    expect(persoAt(plan, 1)!.rows[0].left).toBeNull();
    expect(persoAt(plan, 0.8)).toBeNull();
  });
  it("entre dans l'année sans compter les garçons du jeudi deux fois", () => {
    const withPlan = yearAt(0.85, { ...input, persoPlan: plan });
    const before = yearAt(0.85, input);
    expect(withPlan.summerRows).toEqual([]);
    expect(withPlan.perso).toBeCloseTo(1350 + before.winter.persoGross);
    expect(withPlan.gross).toBeCloseTo(withPlan.nv + withPlan.perso);
    expect(withPlan.nv).toBe(before.nv);
    expect(withPlan.goal).toBe(50_000);
    expect(yearAt(0.85, { ...input, persoPlan: plan, withPersoPlan: false })).toMatchObject({ perso: before.perso, coach: null });
  });
  it("trouve le remplissage de l'objectif", () => {
    const t = yearTable({ ...input, persoPlan: plan });
    const f = fillForGoal(t, (t[1].gross + t[2].gross) / 2)!;
    expect(f).toBeCloseTo(0.925);
    expect(fillForGoal(t, 1e9)).toBeNull();
  });
  it("met ses plages au calendrier, et les retire avec le plan", () => {
    expect(prelimWeek("ete", [], plan).some((s) => s.title === "Mercredi" && s.side === "perso")).toBe(true);
    expect(prelimWeek("A", [], plan).some((s) => s.title === "Dimanche")).toBe(true);
    expect(prelimWeek("ete", [PLAN_ID], plan)).toHaveLength(prelimWeek("ete").length);
    expect(persoSlots(null, "ete")).toEqual([]);
    expect(prelimSummary(prelimWeek("ete", [], plan)).clashes).toEqual([]);
    expect(offOf({ planOn: false })).toContain(PLAN_ID);
    // Le plan compté garde toujours les garçons du jeudi.
    expect(offOf({ planOn: true, summerOn: false })).toEqual([]);
  });
});

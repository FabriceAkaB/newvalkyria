import { describe, expect, it } from "vitest";

import { bothRules, normalizePlan, planApplies, planLines, planMaxCents } from "@/lib/coach-bonus-plan";

const plan = normalizePlan({
  season: "Été 2027",
  tiers: [{ helps: 200, cents: 20_000, perk: "Choix" }, { helps: 100, cents: 10_000, perk: "Tableau" }],
  conditions: ["Rapports à temps"],
  extras: [{ id: "labo", label: "Idée adoptée", how: "", cents: 5_000, max: 2 }],
  counts: { a: { labo: 5, inconnu: 3 } }
})!;

describe("plan de bonus d'une saison à venir", () => {
  it("dit qui a quoi : palier, privilège, autres gains, total", () => {
    const [a, b] = planLines(plan, [{ coachId: "a", name: "A", count: 120, projected: 240 }, { coachId: "b", name: "B", count: 40, projected: null }], false);
    // 5 idées notées, 2 payées au maximum.
    expect(a).toMatchObject({ tierCents: 10_000, extrasCents: 10_000, totalCents: 20_000, toNext: 80 });
    expect(a.tier?.perk).toBe("Tableau");
    expect(b).toMatchObject({ tier: null, totalCents: 0, toNext: 60 });
  });
  it("la simulation suit le rythme et ne compte pas les autres gains", () => {
    expect(planLines(plan, [{ coachId: "a", name: "A", count: 120, projected: 240 }], true)[0]).toMatchObject({ helps: 240, totalCents: 20_000 });
  });
  it("une proposition pas approuvée ne s'applique à personne", () => {
    expect(planApplies(plan, "Saison Été 2027")).toBe(false);
    expect(planApplies({ ...plan, approvedAt: "2027-01-10" }, "Saison Été 2027")).toBe(true);
    expect(planApplies({ ...plan, approvedAt: "2027-01-10" }, "Saison Automne / Hiver 2026")).toBe(false);
  });
  it("le coût maximum compte tout le monde au plus haut", () => {
    expect(planMaxCents(plan, 3)).toBe(90_000);
    expect(normalizePlan({})).toBeNull();
  });
  it("les deux critères sont obligatoires : l'aide aux filles ET les rapports à temps", () => {
    const a = [{ coachId: "a", name: "A", count: 120, projected: 240 }];
    const late = (n: number) => planLines(plan, a, false, new Map([["a", n]]))[0];
    expect(plan.reports).toEqual({ maxLate: 3 });
    expect(late(3)).toMatchObject({ late: 3, lost: false, totalCents: 20_000 });
    expect(late(4)).toMatchObject({ late: 4, lost: true, totalCents: 0 });
    // Assidu mais pas de palier : rien non plus pour l'aide.
    expect(planLines(plan, [{ coachId: "b", name: "B", count: 40, projected: null }], false, new Map())[0]).toMatchObject({ late: 0, lost: false, totalCents: 0 });
    expect(planLines({ ...plan, reports: null }, a, false, new Map([["a", 9]]))[0].lost).toBe(false);
    expect(bothRules(plan, 3, 5)[1]).toContain("3 rapports en retard");
  });
  it("un plan déjà approuvé ne reçoit jamais une condition de plus tout seul", () => {
    const raw = { season: "Été 2027", tiers: [{ helps: 100, cents: 100 }], approvedAt: "2027-01-10" };
    expect(normalizePlan(raw)!.reports).toBeNull();
    expect(normalizePlan({ ...raw, reports: { maxLate: 2 } })!.reports).toEqual({ maxLate: 2 });
    expect(normalizePlan({ ...raw, approvedAt: null, reports: null })!.reports).toBeNull();
  });
});

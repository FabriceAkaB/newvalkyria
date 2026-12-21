import { describe, expect, it } from "vitest";

import { bonusCost, bonusProgress, computeBonuses, DEFAULT_TIERS, helpedByCoach, normalizeBonusSettings, projectHelps, tierProblem, type BonusBlock } from "@/lib/coach-bonus";

const tiers = [
  { helps: 2, cents: 5000 },
  { helps: 4, cents: 15000 }
];
const block = (date: string, coaches: string[], rows: [string, string[]][]): BonusBlock => ({
  date,
  label: "G",
  coaches: coaches.map((id) => ({ id })),
  rows: rows.map(([id, h]) => ({ registrationId: id, name: id, coachHelpers: h }))
});
const blocks = [
  block("2026-11-20", ["a", "b"], [["lea", ["a", "b"]], ["zoe", ["a"]]]),
  block("2026-12-01", ["a"], [["lea", ["a", "a"]], ["zoe", ["b"]]])
];

describe("bonus des coachs", () => {
  it("compte une fille par pratique, seulement les coachs sur le terrain", () => {
    const m = helpedByCoach(blocks, new Set(["a", "b"]));
    expect(m.get("a")).toEqual([
      { id: "lea", name: "lea", count: 2, dates: ["2026-11-20", "2026-12-01"] },
      { id: "zoe", name: "zoe", count: 1, dates: ["2026-11-20"] }
    ]);
    // b n'était pas là le 1er décembre : la réponse de Zoé ne compte pas.
    expect(m.get("b")!.map((g) => g.id)).toEqual(["lea"]);
  });

  it("donne le plus haut palier atteint, sans additionner", () => {
    expect(bonusProgress(1, tiers)).toMatchObject({ reached: null, toNext: 1, cents: 0, pct: 50 });
    expect(bonusProgress(4, tiers)).toMatchObject({ next: null, cents: 15000, pct: 100 });
    expect(bonusProgress(120, DEFAULT_TIERS)).toMatchObject({ cents: null, toNext: 180 });
  });

  it("projette au rythme actuel, jamais avant 14 jours", () => {
    expect(projectHelps(10, "2026-11-20", "2026-11-25", "2027-04-18")).toBeNull();
    expect(projectHelps(30, "2026-11-20", "2026-12-19", "2027-04-18")).toBe(150);
    expect(projectHelps(42, "2026-11-20", "2027-05-01", "2027-04-18")).toBe(42);
  });

  it("calcule tout pour chaque coach et le coût total", () => {
    const settings = normalizeBonusSettings({ tiers, paid: { s: { b: { cents: 100, at: "2027-04-30" } } } });
    const list = computeBonuses({ blocks, coaches: [{ id: "a", name: "A" }, { id: "b", name: "B" }], settings, seasonId: "s", from: "2026-11-20", today: "2027-05-01", endsOn: "2027-04-18" });
    expect(list[0]).toMatchObject({ coachId: "a", count: 3, practices: 2, months: [{ month: "2026-11", count: 2 }, { month: "2026-12", count: 1 }] });
    expect(list[1].paid?.cents).toBe(100);
    expect(bonusCost(list, tiers)).toEqual({ earned: 5000, projected: 5000, max: 15000 });
  });

  it("un montant pas fixé reste inconnu, jamais zéro", () => {
    const list = computeBonuses({ blocks, coaches: [{ id: "a", name: "A" }], settings: { tiers: [{ helps: 2, cents: null }], paid: {} }, seasonId: "s", from: "2026-11-20", today: "2027-05-01", endsOn: "2027-04-18" });
    expect(bonusCost(list, [{ helps: 2, cents: null }])).toEqual({ earned: null, projected: null, max: null });
  });

  it("refuse un barème qui baisse et range les réglages", () => {
    expect(tierProblem([{ helps: 100, cents: 200 }, { helps: 300, cents: 100 }])).toMatch(/300/);
    expect(tierProblem(DEFAULT_TIERS)).toBeNull();
    expect(normalizeBonusSettings(null).tiers).toEqual(DEFAULT_TIERS);
    expect(normalizeBonusSettings({ tiers: [{ helps: "300", cents: 5 }, { helps: 100 }, { helps: -1 }] }).tiers).toEqual([{ helps: 100, cents: null }, { helps: 300, cents: 5 }]);
  });
});

import { describe, expect, it } from "vitest";

import { careForPractice, careWindow, needsNews, type CareEntry } from "@/lib/player-care";

const e = (registrationId: string, coachId: string, updates: CareEntry["updates"] = []): CareEntry => ({ id: registrationId, coachId, coachName: "C", registrationId, goals: "", wantsToWork: "", wouldLike: "", myPlan: "", updates });

describe("joueuses prises en charge", () => {
  it("s'ouvre 3 semaines en début de saison et au retour des Fêtes", () => {
    expect(careWindow("2026-09-10", "2026-09-01")).toEqual({ open: true, until: "2026-09-22" });
    expect(careWindow("2027-01-06", "2026-09-01").open).toBe(true);
    expect(careWindow("2026-12-21", "2026-09-01").open).toBe(false);
    expect(careWindow("2026-12-21", null).open).toBe(false);
  });
  it("sépare mes filles, celles d'un autre coach et celles que personne ne suit", () => {
    const r = careForPractice([{ registrationId: "a", name: "A" }, { registrationId: "b", name: "B" }, { registrationId: "c", name: "C" }], [e("a", "moi"), e("b", "autre")], "moi");
    expect(r.mine.map((x) => x.name)).toEqual(["A"]);
    expect(r.free.map((x) => x.name)).toEqual(["C"]);
  });
  it("rappelle de reparler à la fille après 4 semaines sans note", () => {
    const old = { ...e("a", "moi", [{ at: "2027-01-10T00:00:00Z", text: "x" }]), updatedAt: "2027-01-05" };
    expect(needsNews(old, "2027-02-06")).toBe(false);
    expect(needsNews(old, "2027-02-07")).toBe(true);
  });
});

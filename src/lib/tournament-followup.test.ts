import { describe, expect, it } from "vitest";

import { followupProgress, interestByDate, parseOption, readFollowup, stanceOf, type SurveyAnswer } from "@/lib/tournament-followup";

const a = (player: string, team: string | null, stance: SurveyAnswer["stance"], dates: string[]): SurveyAnswer => ({ player, team, parentName: "P", stance, dates, comment: null });

describe("sondage par date", () => {
  it("lit le nom et les dates", () => {
    expect(parseOption("Family Day Cup : 14 et 15 février 2027 (le lundi 15 est un jour d'école au Québec)")).toEqual({ name: "Family Day Cup", when: "14 et 15 février 2027", dates: ["2027-02-14", "2027-02-15"] });
    expect(parseOption("Easter Cup : lundi de Pâques 29 mars 2027 (congé au Québec)").dates).toEqual(["2027-03-29"]);
    expect(parseOption("Sans date")).toEqual({ name: "Sans date", when: "", dates: [] });
  });
  it("un « Non » ne compte jamais, même avec des dates cochées ; les équipes AV d'abord", () => {
    const r = interestByDate(["X : 4 juillet 2027"], [a("A", "Équipe 2015 INT", "oui", ["X : 4 juillet 2027"]), a("B", "Équipe 2015 AV", "peut-etre", ["X : 4 juillet 2027"]), a("C", "Équipe 2015 AV", "non", ["X : 4 juillet 2027"]), a("D", null, "oui", [])]);
    expect(r[0].teams.map((t) => [t.team, t.yes.length, t.maybe.length])).toEqual([["Équipe 2015 AV", 0, 1], ["Équipe 2015 INT", 1, 0]]);
  });
  it("oui, peut-être, non", () => expect(["Oui, très intéressée", "Peut-être", "Non", undefined].map(stanceOf)).toEqual(["oui", "peut-etre", "non", null]));
});

describe("suivi", () => {
  it("vide : on participe, première étape à faire", () => {
    const f = readFollowup({ tournament: {} });
    expect(f.mode).toBe("participe");
    expect(followupProgress(f)).toMatchObject({ done: 0, total: 10, next: { key: "decision" } });
  });
  it("compte seulement les étapes de son mode", () => {
    const f = readFollowup({ tournament: { followup: { mode: "organise", done: { decision: { at: "2026-11-30", by: "JP" }, hebergement: { at: "2026-11-30" } } } } });
    expect(followupProgress(f)).toMatchObject({ done: 1, next: { key: "terrain" } });
  });
});

import { describe, expect, it } from "vitest";

import { clubName, freeByDay, groupByClub, NO_CLUB, readWeeks, teamKey, type ClubGirl } from "@/lib/player-clubs";

const girl = (name: string, club: string | null, year: number | null = 2016): ClubGirl => ({ playerId: name, name, year, city: null, club, groups: [] });

describe("club de chaque joueuse", () => {
  it("réunit les variantes du même club", () => {
    for (const v of ["Boréal FC", "FcBoreal", "fc boréale D2", "FC Boréal U10"]) expect(clubName(v), v).toBe("FC Boréal");
    for (const v of ["Révolution", "Évolution - P1", "FC RÉVOLUTION P1", "Revolution FC - U12D1"]) expect(clubName(v), v).toBe("FC Révolution");
    for (const v of ["SADP U12", "Satelittes S.A.D.P 10F P2", "Ste Anne des plaines", "Les satellites de Sainte-Anne-des-Plaines, D3", "Saint Anne des plaines p3"]) expect(clubName(v), v).toBe("Satellites de Sainte-Anne-des-Plaines");
    expect([clubName("ASB U10 P1"), clubName("FC Laval"), clubName("Aucun cette année"), clubName("  "), clubName("Lakeshore SC")]).toEqual(["AS Blainville", "FC Laval", NO_CLUB, null, "Lakeshore SC"]);
  });
  it("range par club puis par année, « Aucun » à la fin, et garde celles sans club à part", () => {
    const r = groupByClub([girl("a", "FC Boréal", 2017), girl("b", "FC Boréal", 2015), girl("c", NO_CLUB), girl("d", NO_CLUB), girl("e", NO_CLUB), girl("f", null)]);
    expect(r.clubs.map((c) => [c.club, c.count])).toEqual([["FC Boréal", 2], [NO_CLUB, 3]]);
    expect(r.clubs[0].teams.map((t) => t.year)).toEqual([2015, 2017]);
    expect(r.missing.map((g) => g.name)).toEqual(["f"]);
  });
  it("compte les filles libres chaque jour, sans deviner un club dont on ne connaît pas les soirs", () => {
    const weeks = readWeeks(JSON.stringify({ [teamKey("FC Boréal", 2016)]: { days: ["pratique", null, "x", null, null, "match"], note: "" }, vide: { days: [] } }));
    expect(Object.keys(weeks)).toHaveLength(1);
    const days = freeByDay([girl("a", "FC Boréal"), girl("b", "FC Laval"), girl("c", NO_CLUB), girl("d", null)], weeks);
    expect(days[0]).toEqual({ day: "Lundi", free: 1, busy: 1, unknown: 2 });
    expect(days[2]).toEqual({ day: "Mercredi", free: 2, busy: 0, unknown: 2 });
    expect(days[5].busy).toBe(1);
  });
});

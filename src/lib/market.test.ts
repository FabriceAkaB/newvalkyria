import { describe, expect, it } from "vitest";

import { inviteText, marketView, readMarket, type Market } from "@/lib/market";

const m: Market = {
  readOn: "2026-12-26", year: 2026, source: "Spordle",
  teams: [
    { club: "Club A", age: "U10", name: "A U10 P1", size: 12, ours: ["1", "2", "9"] },
    { club: "Club A", age: "U11", name: "A U11 P1", size: 15, ours: ["1"] },
    { club: "Club B", age: "U11", name: "B U11", size: 14, ours: ["3"] },
    { club: "Club C", age: "U9", name: "C U9", size: 10, ours: [] }
  ],
  girls: { "Club A": { U10: 12, U11: 14 }, "Club B": { U11: 14 }, "Club C": { U9: 10 } }
};
const girls = [{ id: "1", name: "Mia Untel", enrolled: true }, { id: "2", name: "Clara Untel", enrolled: false }, { id: "3", name: "Zoé Exemple", enrolled: false }];

describe("marché potentiel", () => {
  it("compte chaque fille une fois, et sait où une inscrite peut inviter", () => {
    const v = marketView(m, girls);
    expect([v.total, v.enrolled]).toEqual([50, 1]);
    expect(v.ages.find((a) => a.age === "U10")).toEqual({ age: "U10", born: 2016, total: 12, enrolled: 1 });
    expect(v.ages.find((a) => a.age === "U11")!.enrolled).toBe(0);
    expect(v.invite.map((t) => [t.name, t.left])).toEqual([["A U11 P1", 14], ["A U10 P1", 10]]);
    expect(v.revive.map((t) => t.name)).toEqual(["B U11"]);
    expect(v.clubs.map((c) => [c.club, c.total, c.enrolled])).toEqual([["Club A", 26, 1], ["Club B", 14, 0], ["Club C", 10, 0]]);
  });
  it("relit ce qui est gardé, sans jamais garder autre chose que des nombres et nos identifiants", () => {
    expect(readMarket(null)).toBeNull();
    const r = readMarket({ ...m, teams: [{ ...m.teams[0], names: ["Une Enfant"] }, { club: "X", age: "U30" }] })!;
    expect(r.teams).toEqual([m.teams[0]]);
    expect(JSON.stringify(r)).not.toContain("Une Enfant");
  });
  it("le message ne nomme personne d'autre et ne parle jamais de prix", () => {
    const t = inviteText("Mia Untel", 9);
    expect(t).toContain("Mia joue avec 9 coéquipières");
    expect(t).not.toMatch(/\$|Untel/);
  });
});

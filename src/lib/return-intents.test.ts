import { describe, expect, it } from "vitest";

import { byProgram, girlIntents, parseReturn } from "@/lib/return-intents";

const g = (name: string, parentEmail: string, program = "TV", priceCents = 100_000) => ({ name, parentEmail, program, priceCents });

describe("joueuses confirmées pour la prochaine saison", () => {
  it("lit Oui / Peut-être / Non", () => {
    expect([parseReturn("Oui"), parseReturn("Peut-être"), parseReturn("non"), parseReturn("")]).toEqual(["oui", "peut-etre", "non", null]);
  });

  it("la réponse la plus récente du parent, pour la fille nommée ; les sœurs non nommées restent sans réponse", () => {
    const list = girlIntents(
      [
        { parentEmail: "A@x.ca", playerNames: "Léa Tremblay", answer: "Non", at: "2026-12-15T10:00:00Z" },
        { parentEmail: "a@x.ca", playerNames: "Léa Tremblay", answer: "Oui", at: "2026-12-16T10:00:00Z" },
        { parentEmail: "b@x.ca", playerNames: null, answer: "Peut-être", at: "2026-12-16T10:00:00Z" }
      ],
      [g("Léa Tremblay", "a@x.ca"), g("Mia Tremblay", "a@x.ca"), g("Zoé Roy", "b@x.ca", "SV", 60_000), g("Ana Li", "c@x.ca")]
    );
    expect(list.map((x) => x.answer)).toEqual(["oui", "sans-reponse", "peut-etre", "sans-reponse"]);
    expect(byProgram(list)).toEqual([
      { program: "SV", oui: 0, peutEtre: 1, non: 0, sansReponse: 0, promisedCents: 0, likelyCents: 30_000 },
      { program: "TV", oui: 1, peutEtre: 0, non: 0, sansReponse: 2, promisedCents: 100_000, likelyCents: 100_000 }
    ]);
  });
});

describe("portrait des familles (sondage du bulletin)", () => {
  it("la réponse la plus récente compte, « 5 et plus » = 5, jamais plus de joueurs que d'enfants", async () => {
    const { familyPortrait, parseCount } = await import("@/lib/return-intents");
    expect(parseCount("5 et plus")).toBe(5);
    expect(parseCount("beaucoup")).toBeNull();
    const p = familyPortrait([
      { parentEmail: "a@x.ca", children: "2", soccer: "1", at: "2026-12-01" },
      { parentEmail: "A@x.ca", children: "3", soccer: "1", at: "2026-12-05" },
      { parentEmail: "b@x.ca", children: "1", soccer: "4", at: "2026-12-02" },
      { parentEmail: "c@x.ca", children: "", soccer: "", at: "2026-12-02" }
    ]);
    expect(p).toMatchObject({ answered: 2, avgChildren: 2, totalChildren: 4, soccerKids: 2, notPlaying: 2, multiKid: 1 });
    expect(p.byChildren.map((b) => b.count)).toEqual([1, 0, 1, 0]);
  });
});

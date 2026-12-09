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

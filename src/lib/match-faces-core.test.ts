import { describe, expect, it } from "vitest";

import { clubPart, findLogo, isUnknownOpponent, teamKey } from "@/lib/match-faces-core";

const clubs = [
  { key: "atlheticmontreal", logo: "a" },
  { key: "jfprepa", logo: "j" },
  { key: "studio", logo: "s" },
  { key: "stanley3v3centre3v3canada", logo: "st" },
  { key: "dollarddragons", logo: "d1" },
  { key: "dollardscf2016", logo: "d2" },
  { key: "laval", logo: null }
];

describe("logo d'un club", () => {
  it("même clé, faute de frappe, début du nom", () => {
    expect(findLogo("jfprepa", clubs)).toBe("j");
    expect(findLogo("athleticmontreal", clubs)).toBe("a");
    expect(findLogo("stanley3v3", clubs)).toBe("st");
  });
  it("deux clubs possibles ou club sans logo : aucun", () => {
    expect(findLogo("dollard", clubs)).toBeNull();
    expect(findLogo("laval", clubs)).toBeNull();
    expect(findLogo("", clubs)).toBeNull();
    expect(findLogo("mirabel", clubs)).toBeNull();
  });
  it("deux équipes du même club, même logo : on le montre", () => {
    expect(findLogo("dollard", [{ key: "dollarddragons", logo: "d" }, { key: "dollardscf2016", logo: "d" }])).toBe("d");
    expect(findLogo("dollard", [{ key: "dollarddragons", logo: "d" }, { key: "dollardscf2016", logo: null }])).toBeNull();
  });
  it("un adversaire pas encore connu", () => {
    for (const s of ["Adversaire", "À déterminer (équipe extérieure)", "Annulé pas de match", "", null]) expect(isUnknownOpponent(s)).toBe(true);
    expect(isUnknownOpponent("JF Prépa")).toBe(false);
  });
  it("club sans le nom de l'équipe ; nos équipes écrites pareil", () => {
    expect(clubPart("FC Laval · U11 féminin D1")).toBe("FC Laval");
    expect(teamKey("Équipe 2015 avancé (filles)")).toBe(teamKey("Équipe 2015 AV"));
    expect(teamKey("Équipe 2016-2017 intermédiaire (filles)")).toBe(teamKey("Équipe 2016-2017 INT"));
  });
});

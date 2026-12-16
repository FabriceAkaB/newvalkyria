import { describe, expect, it } from "vitest";

import { ageBandFor, ageStanding, AGE_BANDS } from "@/lib/fff-age-reference";

describe("référence FFF par âge (JP, 16 déc. 2026)", () => {
  it("range chaque année de naissance dans la bonne grille", () => {
    expect(ageBandFor(2018)?.label).toBe("U8-U9");
    expect(ageBandFor(2017)?.label).toBe("U10-U11");
    expect(ageBandFor(2016)?.label).toBe("U10-U11");
    expect(ageBandFor(2015)?.label).toBe("U12-U13");
    expect(ageBandFor(2013)?.label).toBe("U12-U13");
    expect(ageBandFor(null)).toBeNull();
  });
  it("situe un volet pour son âge avec les mêmes seuils", () => {
    expect(ageStanding(4.5)).toBe("avance");
    expect(ageStanding(4)).toBe("attendu");
    expect(ageStanding(3.2)).toBe("chemin");
    expect(ageStanding(null)).toBeNull();
  });
  it("chaque grille a les 4 volets", () => {
    for (const b of AGE_BANDS) for (const k of ["jeu", "technique", "mental", "physique"] as const) expect(b.skills[k].length).toBeGreaterThan(0);
  });
});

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

describe("année de naissance de secours", () => {
  it("prend la catégorie quand la date manque ou est impossible", async () => {
    const { playerBirthYear } = await import("@/lib/fff-age-reference");
    expect(playerBirthYear("2026-08-26", "2015")).toBe(2015);
    expect(playerBirthYear(null, "2014-2013")).toBe(2014);
    expect(playerBirthYear("2016-03-01", "2016-2017")).toBe(2016);
  });
});

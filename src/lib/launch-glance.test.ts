import { describe, expect, it } from "vitest";

import { satisfactionHeadline, satisfactionParts, seasonSatisfaction, surveyLabel } from "@/lib/launch-glance";

const rows = (notes: (number | null)[], answers: Record<string, unknown> = {}) => notes.map((recommend) => ({ recommend, answers }));

describe("la saison en un coup d'œil", () => {
  it("nomme chaque sondage par sa saison", () => {
    expect(surveyLabel("Été 2026 : bilan des parents (Google Forms, juillet 2026)")).toBe("Été 2026");
    expect(surveyLabel("Avant le bulletin de mi-saison (Saison 2026-2027)")).toBe("Mi-saison 2026-2027");
    expect(surveyLabel("Avant le bulletin de fin de saison (Saison 2026-2027)")).toBe("Fin de saison 2026-2027");
  });
  it("compte les notes et ne montre jamais une saison sans réponse", () => {
    expect(seasonSatisfaction("A", rows([10, 10, 9, 7, null]))).toEqual({ label: "A", responses: 4, average: 9, tens: 2, nines: 1, lower: 1 });
    expect(seasonSatisfaction("B", rows([null]))).toBeNull();
  });
  it("dit la vérité : la baisse, et ce qui tire vers le bas", () => {
    const parts = satisfactionParts([{ recommend: 9, answers: { sat_terrain: 5, sat_organisation: "4", sat_admin: "" } }]);
    expect(parts.map((p) => p.key)).toEqual(["sat_terrain", "sat_organisation"]);
    const seasons = [seasonSatisfaction("Été 2026", rows([10, 9.4]))!, seasonSatisfaction("Mi-saison", rows([9, 9.4]))!];
    expect(satisfactionHeadline({ seasons, parts, partsFrom: "x", girls: [] })).toBe("9,2 sur 10, en baisse de 0,5 depuis Été 2026. À améliorer d'abord : l'organisation.");
    expect(satisfactionHeadline({ seasons: [], parts: [], partsFrom: null, girls: [] })).toContain("Pas encore");
  });
});

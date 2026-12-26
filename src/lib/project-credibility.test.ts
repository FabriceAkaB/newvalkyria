import { describe, expect, it } from "vitest";

import { byCredibility, cityIn, levelOf, provenOf, whyOf } from "@/lib/project-credibility";

const p = (name: string, capacity: number, sure: number, probable: number, proven = false) => ({ name, capacity, sure, probable, proven });

describe("crédibilité d'un projet", () => {
  it("un « peut-être » compte pour la moitié, et un projet déjà fait avec assez de filles passe devant", () => {
    const list = [p("Clinique", 120, 0, 67), p("Nouvelle ville", 40, 14, 8), p("Camp", 480, 0, 38), p("Académie", 40, 20, 12, true), p("Montréal", 40, 0, 0), p("Rosemère", 40, 11, 10, true), p("Solo", 5, 0, 1, true)];
    expect(byCredibility(list).map((x) => x.name)).toEqual(["Académie", "Rosemère", "Nouvelle ville", "Clinique", "Solo", "Camp", "Montréal"]);
    expect(list.map(levelOf)).toEqual(["confirmer", "confirmer", "pari", "solide", "pari", "solide", "confirmer"]);
    expect(whyOf(list[0])).toBe("Jamais fait chez nous, aucune fille sûre, seulement 67 peut-être");
    // Le mot de JP : un programme de base est solide, même dans une ville jamais faite.
    expect(levelOf({ ...p("Nouvelle ville", 40, 14, 8), base: true })).toBe("solide");
    expect(levelOf(p("Vide", 0, 3, 0, true))).toBe("confirmer");
  });
  it("devine ce qui a déjà été fait, et le mot de JP passe avant", () => {
    const f = (name: string, format = "program", checks = {}) => provenOf({ name, location: "", format, checks }, ["Rosemère"]);
    expect([f("Team Valkyria Avancé"), f("Académie"), f("Pré-académie ( rosemère )"), f("Pré-académie ( st jerome )"), f("Pré-académie (Montréal)"), f("Camp de jour Valkyria", "camp"), f("Clinique avec les Roses", "camp")]).toEqual([true, true, true, false, false, false, false]);
    expect([f("Camp de jour", "camp", { "deja-fait": true }), f("Académie", "program", { "deja-fait": false })]).toEqual([true, false]);
  });
  it("trouve la ville, même abrégée ou dans une adresse", () => {
    expect([cityIn("Pré-académie ( st jerome  ) 1 emplacement"), cityIn("École de Chambéry 100, rue de Bellevue, Blainville"), cityIn("Autour du lac Saint-Louis"), cityIn("Académie")]).toEqual(["Saint-Jérôme", "Blainville", "Lac-Saint-Louis", null]);
  });
});

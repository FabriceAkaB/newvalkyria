import { describe, expect, it } from "vitest";
import { ADVANCED, bySurety, demandOptions, guessDemand, matchAdvanced, seatsFor, surveyedFor, type SeatGirl, type SeatSource } from "@/lib/program-demand";

const LUN = "Lundi à Rosemère, de 18 h à 20 h 55";
const DIM = "Dimanche matin à Rosemère, de 9 h à 12 h";
const MAR = "Mardi à Saint-Jérôme, de 18 h à 20 h 55";
const g = (key: string, bucket: SeatGirl["bucket"], slots: string[] = []): SeatGirl => ({ key, label: key.toUpperCase(), bucket, slots });
const src: SeatSource = {
  advanced: ["av1", "av2", "av3"],
  projects: [
    { key: "saison-2027-2028", label: "Continuer", girls: [g("av1", "sure", ["TVA"]), g("av2", "probable", ["TVA"]), g("av3", "sans-reponse"), g("a", "sure"), g("b", "non")] },
    { key: "valkyria-ete-2027", label: "Été", girls: [g("av1", "sure", [LUN]), g("a", "sure", [LUN, DIM]), g("b", "probable", [LUN, MAR]), g("c", "sure", [MAR]), g("d", "probable")] },
    { key: "roses", label: "Camp ou séances avec les Roses", girls: [g("a", "probable"), g("b", "non")] },
    { key: "camp-ete-2027", label: "Camp de jour de l'été", girls: [g("a", "probable")] }
  ]
};
const o = demandOptions(src);
const guess = (name: string, days: number[] = [], format = "program") => guessDemand({ name, location: "", days, format }, o);

describe("qui veut chaque programme", () => {
  it("relie chaque programme aux bonnes réponses, jamais au hasard", () => {
    expect(guess("Académie", [6])).toBe(ADVANCED);
    expect(guess("Pré-académie ( rosemère ) 2 emplacement", [2])).toBe("valkyria-ete-2027|@rosemere");
    expect(guess("Pré-académie (Rosemère)", [7])).toBe(`valkyria-ete-2027|${DIM}`);
    expect(guess("Pré-académie ( st jerome )", [1])).toBe(`valkyria-ete-2027|${MAR}`);
    expect(guess("Clinique avec les Roses", [1], "camp")).toBe("roses");
    expect(guess("Camp de jour Valkyria", [1], "camp")).toBe("camp-ete-2027");
    expect(guess("Pré-académie (Montréal)")).toBeNull();
  });
  it("Académie : oui, peut-être, non et sans réponse des seules filles de l'avancé", () => {
    expect(seatsFor(src, ADVANCED, true)).toMatchObject({ sure: ["AV1"], probable: ["AV2"], non: [], silent: ["AV3"] });
  });
  it("Rosemère : une fille qui a coché deux plages compte une fois, et l'avancé passe à l'Académie", () => {
    const link = "valkyria-ete-2027|@rosemere";
    expect(seatsFor(src, link, true)).toEqual({ sure: ["A"], probable: ["B"], non: [], silent: [], elsewhere: 1, moved: 1 });
    expect(seatsFor(src, link, false).sure).toEqual(["A", "AV1"]);
  });
  it("le total de la saison ne compte jamais une fille de l'avancé deux fois", () => {
    expect(surveyedFor(src, [ADVANCED, "valkyria-ete-2027|@rosemere", `valkyria-ete-2027|${MAR}`, null])).toEqual({ sure: 3, probable: 3 });
  });
  it("range du plus sûr au moins sûr, les simulations à la fin", () => {
    const p = (name: string, capacity: number, sure: number, probable: number, included = true) => ({ name, capacity, sure, probable, included, live: true });
    expect(bySurety([p("Camp", 480, 0, 38), p("Montréal", 40, 0, 0, false), p("Roses", 120, 0, 67), p("Rosemère", 40, 11, 10), p("Académie", 40, 20, 11)]).map((x) => x.name)).toEqual(["Académie", "Rosemère", "Roses", "Camp", "Montréal"]);
  });
  it("rapproche les noms de MonClubSportif, sans deviner", () => {
    expect(matchAdvanced(["Éva Roy", "Lina-Rose Tremblay"], ["EVA ROY", "Lina-Rose Dubé Tremblay", "Léa Roy"])).toEqual(["evaroy", "linarosedubetremblay"]);
  });
});

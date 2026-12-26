import { describe, expect, it } from "vitest";

import { careByCity, cleanCare, levelOf, readCare, toDevelop, unknownCities } from "@/lib/club-care";
import { cityMarket } from "@/lib/market-map";

const { cities } = cityMarket([]);
const care = readCare(JSON.stringify([
  { club: "Club A", note: 2, staff: "benevoles", cities: ["Blainville"] },
  { club: "Club B", note: 8, staff: "coachs", cities: ["Laval", "St-Eustache"] },
  { club: "Club C", note: 3, cities: ["Laval", "Rosemère"] },
  { club: "Club D", note: 11, cities: ["Mirabel"] }
]));

describe("encadrement des filles par club", () => {
  it("une note hors de 0 à 10 reste « pas notée », un club sans nom est refusé", () => {
    expect(care.find((c) => c.club === "Club D")!.note).toBeNull();
    expect(cleanCare({ club: "  " })).toBeNull();
    expect(readCare("pas du json")).toEqual([]);
    expect([levelOf(null), levelOf(0), levelOf(4), levelOf(5), levelOf(7)]).toEqual(["inconnu", "faible", "faible", "moyen", "bon"]);
  });
  it("une ville prend la note de son meilleur club, même écrite autrement", () => {
    const by = careByCity(cities, care);
    expect([by.get("Laval")!.note, by.get("Saint-Eustache")!.note, by.get("Mirabel")!.note, by.get("Terrebonne")!.note]).toEqual([8, 8, null, null]);
    expect(by.get("Laval")!.clubs.length).toBe(2);
  });
  it("classe d'abord les villes avec beaucoup de filles mal servies, jamais une ville bien servie ou sans note", () => {
    const list = toDevelop(cities, careByCity(cities, care)).map((x) => x.city.name);
    expect(list).toEqual(["Blainville", "Rosemère"]);
    expect(unknownCities(["Laval", "Ailleurs-sur-Lune"], cities)).toEqual(["Ailleurs-sur-Lune"]);
  });
});

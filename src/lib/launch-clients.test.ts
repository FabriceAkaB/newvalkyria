import { describe, expect, it } from "vitest";

import { buildBook, familiesByCity } from "@/lib/client-book";
import { countStatus, projectsForSeason, seasonStatus, splitFull } from "@/lib/launch-clients";
import { buildDemand, girlKey, notedSignals, readNoted, type DemandSignal } from "@/lib/return-intents";

const input = { key: "ete", label: "Été", when: "", slotWord: "Plage", sources: [], priceCents: 100, priceNote: "" };
const pop = ["MIA TREMBLAY", "Lina Roy", "Zoé Côté"].map((name, i) => ({ name, familyKey: `p${i}@x.ca` }));
const survey: DemandSignal[] = [{ familyKey: "p0@x.ca", playerNames: "Mia Tremblay", bucket: "probable", slots: ["Lundi"], at: "2026-12-01", source: "Sondage" }];

describe("clients du lancement", () => {
  it("range chaque fille par nom complet, et la note de JP garde la plage du sondage", () => {
    const noted = readNoted(JSON.stringify([{ project: "ete", key: "miatremblay", name: "Mia Tremblay", familyKey: "p0@x.ca", bucket: "sure", at: "2026-12-20" }, { project: "ete", key: "x", name: "X", bucket: "peut-etre" }]));
    expect(noted).toHaveLength(1);
    const d = buildDemand(input, [...survey, ...notedSignals(noted, "ete")], pop);
    const s = seasonStatus(d, new Map(pop.map((g) => [girlKey(g.name), { name: g.name, year: 2016, elite: true }])));
    expect(s.girls.map((g) => `${g.first} ${g.last}`)).toEqual(["Zoé Côté", "Lina Roy", "Mia Tremblay"]);
    expect(s.girls[2]).toMatchObject({ bucket: "sure", slots: ["Lundi"], noted: true, year: 2016, elite: true });
    expect(countStatus(s.girls)).toEqual({ sure: 1, probable: 0, non: 0, "sans-reponse": 2 });
    expect(d.promisedCents).toBe(100);
  });

  it("montre d'abord la question de la saison lancée", () => {
    expect(projectsForSeason("Été 2027")[0]).toBe("valkyria-ete-2027");
    expect(projectsForSeason("Hiver 2027-2028")[0]).toBe("saison-2027-2028");
    expect(splitFull("lina-rose BEN AMOR")).toEqual({ first: "Lina-Rose", last: "Ben Amor" });
  });

  it("place les familles par ville, sans jamais inventer de ville", () => {
    const e = (email: string, city: string | null, status: "inscrite" | "ancienne", address = "") => ({ email, parent: "P", phone: null, first: "A", last: "B", birth: null, gender: "fille" as const, status, where: "S", at: "2026-01-01", city, address });
    const book = buildBook([e("a@x.ca", "St-Jérôme", "inscrite", "1 rue A"), e("b@x.ca", "saint-jerome", "ancienne"), e("c@x.ca", "Non spécifié", "inscrite"), e("d@x.ca", null, "inscrite"), e("e@x.ca", "Atlantide", "inscrite")]);
    const r = familiesByCity(book);
    expect(r.cities[0]).toMatchObject({ city: "Saint-Jérôme", count: { inscrite: 1, ancienne: 1 } });
    expect(r.cities[0].at).not.toBeNull();
    expect(r.cities.find((c) => c.city === "Atlantide")!.at).toBeNull();
    expect([r.noCity.length, r.withAddress]).toEqual([2, 1]);
  });
});

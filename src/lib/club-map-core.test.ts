import { describe, expect, it } from "vitest";

import { buildMap, cityByName, groupOf, filterYears, HOME_PLACES, initials, kmBetween, KNOWN_PLACES, mapIndex, nearestCity, NO_FILTER, type MapClubInput } from "@/lib/club-map-core";

const club = (o: Partial<MapClubInput>): MapClubInput => ({ key: "x", name: "Club X", logo: null, played: false, blocked: false, partnerStatus: null, partnerOnly: false, federationOnly: false, lastMatch: null, nextMatch: null, city: null, lat: null, lng: null, teams: [], chips: [], girls: null, info: null, lastNote: null, ...o });

describe("carte des clubs", () => {
  it("retrouve une ville, même écrite autrement", () => {
    expect(cityByName("ste-therese")?.name).toBe("Sainte-Thérèse");
    expect(cityByName("St-Jérôme")?.name).toBe("Saint-Jérôme");
    expect(cityByName("")).toBeNull();
    expect(cityByName("Paris")).toBeNull();
    expect(nearestCity({ lat: 45.68, lng: -73.87 })?.name).toBe("Blainville");
    expect(nearestCity({ lat: 47.6, lng: -74.5 })).toBeNull();
  });

  it("place tous nos lieux au Québec", () => {
    expect(HOME_PLACES.map((h) => h.name)).toEqual(["Rosemère", "Terrebonne", "Prévost"]);
    for (const p of [...HOME_PLACES, ...Object.values(KNOWN_PLACES)]) expect(p.lat > 45 && p.lat < 47.5 && p.lng > -76 && p.lng < -71).toBe(true);
    expect(Math.round(kmBetween(HOME_PLACES[0], HOME_PLACES[2]))).toBeGreaterThan(25);
  });

  it("donne une seule couleur à chaque club", () => {
    expect(groupOf(club({ played: true }))).toBe("joue");
    expect(groupOf(club({}))).toBe("discussion");
    expect(groupOf(club({ played: true, partnerStatus: "propose" }))).toBe("potentiel");
    expect(groupOf(club({ partnerStatus: "accepte" }))).toBe("partenaire");
    expect(groupOf(club({ partnerOnly: true, partnerStatus: "refuse" }))).toBe("ferme");
    expect(groupOf(club({ played: true, partnerStatus: "refuse" }))).toBe("joue");
    expect(groupOf(club({ blocked: true, partnerStatus: "accepte" }))).toBe("ferme");
  });

  it("place les clubs qui ont une position, et garde les autres à placer", () => {
    const list = buildMap([club({ key: "laval", name: "FC Laval", city: "Blainville", lat: 45.6793, lng: -73.8762 }), club({ key: "mg", name: "mg" }), club({ key: "z", name: "Z", city: "Ville inconnue" })]);
    expect(list.find((c) => c.key === "laval")).toMatchObject({ city: "Blainville", near: "Rosemère" });
    const { unplaced, groups } = mapIndex(list, NO_FILTER);
    expect(unplaced.map((c) => c.key)).toEqual(["mg", "z"]);
    expect(groups[0]).toMatchObject({ id: "nous" });
    expect(groups[0].clubs).toHaveLength(3);
  });

  it("filtre par catégorie : une même équipe répond au genre, à l'année et au calibre", () => {
    const list = buildMap([
      club({ key: "a", name: "A", city: "Laval", teams: [{ gender: "filles", from: 2014, to: 2016, tier: "AV" }, { gender: "garcons", from: 2012, to: 2012, tier: "INT" }] }),
      club({ key: "b", name: "B", teams: [{ gender: "mixte", from: 2015, to: 2015, tier: null }] }),
      club({ key: "c", name: "C", girls: "quelques", info: "4 filles, pas de groupe" }),
      club({ key: "d", name: "D" })
    ]);
    const keys = (f: object) => {
      const r = mapIndex(list, { ...NO_FILTER, ...f });
      return [...r.groups.flatMap((g) => g.clubs), ...r.unplaced].filter((c) => c.key).map((c) => c.key).sort();
    };
    expect(keys({ gender: "filles" })).toEqual(["a", "b", "c"]);
    expect(keys({ gender: "filles", year: 2015 })).toEqual(["a", "b"]);
    expect(keys({ gender: "filles", year: 2012 })).toEqual([]);
    expect(keys({ gender: "garcons", tier: "INT" })).toEqual(["a"]);
    expect(keys({ girls: "quelques" })).toEqual(["c"]);
    expect(keys({ girls: "inconnu" })).toEqual(["d"]);
    expect(keys({ query: "filles 2015 avancé" })).toEqual(["a"]);
    expect(keys({ query: "quelques filles" })).toEqual(["c"]);
    expect(filterYears(list)).toEqual([2016, 2015, 2014, 2012]);
    // Nos lieux restent visibles ; les clubs sans catégorie notée sont comptés, pas oubliés.
    const r = mapIndex(list, { ...NO_FILTER, year: 2015 });
    expect(r.groups[0].id).toBe("nous");
    expect(r.unknown).toBeGreaterThanOrEqual(2);
  });

  it("ne montre jamais un club de la fédération, et écarte deux académies au même endroit", () => {
    const at = { city: "Laval", lat: 45.6, lng: -73.7 };
    const list = buildMap([club({ key: "rev", name: "Revolution FC", ...at, federationOnly: true }), club({ key: "a", name: "A", ...at }), club({ key: "b", name: "B", ...at })]).filter((c) => c.key);
    expect(list.map((c) => c.key)).toEqual(["a", "b"]);
    expect(list[0].at).not.toEqual(list[1].at);
  });

  it("cherche par nom ou par ville, le plus proche d'abord", () => {
    const list = buildMap([club({ key: "loin", name: "Loin", city: "Saint-Jérôme", lat: 45.9, lng: -74.2 }), club({ key: "pres", name: "Près", city: "Rosemère", lat: 45.65, lng: -73.79 })]);
    expect(mapIndex(list, { ...NO_FILTER, query: "saint-jerome" }).groups.flatMap((g) => g.clubs.map((c) => c.name))).toEqual(["Loin"]);
    expect(mapIndex(list, NO_FILTER).groups.find((g) => g.id === "discussion")!.clubs.map((c) => c.key)).toEqual(["pres", "loin"]);
    expect(initials("École D.H. Soccer Élite")).toBe("ÉDH");
  });
});

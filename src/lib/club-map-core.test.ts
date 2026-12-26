import { describe, expect, it } from "vitest";

import { buildMap, cityByName, groupOf, filterYears, HOME_PLACES, initials, kmBetween, KNOWN_PLACES, mapIndex, FEDERATION_CLUBS, nearestCity, NO_FILTER, type MapClubInput } from "@/lib/club-map-core";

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

  it("place tous les clubs de la fédération et tous nos lieux au Québec", () => {
    for (const n of FEDERATION_CLUBS) expect(cityByName(n.city), n.name).not.toBeNull();
    expect(HOME_PLACES.map((h) => h.name)).toEqual(["Rosemère", "Terrebonne", "Prévost"]);
    for (const p of [...HOME_PLACES, ...Object.values(KNOWN_PLACES)]) expect(p.lat > 45 && p.lat < 47.5 && p.lng > -76 && p.lng < -71).toBe(true);
    expect(Math.round(kmBetween(HOME_PLACES[0], HOME_PLACES[2]))).toBeGreaterThan(25);
  });

  it("donne une seule couleur à chaque club", () => {
    expect(groupOf(club({ played: true }))).toBe("joue");
    expect(groupOf(club({}))).toBe("discussion");
    expect(groupOf(club({ federationOnly: true }))).toBe("federation");
    expect(groupOf(club({ federationOnly: true, partnerStatus: "propose" }))).toBe("potentiel");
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

  it("retire un club de la fédération dès qu'il est au carnet, et écarte deux clubs au même endroit", () => {
    const before = buildMap([]);
    const after = buildMap([club({ key: "b", name: "A.S. Blainville", lat: 45.6793, lng: -73.8762, city: "Blainville" })]);
    expect(after.filter((c) => c.name.includes("Blainville"))).toHaveLength(1);
    expect(buildMap([], ["boreal"]).some((c) => c.name === "FC Boréal")).toBe(false);
    const laval = before.filter((c) => c.city === "Laval").map((c) => `${c.at!.lat},${c.at!.lng}`);
    expect(new Set(laval).size).toBe(laval.length);
  });

  it("montre les 14 clubs de Soccer Laurentides dans leur groupe, avec leur écusson, une seule fois", () => {
    const lau = (l: ReturnType<typeof buildMap>) => l.filter((c) => c.group === "laurentides").map((c) => c.name);
    const list = buildMap([], [], (n) => (n === "CS Lachute" ? "https://x/l.png" : null));
    expect(lau(list)).toHaveLength(14);
    expect(list.every((c) => c.at)).toBe(true);
    expect(list.find((c) => c.name === "CS Lachute")!.logo).toBe("https://x/l.png");
    // Rangé au carnet comme club de fédération : il reste dans son groupe, et le doublon tombe.
    const after = buildMap([club({ key: "lachute", name: "CS Lachute", federationOnly: true })], ["lachute"]);
    expect(lau(after).filter((n) => n === "CS Lachute")).toHaveLength(1);
  });

  it("cherche par nom ou par ville, le plus proche d'abord", () => {
    const { groups } = mapIndex(buildMap([]), { ...NO_FILTER, query: "saint-jerome" });
    expect(groups.map((g) => g.clubs.map((c) => c.name))).toEqual([["Ambassadeurs de Saint-Jérôme"]]);
    const km = mapIndex(buildMap([]), NO_FILTER).groups.find((g) => g.id === "laurentides")!.clubs.map((c) => c.km!);
    expect(km).toEqual([...km].sort((a, b) => a - b));
    expect(initials("École D.H. Soccer Élite")).toBe("ÉDH");
  });
});

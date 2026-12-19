import { describe, expect, it } from "vitest";

import { buildMap, cityByName, groupOf, HOME_PLACES, initials, kmBetween, KNOWN_PLACES, mapIndex, NEARBY_CLUBS, nearestCity, type MapClubInput } from "@/lib/club-map-core";

const club = (o: Partial<MapClubInput>): MapClubInput => ({ key: "x", name: "Club X", logo: null, played: false, blocked: false, partnerStatus: null, partnerOnly: false, lastMatch: null, nextMatch: null, city: null, lat: null, lng: null, ...o });

describe("carte des clubs", () => {
  it("retrouve une ville, même écrite autrement", () => {
    expect(cityByName("ste-therese")?.name).toBe("Sainte-Thérèse");
    expect(cityByName("St-Jérôme")?.name).toBe("Saint-Jérôme");
    expect(cityByName("")).toBeNull();
    expect(cityByName("Paris")).toBeNull();
    expect(nearestCity({ lat: 45.68, lng: -73.87 })?.name).toBe("Blainville");
    expect(nearestCity({ lat: 47.6, lng: -74.5 })).toBeNull();
  });

  it("place tous les voisins et tous nos lieux au Québec", () => {
    for (const n of NEARBY_CLUBS) expect(cityByName(n.city), n.name).not.toBeNull();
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

  it("prend la place choisie avant celle qu'on connaît, et garde les autres à placer", () => {
    const list = buildMap([club({ key: "studio", name: "Studio Soccer" }), club({ key: "laval", name: "FC Laval", city: "Blainville", lat: 45.6793, lng: -73.8762 }), club({ key: "mg", name: "mg" }), club({ key: "z", name: "Z", city: "Ville inconnue" })]);
    expect(list.find((c) => c.key === "studio")?.city).toBe("Pierrefonds");
    expect(list.find((c) => c.key === "laval")).toMatchObject({ city: "Blainville", near: "Rosemère" });
    const { unplaced, groups } = mapIndex(list, "");
    expect(unplaced.map((c) => c.key)).toEqual(["mg", "z"]);
    expect(groups[0]).toMatchObject({ id: "nous" });
    expect(groups[0].clubs).toHaveLength(3);
  });

  it("retire un voisin dès qu'il est au carnet, et écarte deux clubs au même endroit", () => {
    const before = buildMap([]);
    const after = buildMap([club({ key: "b", name: "A.S. Blainville", lat: 45.6793, lng: -73.8762, city: "Blainville" })]);
    expect(after.filter((c) => c.name.includes("Blainville"))).toHaveLength(1);
    const laval = before.filter((c) => c.city === "Laval").map((c) => `${c.at!.lat},${c.at!.lng}`);
    expect(new Set(laval).size).toBe(laval.length);
  });

  it("cherche par nom ou par ville, le plus proche d'abord", () => {
    const { groups } = mapIndex(buildMap([]), "saint-jerome");
    expect(groups.map((g) => g.clubs.map((c) => c.name))).toEqual([["Ambassadeurs de Saint-Jérôme"]]);
    const km = mapIndex(buildMap([]), "").groups.find((g) => g.id === "voisin")!.clubs.map((c) => c.km!);
    expect(km).toEqual([...km].sort((a, b) => a - b));
    expect(initials("École D.H. Soccer Élite")).toBe("ÉDH");
  });
});

import { describe, expect, it } from "vitest";

import { readCare } from "@/lib/club-care";
import { cityMarket } from "@/lib/market-map";
import { AGE_SHARE, DRAFT_ZONES, draftMarkets, girlsOf, playRate, ourPace, PLAYER_CLUBS, playerMarkets, playerRows, shareRange, SOURCES, toCheck, triangulate, WEIGHTS, youngOf } from "@/lib/market-players";

const { cities } = cityMarket([...Array.from({ length: 40 }, () => ({ city: "Prévost", enrolled: true })), { city: "Laval", enrolled: true }, { city: "Repentigny", enrolled: true }]);

describe("les filles qui jouent déjà", () => {
  it("recopie les rapports sans se tromper : les totaux retombent", () => {
    const sum = (r: string, k: "girls" | "members") => PLAYER_CLUBS.filter((c) => c.region === r).reduce((n, c) => n + (c[k] ?? 0), 0);
    expect(sum("Laurentides", "members")).toBe(14850);
    expect(sum("Montréal", "girls")).toBe(2321);
    expect(sum("Laval", "girls")).toBe(761 + 1002);
    expect(sum("Lanaudière Sud", "girls")).toBe(336 + 307 + 296 + 215 + 71 + 278 + 19 + 22);
    expect(sum("Longueuil", "girls")).toBe(53 + 65 + 25 + 46 + 150 + 196);
    for (const c of PLAYER_CLUBS) expect(SOURCES[c.source].url).toMatch(/^https:/);
  });
  it("un chiffre publié est exact, un chiffre manquant donne une fourchette d'après nos voisins", () => {
    expect(shareRange().map((x) => Math.round(x * 100))).toEqual([24, 29]);
    expect(girlsOf(PLAYER_CLUBS.find((c) => c.name === "CSRDP")!)).toEqual([614, 614]);
    const [a, b] = girlsOf(PLAYER_CLUBS.find((c) => c.name === "Mirabel")!);
    expect([a, b]).toEqual([290, 350]);
  });
  it("attend ailleurs le même rythme que chez nous, et reste prudent", () => {
    const p = ourPace(cities);
    expect(p.enrolled).toBe(40);
    const m = playerMarkets(cities, readCare([{ club: "FC Laval", note: 3 }, { club: "AS Laval", note: 7 }]));
    const laval = m.find((x) => x.region === "Laval")!;
    expect([laval.enrolled, laval.published, laval.note]).toEqual([1, true, 5]);
    expect(laval.expected[0]).toBe(Math.round(1763 * p.pace[0]));
    expect(laval.expected[0]).toBeLessThanOrEqual(laval.expected[1]);
    expect(m.find((x) => x.region === "Montréal")!.range).toEqual([2391, 2391]);
    expect(m.find((x) => x.region === "Longueuil")!.level).toBe("attendre");
    expect(playerRows([])[0].name).toBe("Laval");
  });
  it("les U8 à U14 : la part publiée, jamais plus que le total", () => {
    expect(Math.round(AGE_SHARE * 100)).toBe(44);
    expect(youngOf([1000, 2000])).toEqual([440, 890]);
  });
  it("croise les quatre signes : à nombre égal, le club mal encadré passe devant ; déjà bien servi par nous descend", () => {
    expect(Object.values(WEIGHTS).reduce((n, x) => n + x, 0)).toBe(100);
    const get = (care: Parameters<typeof triangulate>[1], n: string) => triangulate(cities, care).find((x) => x.name === n)!;
    const weak = readCare([{ club: "Mirabel", note: 2, cities: ["Mirabel"] }, { club: "FC Boréal", note: 2, cities: ["Prévost"] }]);
    const good = readCare([{ club: "Mirabel", note: 9, cities: ["Mirabel"] }]);
    expect(get(weak, "Mirabel").score).toBeGreaterThan(get([], "Mirabel").score);
    expect(get([], "Mirabel").score).toBeGreaterThan(get(good, "Mirabel").score);
    expect(get(weak, "FC Boréal").parts.place).toBe(0);
    for (const p of triangulate(cities, weak)) {
      expect(p.score, p.name).toBeGreaterThanOrEqual(0);
      expect(p.score, p.name).toBeLessThanOrEqual(100);
    }
    expect([get([], "AS Blainville").served, get([], "CSRDP").served, get([], "Longueuil").served]).toEqual([true, false, false]);
  });
  it("un gros marché bien servi ou pas noté n'est jamais « priorité »", () => {
    const list = triangulate(cities, readCare([{ club: "ULS", note: 8, cities: ["Repentigny"] }, { club: "FC Laval", note: 3, cities: ["Laval"] }, { club: "AS Laval", note: 7, cities: ["Laval"] }]));
    expect([list[0].name, list[0].call]).toEqual(["Laval", "priorite"]);
    expect(["bien-servi", "plus-tard"]).toContain(list.find((x) => x.name === "Union Lanaudière Sud")!.call);
    expect(list.filter((x) => x.call === "priorite").every((x) => x.note !== null && x.note < 7)).toBe(true);
    expect(list.filter((x) => x.note === null).every((x) => x.call === "verifier" || x.call === "plus-tard")).toBe(true);
  });
  it("un club mal noté sans joueuses publiées est à vérifier, jamais classé", () => {
    const care = readCare([{ club: "Club sans chiffre", note: 3, cities: ["Joliette"] }, { club: "Mirabel", note: 2, cities: ["Mirabel"] }]);
    expect(toCheck(cities, care).map((x) => x.club)).toEqual(["Club sans chiffre"]);
    expect(triangulate(cities, care).some((x) => x.name === "Club sans chiffre")).toBe(false);
  });
  it("l'ébauche : chaque ville existe et ne compte qu'une fois, et la part vient de deux régions publiées", () => {
    const all = DRAFT_ZONES.flatMap((z) => z.cities);
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((n) => !cities.some((c) => c.name === n))).toEqual([]);
    expect(playRate(cities).map((x) => Math.round(x * 100))).toEqual([11, 15]);
    for (const d of draftMarkets(cities)) expect(d.players[0] < d.players[1] && d.players[1] < d.girls, d.region).toBe(true);
  });
});

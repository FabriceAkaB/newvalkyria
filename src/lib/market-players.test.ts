import { describe, expect, it } from "vitest";

import { readCare } from "@/lib/club-care";
import { cityMarket } from "@/lib/market-map";
import { acrossOf, ageShape, countedOf, DRAFT_ZONES, draftMarkets, middle, ourPace, pairsOf, PLAYER_CLUBS, playerMarkets, playerRows, publishedShare, readReport, REGION_OF, SOURCES, toCheck, triangulate, UNKNOWN_REGIONS, WEIGHTS } from "@/lib/market-players";

// Des nombres inventés pour l'essai : le vrai relevé vit en base, jamais dans le dépôt public.
const club = (name: string, region: string, at: string, total: number | null, by: Record<string, number>, more = {}) => ({ name, region, at, care: [name], official: null, total, by, ...more });
const RAW = {
  readOn: "2026-12-26",
  title: "Essai",
  clubs: [
    club("Complet", "Laurentides", "Prévost", 200, { U5: 20, U7: 10, U8: 20, U9: 30, U10: 25, "U10-U11": 40, U12: 15, U13: 20, U14: 20 }),
    club("Sans petites", "Laurentides", "Blainville", 120, { U10: 30, U11: 30, U12: 20, U13: 20, U14: 20 }),
    club("Mirabel", "Laurentides", "Mirabel", 100, { U10: 50, U12: 50 }, { official: "Mirabel" }),
    club("Muet", "Laurentides", "Sainte-Thérèse", null, {}, { official: "Sainte-Thérèse" }),
    club("Inconnu", "Lanaudière Nord", "Saint-Roch-de-l'Achigan", null, {}),
    club("Brut", "Lanaudière Nord", "Rawdon", 30, { U8: 5, U10: 20, U14: 5 }, { raw: true }),
    club("AS Laval", "Laval", "Laval", 500, { U8: 60, U9: 60, "U10-U11": 150, "U12-U13": 150, U14: 80 }, { official: "Laval" }),
    club("FC Laval", "Laval", "Laval", 100, { U10: 50, U13: 50 }, { official: "Laval" }),
    club("ULS", "Lanaudière Sud", "Repentigny", 400, { "U10-U11": 170, "U12-U13": 160, U14: 70 }, { official: "Union Lanaudière Sud" })
  ]
};
const report = readReport(JSON.stringify(RAW))!;
const { cities } = cityMarket([...Array.from({ length: 40 }, () => ({ city: "Prévost", enrolled: true })), { city: "Laval", enrolled: true }, { city: "Repentigny", enrolled: true }]);

describe("les filles qui jouent déjà", () => {
  it("les rapports annuels sont bien recopiés : les totaux retombent", () => {
    const sum = (r: string, k: "girls" | "members") => PLAYER_CLUBS.filter((c) => c.region === r).reduce((n, c) => n + (c[k] ?? 0), 0);
    expect(sum("Laurentides", "members")).toBe(14850);
    expect(sum("Montréal", "girls")).toBe(2321);
    for (const c of PLAYER_CLUBS) expect(SOURCES[c.source].url).toMatch(/^https:/);
  });
  it("lit le relevé, et refuse ce qui n'en est pas un", () => {
    expect(report.clubs).toHaveLength(9);
    for (const bad of [null, "pas du json", {}, { readOn: "2026-12-26", clubs: [] }, { readOn: "hier", clubs: RAW.clubs }]) expect(readReport(bad)).toBeNull();
    expect(readReport({ ...RAW, clubs: [{ name: "X", region: "Y", total: -4, by: { U9: "12", U99999: 3, U10: 7 } }] })!.clubs[0]).toMatchObject({ total: null, by: { U10: 7 } });
  });
  it("compte les 8 à 14 ans : sans les plus petites, et un groupe de deux âges reste entier", () => {
    expect(countedOf(report.clubs[0])).toBe(170);
    expect(pairsOf(report.clubs[0])).toEqual([50, 65, 35, 20]);
  });
  it("un club compté au complet reste exact ; un âge manquant s'estime d'après les autres, jamais sous le compte", () => {
    const rows = playerRows(report, cities, []);
    const get = (n: string) => rows.find((r) => r.name === n)!;
    expect(get("Complet")).toMatchObject({ how: "compte", range: [170, 170] });
    expect(ageShape(report).small.map((x) => Math.round(x * 1000))).toEqual([425, 475]);
    // 100 filles de U10 à U13 et 20 en U14 : il manque 42 à 48 petites.
    expect(get("Sans petites")).toMatchObject({ how: "ages", counted: 120, range: [165, 170] });
    expect(get("Brut").how).toBe("ages");
    for (const r of rows) if (r.counted !== null) expect(r.range[0], r.name).toBeGreaterThanOrEqual(r.counted);
  });
  it("un club sans compte suit ses inscriptions publiées, sinon les filles de sa ville, et n'est jamais dit compté", () => {
    const rows = playerRows(report, cities, []);
    const quiet = rows.find((r) => r.name === "Muet")!;
    const share = publishedShare(report, "members");
    expect(quiet).toMatchObject({ how: "membres", counted: null });
    expect(quiet.range[0]).toBe(Math.round((514 * share[0]) / 5) * 5);
    expect(rows.find((r) => r.name === "Inconnu")!.how).toBe("population");
    expect(rows.find((r) => r.name === "Longueuil")!.how).toBe("membres");
    expect(new Set(rows.map((r) => r.name)).size).toBe(rows.length);
    // Laval et Mirabel sont déjà dans le relevé : pas une deuxième fois.
    expect(rows.filter((r) => r.region === "Laval")).toHaveLength(2);
    expect(rows.filter((r) => r.name === "Mirabel")).toHaveLength(1);
  });
  it("garde la moitié du milieu : un club hors norme ne tire pas l'estimation", () => {
    expect(middle([])).toEqual([0, 0]);
    expect(middle([3])).toEqual([3, 3]);
    expect(middle([1, 2, 3, 4, 100])).toEqual([2, 4]);
  });
  it("un groupe à cheval sur deux paires reste entier, et un groupe avec des U7 ne gonfle pas le compte", () => {
    const c = readReport({ ...RAW, clubs: [club("Ouest", "Lac-Saint-Louis", "Dorval", 100, { "U5-U6": 20, "U7-U8": 10, "U9-U10": 15, U11: 30, U13: 25 })] })!.clubs[0];
    expect(countedOf(c)).toBe(70);
    expect(pairsOf(c)).toEqual([0, 30, 25, 0]);
    expect(acrossOf(c)).toEqual(["U9-U10 : 15"]);
  });
  it("un club sans rien suit son propre secteur, et sous 100 joueuses il n'est jamais une priorité", () => {
    const north = [club("Saint-Léonard", "Bourassa", "Saint-Léonard", 40, { U11: 20, U13: 20 }), club("Montréal-Nord", "Bourassa", "Montréal-Nord", 40, { U11: 20, U13: 20 }), club("Anjou", "Bourassa", "Anjou", null, {})];
    const care = readCare([{ club: "Montréal-Nord", note: 0, cities: ["Montréal-Nord"] }]);
    const rows = playerRows(readReport({ ...RAW, clubs: [...RAW.clubs, ...north] })!, cities, care);
    const get = (n: string) => rows.find((x) => x.name === n)!;
    expect(get("Anjou").how).toBe("population");
    expect(get("Anjou").range[1]).toBeLessThan(get("Saint-Léonard").range[1] * 1.5);
    expect(triangulate(rows, cities, care).find((x) => x.name === "Montréal-Nord")!.call).toBe("plus-tard");
  });
  it("un compte visiblement partiel suit ses inscriptions publiées", () => {
    const r2 = readReport({ ...RAW, clubs: [...RAW.clubs, club("Sud-Ouest", "Montréal", "Le Sud-Ouest", 2, { "U10-U12": 2 }, { official: "Sud-Ouest de Montréal" })] })!;
    const row = playerRows(r2, cities, []).find((x) => x.name === "Sud-Ouest")!;
    expect(row).toMatchObject({ how: "membres", counted: 2 });
    expect(row.range[0]).toBeGreaterThan(4);
  });
  it("chaque ville tombe dans un seul territoire", () => {
    for (const c of cities) expect(Object.values(REGION_OF).filter((f) => f(c)).length, c.name).toBeLessThanOrEqual(1);
    for (const c of cities.filter((x) => x.region === "mtl")) expect(Object.values(REGION_OF).some((f) => f(c)), c.name).toBe(true);
  });
  it("attend ailleurs le même rythme que chez nous, et reste prudent", () => {
    const rows = playerRows(report, cities, readCare([{ club: "FC Laval", note: 3 }, { club: "AS Laval", note: 7 }]));
    const p = ourPace(rows, cities);
    expect(p.enrolled).toBe(40);
    const laval = playerMarkets(rows, cities).find((x) => x.region === "Laval")!;
    expect([laval.enrolled, laval.counted]).toEqual([1, 600]);
    expect(laval.range[0]).toBeGreaterThan(600);
    expect(laval.expected[0]).toBe(Math.round(laval.range[0] * p.pace[0]));
    expect(laval.expected[0]).toBeLessThanOrEqual(laval.expected[1]);
  });
  it("croise les quatre signes : à nombre égal, le club mal encadré passe devant ; déjà bien servi par nous descend", () => {
    expect(Object.values(WEIGHTS).reduce((n, x) => n + x, 0)).toBe(100);
    const all = (care: Parameters<typeof triangulate>[2]) => triangulate(playerRows(report, cities, care), cities, care);
    const get = (care: Parameters<typeof triangulate>[2], n: string) => all(care).find((x) => x.name === n)!;
    const weak = readCare([{ club: "Mirabel", note: 2, cities: ["Mirabel"] }, { club: "Complet", note: 2, cities: ["Prévost"] }]);
    const good = readCare([{ club: "Mirabel", note: 9, cities: ["Mirabel"] }]);
    expect(get(weak, "Mirabel").score).toBeGreaterThan(get([], "Mirabel").score);
    expect(get([], "Mirabel").score).toBeGreaterThan(get(good, "Mirabel").score);
    expect(get(weak, "Complet").parts.place).toBe(0);
    for (const p of all(weak)) {
      expect(p.score, p.name).toBeGreaterThanOrEqual(0);
      expect(p.score, p.name).toBeLessThanOrEqual(100);
    }
    expect([get([], "Sans petites").served, get([], "CSRDP").served, get([], "Longueuil").served]).toEqual([true, false, false]);
  });
  it("un gros marché bien servi ou pas noté n'est jamais « priorité »", () => {
    const care = readCare([{ club: "ULS", note: 8, cities: ["Repentigny"] }, { club: "FC Laval", note: 3, cities: ["Laval"] }, { club: "AS Laval", note: 7, cities: ["Laval"] }]);
    const list = triangulate(playerRows(report, cities, care), cities, care);
    expect([list[0].name, list[0].call]).toEqual(["FC Laval", "priorite"]);
    expect(["bien-servi", "plus-tard"]).toContain(list.find((x) => x.name === "ULS")!.call);
    expect(list.filter((x) => x.call === "priorite").every((x) => x.note !== null && x.note < 7)).toBe(true);
    expect(list.filter((x) => x.note === null).every((x) => x.call === "verifier" || x.call === "plus-tard")).toBe(true);
  });
  it("un club mal noté sans joueuses publiées est à vérifier, jamais classé", () => {
    const care = readCare([{ club: "Club sans chiffre", note: 3, cities: ["Joliette"] }, { club: "Mirabel", note: 2, cities: ["Mirabel"] }]);
    const rows = playerRows(report, cities, care);
    expect(toCheck(rows, cities, care).map((x) => x.club)).toEqual(["Club sans chiffre"]);
    expect(triangulate(rows, cities, care).some((x) => x.name === "Club sans chiffre")).toBe(false);
  });
  it("l'ébauche : chaque ville existe et ne compte qu'une fois, et reste sous le nombre de filles qui y vivent", () => {
    const all = DRAFT_ZONES.flatMap((z) => z.cities);
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((n) => !cities.some((c) => c.name === n))).toEqual([]);
    expect(UNKNOWN_REGIONS.length).toBeGreaterThan(0);
    for (const d of draftMarkets(report, playerRows(report, cities, []), cities)) expect(d.players[0] < d.players[1] && d.players[1] < d.girls, d.region).toBe(true);
  });
});

import { describe, expect, it } from "vitest";

import { readCare } from "@/lib/club-care";
import { cityMarket } from "@/lib/market-map";
import { girlsOf, ourPace, PLAYER_CLUBS, playerMarkets, playerRows, shareRange, SOURCES } from "@/lib/market-players";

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
    expect([laval.enrolled, laval.published, laval.note]).toEqual([1, true, 7]);
    expect(laval.expected[0]).toBe(Math.round(1763 * p.pace[0]));
    expect(laval.expected[0]).toBeLessThanOrEqual(laval.expected[1]);
    expect(m.find((x) => x.region === "Montréal")!.range).toEqual([2391, 2391]);
    expect(m.find((x) => x.region === "Longueuil")!.level).toBe("attendre");
    expect(playerRows([])[0].name).toBe("Laval, les deux clubs");
  });
});

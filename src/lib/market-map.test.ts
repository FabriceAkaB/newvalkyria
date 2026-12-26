import { describe, expect, it } from "vitest";

import { around, cityMarket, estimate } from "@/lib/market-map";

describe("carte du marché potentiel", () => {
  it("estime les filles de 8 à 14 ans à partir des deux tranches du recensement", () => expect(estimate(1000, 1000)).toBe(1400));
  it("range nos filles dans leur ville même écrite autrement, et compte celles sans ville", () => {
    const { cities, unplaced } = cityMarket([{ city: "blainville ", enrolled: true }, { city: "St-Jérôme", enrolled: false }, { city: "Ste-Thérèse", enrolled: true }, { city: "Ailleurs-sur-Lune", enrolled: true }, { city: null, enrolled: false }, { city: "Montréal", enrolled: true }]);
    expect(cities.filter((x) => x.region === "mtl").reduce((n, x) => n + x.enrolled, 0)).toBe(1);
    const c = (n: string) => cities.find((x) => x.name === n)!;
    expect([c("Blainville").enrolled, c("Saint-Jérôme").known, c("Sainte-Thérèse").enrolled, unplaced]).toEqual([1, 1, 1, 2]);
    expect(c("Blainville").girls).toBe(2210);
    expect(c("Rosemère").km).toBeLessThan(5);
  });
  it("garde le rayon ou la région choisie, l'île de Montréal à part", () => {
    const { cities } = cityMarket([{ city: "Blainville", enrolled: true }]);
    const small = around(cities, 15, null);
    const big = around(cities, 60, null);
    expect(small.list.some((c) => c.name === "Montréal")).toBe(false);
    expect(big.list[0].name).toBe("Laval");
    expect(around(cities, 15, "mtl").girls).toBeGreaterThan(65000);
    expect(around(cities, 15, "mtl").list.some((c) => c.name === "Saint-Laurent")).toBe(true);
    expect(around(cities, 15, "lan").list.some((c) => c.name === "Joliette")).toBe(true);
    expect(small.list.every((c) => c.km <= 15)).toBe(true);
    expect(small.empty.some((c) => c.name === "Blainville")).toBe(false);
    expect(big.girls).toBeGreaterThan(small.girls);
  });
});

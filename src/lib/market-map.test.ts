import { describe, expect, it } from "vitest";

import { around, cityMarket, estimate } from "@/lib/market-map";

describe("carte du marché potentiel", () => {
  it("estime les filles de 8 à 14 ans à partir des deux tranches du recensement", () => expect(estimate(1000, 1000)).toBe(1400));
  it("range nos filles dans leur ville même écrite autrement, et compte celles sans ville", () => {
    const { cities, unplaced } = cityMarket([{ city: "blainville ", enrolled: true }, { city: "St-Jérôme", enrolled: false }, { city: "Ste-Thérèse", enrolled: true }, { city: "Ailleurs-sur-Lune", enrolled: true }, { city: null, enrolled: false }]);
    const c = (n: string) => cities.find((x) => x.name === n)!;
    expect([c("Blainville").enrolled, c("Saint-Jérôme").known, c("Sainte-Thérèse").enrolled, unplaced]).toEqual([1, 1, 1, 2]);
    expect(c("Blainville").girls).toBe(2210);
    expect(c("Rosemère").km).toBeLessThan(5);
  });
  it("garde le rayon choisi, l'île de Montréal seulement si on la demande", () => {
    const { cities } = cityMarket([{ city: "Blainville", enrolled: true }]);
    const small = around(cities, 15, false);
    const big = around(cities, 60, true);
    expect(small.list.some((c) => c.name === "Montréal")).toBe(false);
    expect(big.list[0].name).toBe("Montréal");
    expect(small.list.every((c) => c.km <= 15)).toBe(true);
    expect(small.empty.some((c) => c.name === "Blainville")).toBe(false);
    expect(big.girls).toBeGreaterThan(small.girls);
  });
});

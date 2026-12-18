import { describe, expect, it } from "vitest";

import { christmasBagStatus, christmasBagUnitPrices, isChristmasBagOfferOpen } from "@/lib/christmas-bag-offer";

describe("offre de Noël du sac à dos (dernière chance du 17 déc.)", () => {
  it("10 sacs en tout à 45 $, ensuite le prix régulier", () => {
    expect(christmasBagUnitPrices(0, 1, 6576)).toEqual([4500]);
    expect(christmasBagUnitPrices(9, 2, 6576)).toEqual([4500, 6576]);
  });

  it("dit combien il en reste et ferme quand les 10 sont partis", () => {
    expect(christmasBagStatus(6, 6576, 0)).toMatchObject({ open: true, currentPriceCents: 4500, leftAtCurrentPrice: 4, leftAtChristmasPrice: 4 });
    expect(christmasBagStatus(10, 6576, 0)).toMatchObject({ open: false, leftAtChristmasPrice: 0 });
  });

  it("se termine le jeudi 17 décembre à minuit, heure de Montréal", () => {
    expect(isChristmasBagOfferOpen(new Date("2026-12-17T22:00:00-05:00").getTime())).toBe(true);
    expect(isChristmasBagOfferOpen(new Date("2026-12-18T00:00:00-05:00").getTime())).toBe(false);
  });
});

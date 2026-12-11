import { describe, expect, it } from "vitest";

import { christmasBagStatus, christmasBagUnitPrices, isChristmasBagOfferOpen } from "@/lib/christmas-bag-offer";

describe("offre de Noël du sac à dos", () => {
  it("les 10 premiers à 45 $, les 10 suivants à 55 $, puis le prix régulier", () => {
    expect(christmasBagUnitPrices(0, 1, 6576)).toEqual([4500]);
    expect(christmasBagUnitPrices(9, 2, 6576)).toEqual([4500, 5500]);
    expect(christmasBagUnitPrices(19, 2, 6576)).toEqual([5500, 6576]);
    expect(christmasBagUnitPrices(25, 1, 6576)).toEqual([6576]);
  });

  it("dit combien il en reste au prix affiché", () => {
    expect(christmasBagStatus(3, 6576, 0)).toMatchObject({ currentPriceCents: 4500, leftAtCurrentPrice: 7, leftAtChristmasPrice: 17 });
    expect(christmasBagStatus(12, 6576, 0)).toMatchObject({ currentPriceCents: 5500, leftAtCurrentPrice: 8, leftAtChristmasPrice: 8 });
    expect(christmasBagStatus(20, 6576, 0)).toMatchObject({ currentPriceCents: 6576, leftAtCurrentPrice: 0, leftAtChristmasPrice: 0 });
  });

  it("se termine le dimanche 13 décembre à minuit, heure de Montréal", () => {
    expect(isChristmasBagOfferOpen(new Date("2026-12-13T22:00:00-05:00").getTime())).toBe(true);
    expect(isChristmasBagOfferOpen(new Date("2026-12-14T00:00:00-05:00").getTime())).toBe(false);
  });
});

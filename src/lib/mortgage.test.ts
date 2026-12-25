import { describe, expect, it } from "vitest";
import { bankYears, DEFAULT_MORTGAGE, estimateMortgage, homeCost, minimumDown, monthlyRate, mortgageHorizons, normalizeMortgage, paymentFor, premiumRate, principalFor, safeMonths } from "@/lib/mortgage";

const m = { ...DEFAULT_MORTGAGE, debtsCents: 40_000 };
const pays = Array.from({ length: 18 }, (_, i) => ({ month: `${2027 + Math.floor((i + 4) / 12)}-${String(((i + 4) % 12) + 1).padStart(2, "0")}`, grossCents: 1_000_000, dividendCents: 100_000 }));

describe("capacité hypothécaire", () => {
  it("un taux canadien se compose deux fois par année ; prêt et paiement se répondent", () => {
    expect((1 + monthlyRate(0.05)) ** 12).toBeCloseTo(1.050625, 8);
    expect(principalFor(paymentFor(30_000_000, 0.05, 300), 0.05, 300)).toBeCloseTo(30_000_000, 2);
    // Référence connue : 100 000 $ à 5 % sur 25 ans = 581,60 $ par mois.
    expect(paymentFor(10_000_000, 0.05, 300) / 100).toBeCloseTo(581.6, 1);
    expect(principalFor(100, 0, 12)).toBe(1200);
  });
  it("mise de fonds minimale : l'exemple de la SCHL, 760 000 $ → 51 000 $ ; 20 % dès 1,5 M$", () => {
    expect([minimumDown(76_000_000), minimumDown(40_000_000), minimumDown(150_000_000)]).toEqual([5_100_000, 2_000_000, 30_000_000]);
  });
  it("primes de la SCHL : 4 %, 3,1 %, 2,8 %, rien à 20 % ; 0,2 point de plus après 25 ans", () => {
    expect([premiumRate(0.95, 25), premiumRate(0.9, 25), premiumRate(0.85, 25), premiumRate(0.8, 25)]).toEqual([0.04, 0.031, 0.028, 0]);
    expect(premiumRate(0.95, 30)).toBeCloseTo(0.042);
  });
  it("une maison de 400 000 $ : prime dans le prêt, taxe sur la prime comptant, revenu exigé aux deux ratios", () => {
    const h = homeCost(m, 40_000_000)!;
    expect([h.downCents, h.premiumCents, h.loanCents, h.premiumTaxCents]).toEqual([2_000_000, 1_520_000, 39_520_000, 151_620]);
    const test = paymentFor(39_520_000, 0.0685, 300) + 400_000 / 12 * 1 + 12_500;
    expect(h.neededCents).toBe(Math.ceil(Math.max(test / 0.39, (test + 40_000) / 0.44) * 12));
    expect(homeCost({ ...m, downCents: 1_000_000 }, 40_000_000)).toBeNull();
    expect(homeCost({ ...m, downCents: 8_000_000 }, 40_000_000)!.premiumCents).toBe(0);
  });
  it("30 ans avec une petite mise de fonds : seulement une première maison ou une maison neuve", () => {
    expect([homeCost({ ...m, years: 30 }, 40_000_000)!.years, homeCost({ ...m, years: 30, firstHome: true }, 40_000_000)!.years, homeCost({ ...m, years: 30, downCents: 8_000_000 }, 40_000_000)!.years]).toEqual([25, 30, 30]);
  });
  it("la plus grosse maison passe, 1 000 $ de plus ne passe pas", () => {
    for (const income of [6_000_000, 9_000_000, 11_500_000, 25_000_000, 45_000_000]) {
      const r = estimateMortgage(m, income)!;
      expect(r.neededCents).toBeLessThanOrEqual(income);
      expect(homeCost(m, r.priceCents + 100_000)!.neededCents).toBeGreaterThan(income);
      expect(r.limit).toBe("revenu");
    }
    expect(estimateMortgage(m, 100_000)).toBeNull();
    expect(estimateMortgage(m, 0)).toBeNull();
    expect(estimateMortgage({ ...m, downCents: 1_500_000 }, 20_000_000)).toMatchObject({ priceCents: 30_000_000, limit: "mise" });
    // Plus de dettes ou un taux plus haut : jamais une plus grosse maison.
    const base = estimateMortgage(m, 11_500_000)!.priceCents;
    expect(estimateMortgage({ ...m, debtsCents: 150_000 }, 11_500_000)!.priceCents).toBeLessThan(base);
    expect(estimateMortgage({ ...m, rate: 0.06 }, 11_500_000)!.priceCents).toBeLessThan(base);
  });
  it("taux de test : le plus haut entre 5,25 % et le taux + 2", () => {
    expect(estimateMortgage(m, 9_000_000)!.stressRate).toBeCloseTo(0.0685);
    expect(estimateMortgage({ ...m, rate: 0.03 }, 9_000_000)!.stressRate).toBeCloseTo(0.0525);
  });
  it("revenu compté : moyenne de deux ans, l'année la plus basse si ça baisse, rien d'inventé sans année d'avant", () => {
    const y = [{ year: 2027, grossCents: 9_000_000, dividendCents: 1_000_000 }, { year: 2028, grossCents: 12_000_000, dividendCents: 0 }];
    expect(bankYears(m, y).map((x) => [x.incomeCents, x.averageCents])).toEqual([[10_000_000, null], [12_000_000, 11_000_000]]);
    expect(bankYears({ ...m, declared: { "2026": 4_000_000 } }, y)[0].averageCents).toBe(7_000_000);
    expect(bankYears({ ...m, declared: { "2026": 20_000_000 } }, y)[0].averageCents).toBe(10_000_000);
    expect(bankYears({ ...m, countDividends: false }, y)[0].incomeCents).toBe(9_000_000);
  });
  it("délai prudent, et un vieux profil prend les nouvelles hypothèses", () => {
    expect([safeMonths({ ...m, bankMonths: 2 }), safeMonths({ ...m, bankMonths: 24 }), safeMonths(m)]).toEqual([4, 48, null]);
    const h = mortgageHorizons({ ...m, bankMonths: 3 }, pays);
    expect(h.map((x) => [x.months, x.enough])).toEqual([[4, false], [6, true], [12, true], [18, true], [24, null], [48, null]]);
    expect(h[0]).toMatchObject({ month: "2027-09", incomeCents: 13_200_000 });
    expect(mortgageHorizons(m, pays.map((p) => ({ ...p, grossCents: 0 })))).toEqual([]);
    expect(normalizeMortgage({ rate: null, years: 900, ltv: 0.8, heatingCents: null, countDividends: false })).toEqual(DEFAULT_MORTGAGE);
    expect(normalizeMortgage({ ...m, countDividends: false, declared: { "2026": 5, pirate: 3 } })).toMatchObject({ countDividends: false, declared: { "2026": 5 } });
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_MORTGAGE, estimateMortgage, monthlyRate, mortgageGaps, mortgageHorizons, normalizeMortgage, paymentFor, principalFor, safeMonths } from "@/lib/mortgage";

const m = { ...DEFAULT_MORTGAGE, rate: 0.045, downCents: 20_000_000, taxesCents: 30_000, heatingCents: 15_000, debtsCents: 40_000 };
const pays = Array.from({ length: 18 }, (_, i) => ({ month: `${2027 + Math.floor((i + 4) / 12)}-${String(((i + 4) % 12) + 1).padStart(2, "0")}`, grossCents: 1_000_000, dividendCents: 100_000 }));

describe("capacité hypothécaire", () => {
  it("un taux canadien se compose deux fois par année ; prêt et paiement se répondent", () => {
    expect((1 + monthlyRate(0.05)) ** 12).toBeCloseTo(1.050625, 8);
    expect(principalFor(paymentFor(30_000_000, 0.05, 300), 0.05, 300)).toBeCloseTo(30_000_000, 2);
    // Référence connue : 100 000 $ à 5 % sur 25 ans = 581,60 $ par mois.
    expect(paymentFor(10_000_000, 0.05, 300) / 100).toBeCloseTo(581.6, 1);
    expect(principalFor(100, 0, 12)).toBe(1200);
  });
  it("taux de test : le plus haut entre 5,25 % et le taux + 2 ; ABD et ATD, le plus serré gagne", () => {
    const r = estimateMortgage(m, 12_000_000)!;
    expect(r.stressRate).toBeCloseTo(0.065);
    expect(estimateMortgage({ ...m, rate: 0.03 }, 12_000_000)!.stressRate).toBeCloseTo(0.0525);
    expect(r.maxPaymentCents).toBe(Math.min(390_000 - 45_000, 440_000 - 45_000 - 40_000));
    expect(estimateMortgage({ ...m, debtsCents: 900_000 }, 12_000_000)).toMatchObject({ loanCents: 0, homeCents: 0, limit: "rien" });
    expect(estimateMortgage({ ...m, downCents: 1_000_000 }, 12_000_000)).toMatchObject({ loanCents: 4_000_000, limit: "mise" });
  });
  it("sans taux, aucun chiffre ; ce qui manque est nommé", () => {
    expect(estimateMortgage(DEFAULT_MORTGAGE, 12_000_000)).toBeNull();
    expect(mortgageGaps(DEFAULT_MORTGAGE)).toHaveLength(5);
    expect(normalizeMortgage({ rate: "x", years: 900, ltv: 1 })).toEqual(DEFAULT_MORTGAGE);
  });
  it("délai prudent : le double de la banque ; règle inconnue = rien n'est promis", () => {
    expect([safeMonths({ ...m, bankMonths: 2 }), safeMonths({ ...m, bankMonths: 24 }), safeMonths(m)]).toEqual([4, 48, null]);
    const h = mortgageHorizons({ ...m, bankMonths: 3 }, pays);
    expect(h.map((x) => [x.months, x.enough])).toEqual([[4, false], [6, true], [12, true], [18, true], [24, null], [48, null]]);
    expect(h[0]).toMatchObject({ month: "2027-09", incomeCents: 12_000_000 });
    expect(h[4].incomeCents).toBeNull();
    expect(mortgageHorizons({ ...m, countDividends: true }, pays)[2].incomeCents).toBe(13_200_000);
    expect(mortgageHorizons(m, pays.map((p) => ({ ...p, grossCents: 0 })))).toEqual([]);
  });
});

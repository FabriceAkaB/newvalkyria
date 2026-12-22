import { describe, expect, it } from "vitest";

import { installment, keptPerFriend, loyaltyCost, normalizeLoyalty, type LoyaltyBox } from "@/lib/loyalty-box";
import { launchOverview } from "@/lib/launch-overview";
import { defaultLaunch, launchMoney } from "@/lib/season-launch";
import { DEFAULT_SEASON_SETTINGS, seasonTotals } from "@/lib/season-budget";

const b: LoyaltyBox = { on: true, friends: 40, annual: 60, boxShare: 1, boxCents: 10_000, summerCents: 67_500, winterCents: 84_800, friendPct: 0.25, annualRebateCents: 10_000, payments: 7 };

describe("rabais ou box", () => {
  it("tout rabais, moitié-moitié, tout box", () => {
    expect(loyaltyCost(b, 0)).toEqual({ boxes: 0, welcomeCents: 675_000, rebateCents: 1_275_000, boxesCents: 0, rewardCents: 1_275_000 });
    expect(loyaltyCost(b, 0.5).rewardCents).toBe(1_137_500);
    expect(loyaltyCost(b, 1)).toMatchObject({ boxes: 100, rebateCents: 0, boxesCents: 1_000_000 });
    expect(keptPerFriend(b)).toBe(6_875);
    expect(keptPerFriend({ ...b, boxCents: null })).toBeNull();
  });
  it("les versements retombent sur le total", () => {
    const i = installment(b);
    expect(i.firstCents + i.eachCents * 6).toBe(152_300);
  });
  it("données abîmées : nettoyées, jamais comptées sans le vouloir", () => {
    expect(normalizeLoyalty(null)).toMatchObject({ on: false, friends: 0, boxCents: null });
    expect(normalizeLoyalty({ on: "oui", boxShare: 9, friends: -3, payments: 1 })).toMatchObject({ on: false, boxShare: 1, friends: 0, payments: 2 });
  });
  it("compté dans la saison : amies, rabais et box, sans doubler l'ancienne ligne de parrainage", () => {
    const t = seasonTotals([], DEFAULT_SEASON_SETTINGS);
    const d = { ...defaultLaunch("Été 2027"), discounts: [{ id: "parrainage", label: "Parrainage", cents: 99_999, families: 10, note: "" }] };
    const off = launchMoney(t, { ...d, discounts: [], loyalty: { ...b, on: false } });
    const on = launchMoney(t, { ...d, loyalty: { ...b, boxShare: 0.5 } });
    // Moins de ventes = moins de taxes, donc un peu moins de frais de carte.
    expect(off.leftCents - on.leftCents + off.taxFeeCents - on.taxFeeCents).toBe(675_000 + 1_137_500);
    const list = launchOverview(t, { ...d, loyalty: b }, launchMoney(t, { ...d, loyalty: b }));
    const side = (s: string) => list.filter((c) => c.side === s).reduce((x, c) => x + c.cents, 0);
    expect(side("in") - side("out")).toBe(launchMoney(t, { ...d, loyalty: b }).leftCents);
    expect(list.find((c) => c.key === "fidelite")!.cents).toBe(1_000_000);
  });
});

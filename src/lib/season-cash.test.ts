import { describe, expect, it } from "vitest";

import { per100, splitPay } from "@/lib/season-cash";

describe("combien JP se paye", () => {
  it("son salaire au complet quand la saison le permet, sinon ce qu'elle laisse", () => {
    expect(splitPay(15_000, 100_000)).toEqual({ payCents: 100_000, leftCents: 15_000 });
    expect(splitPay(-30_000, 100_000)).toEqual({ payCents: 70_000, leftCents: 0 });
    expect(splitPay(-120_000, 100_000)).toEqual({ payCents: 0, leftCents: -20_000 });
  });
  it("chaque 100 $ est réparti au complet", () => {
    const m = { revenueCents: 300_000, costCents: 130_001, taxOutCents: 0, jpSalaryCents: 100_000, catchUp: { totalCents: 20_000 }, leftCents: 49_999 };
    const p = per100(m)!;
    expect(p.reduce((s, x) => s + x.dollars, 0)).toBe(100);
    expect(p.find((x) => x.key === "toi")!.dollars).toBe(33);
    expect(p.some((x) => x.key === "taxes")).toBe(false);
    expect(per100({ ...m, leftCents: -150_000 })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { catalogCents, catalogId, catalogLeft, FUND_CATALOG, toFundIdea } from "./fund-catalog";
import { ideaPotential, normalizeIdeas } from "./fundraising";

describe("banque d'idées de financement", () => {
  it("chaque idée entre dans la boîte sans être coupée, et reste un maximum tant que le coût manque", () => {
    for (const c of FUND_CATALOG) {
      const raw = toFundIdea(c, 32);
      const [x] = normalizeIdeas([raw]);
      expect(x).toEqual({ ...raw, gifts: [] });
      if (c.perGirlCents !== null) expect(ideaPotential(x)).toEqual({ cents: catalogCents(c, 32), atMost: true });
      expect(c.before.length).toBeGreaterThan(10);
    }
    expect(new Set(FUND_CATALOG.map((c) => c.key)).size).toBe(FUND_CATALOG.length);
  });
  it("un mois plein du calendrier vaut bien 496 $", () => {
    const full = Array.from({ length: 31 }, (_, i) => i + 1).reduce((a, b) => a + b, 0);
    expect(full).toBe(496);
    expect(FUND_CATALOG.find((c) => c.key === "calendrier")!.perGirlCents).toBe((full / 2) * 100);
  });
  it("trois idées à lancer d'abord ; une idée gardée quitte la banque", () => {
    expect(catalogLeft([], 32).slice(0, 3).every((c) => c.pick)).toBe(true);
    expect(FUND_CATALOG.filter((c) => c.pick)).toHaveLength(3);
    expect(catalogLeft([{ id: catalogId("marraines") }], 32).some((c) => c.key === "marraines")).toBe(false);
  });
  it("aucune idée proposée n'est un tirage", () => {
    for (const c of FUND_CATALOG) expect(`${c.title} ${c.pitch} ${c.steps.join(" ")}`).not.toMatch(/tirage|loterie|billets? gagnant/i);
  });
});

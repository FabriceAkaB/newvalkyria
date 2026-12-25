import { describe, expect, it } from "vitest";

import { NEAR_TOWNS, nearTownFaq, SEO_REGIONS, venuesNear } from "@/lib/seo-regions";
import { KEYWORDS, keywordRows, mergeReadings, missingRows, nextBattles, normalizeReport, rankSummary, standing, type SocialReading } from "@/lib/visibility";

describe("notre rang sur Google", () => {
  const q = KEYWORDS[4].q;
  const r = (on: string, position: number | null) => ({ on, q, position, sites: ["a.ca", "b.ca", "c.ca", "d.ca"] });
  const row = (...x: ReturnType<typeof r>[]) => keywordRows(x).find((k) => k.q === q)!;
  it("compare au relevé d'avant, et dit qui est devant", () => {
    expect(row(r("2027-01-04", 2), r("2026-12-24", 5))).toMatchObject({ position: 2, move: 3, ahead: ["a.ca"] });
    expect([row(r("2027-01-04", 3), r("2026-12-24", null)).move, row(r("2027-01-04", null), r("2026-12-24", 3)).move, row(r("2026-12-24", 3)).move]).toEqual(["entre", "sorti", null]);
  });
  it("ne compte que les mots vraiment lus", () => {
    const rows = keywordRows([r("2026-12-24", 1), { on: "2026-12-24", q: KEYWORDS[0].q, position: null, sites: [] }]);
    expect(rankSummary(rows)).toMatchObject({ read: 2, first: 1, page1: 1 });
    expect(nextBattles(rows).map((x) => x.q)).toEqual([KEYWORDS[0].q]);
  });
  it("suit 10 recherches « filles », et dit si une absence vaut la peine", () => {
    expect(KEYWORDS.filter((k) => k.top).length).toBe(10);
    expect(new Set(KEYWORDS.map((k) => k.q)).size).toBe(KEYWORDS.length);
    const rows = keywordRows(["foot pour fille", "cours de soccer joliette"].map((x) => ({ on: "2026-12-24", q: x, position: null, sites: [] })));
    expect(missingRows(rows).map((x) => x.q)).toEqual(["cours de soccer joliette", "foot pour fille"]);
  });
  it("refuse un mot ou un compte inconnu, et remplace un relevé du même jour", () => {
    const n = normalizeReport({ ranks: [{ q, position: 2, sites: [] }, { q: "pizza", position: 1 }], social: [{ account: "Footie Elite", network: "instagram", followers: 10 }, { account: "X", network: "instagram", followers: 1 }] }, "2026-12-24");
    expect([n.ranks.length, n.social.length, n.errors.length]).toEqual([1, 1, 2]);
    expect(mergeReadings([r("2026-12-24", 9)], [r("2026-12-24", 2)], (x) => x.q).map((x) => x.position)).toEqual([2]);
  });
});

describe("notre place sur les réseaux", () => {
  const s = (account: string, followers: number, on = "2026-12-24"): SocialReading => ({ on, account, network: "instagram", followers });
  it("donne le rang, la moyenne des autres et le prochain à dépasser", () => {
    const x = standing("instagram", [s("New Valkyria", 40, "2026-12-01"), s("New Valkyria", 45), s("Footie Elite", 900), s("FC Boréal", 100), s("ASL pro Soccer", 20)]);
    expect(x).toMatchObject({ ours: 45, rank: 3, of: 4, average: 340, median: 100, next: { name: "FC Boréal" } });
  });
  it("un seul voisin lu ne fait pas un classement", () => {
    expect(standing("instagram", [s("New Valkyria", 6), s("Footie Elite", 9)])).toMatchObject({ rank: null, average: null, ours: 6 });
  });
});

describe("les pages des régions", () => {
  it("chaque ville sait où aller, et la page dit qu'on n'y a pas de gymnase", () => {
    for (const t of [...SEO_REGIONS.flatMap((r) => r.towns), ...NEAR_TOWNS.map((x) => x.name)]) expect(venuesNear(t).length, t).toBe(4);
    for (const t of NEAR_TOWNS) expect(nearTownFaq(t)[0].answer, t.name).toContain("n'a pas encore de gymnase");
    expect(new Set(NEAR_TOWNS.map((t) => t.text.join())).size).toBe(NEAR_TOWNS.length);
    expect(venuesNear("Joliette")[0].city).toBe("Terrebonne");
  });
  it("titres et descriptions tiennent dans Google", () => {
    for (const t of [...SEO_REGIONS, ...NEAR_TOWNS]) expect([t.title.length <= 62, t.description.length <= 200], t.slug).toEqual([true, true]);
  });
});

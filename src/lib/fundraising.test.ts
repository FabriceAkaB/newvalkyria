import { expect, it } from "vitest";

import { fundProject, ideaPotential, normalizeIdeas, raisedTotal, sortIdeas } from "@/lib/fundraising";

const ideas = normalizeIdeas([
  { id: "a", title: "Tirage", perGirlCents: 20_000, girls: 32, project: "V", gifts: [{ cents: 600, on: "2027-01-05" }, { cents: 400, on: "hier" }, { cents: -50 }] },
  { id: "b", title: "Refusée", perGirlCents: 90_000, girls: 32, status: "non", project: "V" },
  { id: "c", title: "Pas chiffrée", status: "bizarre" },
  { id: "d", title: "Vente", perGirlCents: 30_000, girls: 32, costCents: 100_000 },
  { title: "" }
]);

it("ce qu'une idée peut rapporter, sans cacher un coût inconnu", () => {
  expect(ideas).toHaveLength(4);
  expect(ideaPotential(ideas[0])).toEqual({ cents: 640_000, atMost: true });
  expect(ideaPotential(ideas[3])).toEqual({ cents: 860_000, atMost: false });
  expect(ideaPotential(ideas[2])).toBeNull();
  expect(ideas[2].status).toBe("idee");
});
it("les plus payantes d'abord, les refusées à la fin ; seul l'argent ramassé compte dans le total", () => {
  expect(sortIdeas(ideas).map((x) => x.id)).toEqual(["d", "a", "c", "b"]);
  expect(raisedTotal(ideas)).toBe(1_000);
});
it("le projet : objectif sans les idées refusées, et ce que chaque famille paie déjà en moins", () => {
  const p = fundProject("V", ideas, 32);
  expect(p).toMatchObject({ goalCents: 640_000, raisedCents: 1_000, offPerGirlCents: 31, pct: 0 });
  expect(ideas[0].gifts.map((g) => g.on)).toEqual(["2027-01-05", ""]);
  expect(fundProject("X", ideas, 0)).toMatchObject({ goalCents: 0, raisedCents: 0, offPerGirlCents: 0, pct: 0 });
});

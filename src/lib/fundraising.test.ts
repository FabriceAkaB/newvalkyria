import { expect, it } from "vitest";

import { ideaPotential, normalizeIdeas, raisedTotal, sortIdeas } from "@/lib/fundraising";

const ideas = normalizeIdeas([
  { id: "a", title: "Tirage", perGirlCents: 20_000, girls: 32, raisedCents: 1_000 },
  { id: "b", title: "Refusée", perGirlCents: 90_000, girls: 32, status: "non" },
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

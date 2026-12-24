import { describe, expect, it } from "vitest";

import type { ExperienceNode } from "@/lib/customer-journey-repo";
import { experienceTotals, inOrder, pairOf, seasonExperience } from "@/lib/launch-experience";

const node = (id: string, over: Partial<ExperienceNode>): ExperienceNode => ({ id, parent_id: "s", sort_order: 1, kind: "droit", title: id, detail: null, status: "prevu", where_ref: null, improve_for: null, audience: "enfant", ...over }) as ExperienceNode;

describe("expérience client du lancement", () => {
  it("montre ce qui est promis pour la saison, les retards d'abord, jamais les saisons suivantes", () => {
    const list = seasonExperience([node("s", { parent_id: null, title: "1. Visite" }), node("a", { improve_for: "Été 2027" }), node("b", { improve_for: "Cette saison", status: "en-cours" }), node("c", { improve_for: "Hiver 2027-2028" }), node("d", { improve_for: "Été 2027", status: "en-place" })], "Été 2027");
    expect(list).toHaveLength(1);
    expect(list[0].todo.map((t) => [t.node.id, t.before, t.step])).toEqual([["b", true, "1. Visite"], ["a", false, "1. Visite"]]);
    expect([list[0].done, list[0].inPlace, experienceTotals(list).todo]).toEqual([1, 1, 2]);
  });
  it("jumelle les deux saisons de l'année", () => {
    expect([pairOf("Été 2027"), pairOf("Hiver 2027-2028"), pairOf("Sans saison"), pairOf("Automne 2027")]).toEqual(["Hiver 2027-2028", "Été 2027", null, null]);
    expect(inOrder({ season: "Hiver 2027-2028" }, { season: "Été 2027" })[0].season).toBe("Été 2027");
  });
});

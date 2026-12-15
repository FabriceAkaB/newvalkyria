import { describe, expect, it } from "vitest";

import { bulletinKey, isHeldForFamily, parseConfirmedBulletins, parseHeldBulletins } from "@/lib/bulletin-report";

describe("bulletins retenus par JP et confirmés un par un", () => {
  it("lit la liste des périodes retenues, rien d'autre", () => {
    expect(parseHeldBulletins('["mi-saison"]')).toEqual(["mi-saison"]);
    expect(parseHeldBulletins('["mi-saison","x"]')).toEqual(["mi-saison"]);
    expect(parseHeldBulletins("pas du json")).toEqual([]);
    expect(parseHeldBulletins(null)).toEqual([]);
  });
  it("un bulletin retenu s'ouvre seulement une fois confirmé", () => {
    const held = parseHeldBulletins('["mi-saison"]');
    const confirmed = parseConfirmedBulletins(JSON.stringify([bulletinKey("a", "mi-saison")]));
    expect(isHeldForFamily(held, confirmed, "a", "mi-saison")).toBe(false);
    expect(isHeldForFamily(held, confirmed, "b", "mi-saison")).toBe(true);
    expect(isHeldForFamily(held, confirmed, "b", "fin-saison")).toBe(false);
    expect(isHeldForFamily([], new Set(), "b", "mi-saison")).toBe(false);
  });
});

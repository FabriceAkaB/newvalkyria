import { describe, expect, it } from "vitest";

import { bulletinKey, bulletinReadiness, familyPeriod, parseFamilyComment, shownWellbeing, isHeldForFamily, parseConfirmedBulletins, parseHeldBulletins } from "@/lib/bulletin-report";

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
  it("règle des 6 pratiques : pas de bulletin pour une arrivée récente", () => {
    expect(bulletinReadiness(1, 6).ready).toBe(true);
    expect(bulletinReadiness(4, 5)).toMatchObject({ ready: false, message: "Pas de bulletin cette fois : 5 pratiques sur 6 (arrivée récente)" });
    expect(bulletinReadiness(0, 8).ready).toBe(false);
    expect(bulletinReadiness(4).ready).toBe(true);
  });
  it("bien-être : toute question avec au moins une réponse s'affiche, rien n'est effacé", () => {
    expect(shownWellbeing([{ key: "a", count: 5 }, { key: "b", count: 1 }, { key: "c", count: 0 }]).map((w) => w.key)).toEqual(["a", "b"]);
  });
  it("famille : fin de saison seulement une fois la saison finie", () => {
    expect(familyPeriod("automne-hiver-2026", "2026-12-16")).toBe("mi-saison");
    expect(familyPeriod("automne-hiver-2026", "2027-04-18")).toBe("fin-saison");
  });
  it("mot pour la famille découpé en rubriques", () => {
    const t = "Elle progresse.\n\nPour la 2e partie de la saison, nous attendons de Sofia :\nÀ travailler\n• Sa force.\n• Parler.\nÀ continuer\n• A.\n• B.\n• C.\n\nSon super pouvoir : sa force. Vraiment.";
    expect(parseFamilyComment(t)).toEqual({ intro: "Elle progresse.", work: ["Sa force.", "Parler."], keep: ["A.", "B.", "C."], superpower: "sa force. Vraiment." });
    expect(parseFamilyComment("Juste un mot.")).toEqual({ intro: "Juste un mot.", work: [], keep: [], superpower: null });
  });
});

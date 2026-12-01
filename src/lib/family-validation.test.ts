import { describe, expect, it } from "vitest";

import { FAMILY_PAGES, readChecks, safeFamilyPath } from "@/lib/family-validation";

describe("validation de l'espace client", () => {
  it("rien de noté : toutes les pages à voir ; une valeur abîmée est ignorée", () => {
    expect(Object.values(readChecks(null)).every((c) => c.state === "a-voir")).toBe(true);
    expect(readChecks({ espace: { state: "valide", note: "ok", at: "x" }, points: { state: "n'importe quoi" } })).toMatchObject({ espace: { state: "valide", note: "ok" }, points: { state: "a-voir" } });
  });
  it("seulement les pages de l'espace famille", () => {
    expect(safeFamilyPath("/compte/points")).toBe("/compte/points");
    for (const p of ["https://ailleurs.com", "//ailleurs.com", "/admin", "/compte/../admin", null]) expect(safeFamilyPath(p)).toBe("/compte");
    expect(new Set(FAMILY_PAGES.map((p) => p.key)).size).toBe(FAMILY_PAGES.length);
  });
});

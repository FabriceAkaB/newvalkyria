import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("entrer dans l'espace famille ou en sortir", () => {
  it.each(["account-auth-form", "family-account-forms", "family-app-nav"])("%s charge la page au complet, jamais router.push", (name) => {
    const source = readFileSync(`src/components/${name}.tsx`, "utf8");
    expect(source).toContain("openFamilyPage(");
    expect(source).not.toMatch(/router\.(push|replace)\(/);
  });
});

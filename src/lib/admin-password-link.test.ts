import { describe, expect, it } from "vitest";

import { adminPasswordProblem, linkUsable, parseLinkRow } from "./admin-password-link";

describe("lien de mot de passe de la gérante", () => {
  it("accepte un mot de passe simple, refuse le trop court et le trop facile", () => {
    expect(adminPasswordProblem("cafe-terrain-7")).toBeNull();
    expect(adminPasswordProblem("court1")).toContain("8");
    for (const p of ["12345678", "aaaaaaaa", "Christine1", "valkyria2026", "New-Valkyria1", "motdepasse1", "soccer2026"]) expect(adminPasswordProblem(p)).toContain("Trop facile");
  });
  it("le lien ne sert que pour le bon jeton, avant l'échéance, et seulement pour la gérante", () => {
    const row = parseLinkRow(JSON.stringify({ hash: "h", role: "gerante", expiresAt: "2026-12-21T12:00:00Z" }));
    const before = Date.parse("2026-12-21T11:00:00Z");
    expect(linkUsable(row, "h", before)).toBe(true);
    expect(linkUsable(row, "x", before)).toBe(false);
    expect(linkUsable(row, "h", Date.parse("2026-12-21T12:00:00Z"))).toBe(false);
    expect(parseLinkRow(JSON.stringify({ hash: "h", role: "admin", expiresAt: "2026-12-21T12:00:00Z" }))).toBeNull();
    expect(parseLinkRow("cassé")).toBeNull();
  });
});

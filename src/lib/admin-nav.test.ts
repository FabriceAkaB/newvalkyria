import { describe, expect, it } from "vitest";

describe("recherche de pages", () => {
  it("trouve une page par son nom sans accents, et cache à la gérante ce qui est réservé", async () => {
    const { searchPages } = await import("@/lib/admin-nav");
    expect(searchPages("adversaires", "admin").some((h) => h.href === "/admin/matchs/adversaires")).toBe(true);
    expect(searchPages("tresorerie", "admin").some((h) => h.href === "/admin/revenus/tresorerie")).toBe(true);
    expect(searchPages("tresorerie", "gerante").some((h) => h.href === "/admin/revenus/tresorerie")).toBe(false);
    expect(searchPages("x", "admin")).toEqual([]);
  });
});

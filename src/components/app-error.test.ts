import { describe, expect, it } from "vitest";
import { isStaleVersionError } from "./app-error";

describe("isStaleVersionError", () => {
  it("reconnaît une page ouverte avant une mise à jour du site", () => {
    expect(isStaleVersionError({ name: "ChunkLoadError", message: "Loading chunk 123 failed." })).toBe(true);
    expect(isStaleVersionError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isStaleVersionError(new TypeError("Failed to fetch dynamically imported module: https://x/_next/a.js"))).toBe(true);
  });
  it("ne recharge pas pour une vraie erreur du code", () => {
    expect(isStaleVersionError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(isStaleVersionError(null)).toBe(false);
  });
});

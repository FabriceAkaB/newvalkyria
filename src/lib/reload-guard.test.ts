import { describe, expect, it } from "vitest";

import { createReloadGuard } from "./reload-guard";

describe("coupe-circuit des rechargements", () => {
  it("arrête une boucle (une page toutes les 9 secondes), jamais une famille qui navigue", () => {
    const blocked = createReloadGuard();
    const loop = Array.from({ length: 65 }, (_, i) => blocked("a /compte/progression", i * 9200));
    expect(loop.slice(0, 40).some(Boolean)).toBe(false);
    expect(loop.at(-1)).toBe(true);
    expect(blocked("a /compte/horaire", 500_000)).toBe(false);
    expect(blocked("b /compte/progression", 500_000)).toBe(false);
  });
  it("repart à zéro après la fenêtre", () => {
    const blocked = createReloadGuard(2, 1000);
    expect([0, 1, 2, 3, 1000].map((t) => blocked("a", t))).toEqual([false, false, true, true, false]);
  });
});

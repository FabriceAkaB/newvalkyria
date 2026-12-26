import { describe, expect, it } from "vitest";

import { readKept, writeKept } from "@/lib/kept-draft";

const store = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("texte gardé sur l'appareil", () => {
  const empty = { name: "", city: "" };
  it("revient après un rechargement, et part une fois enregistré", () => {
    const s = store();
    writeKept(s, "club", empty, { name: "ESM", city: "Laval" });
    expect(readKept(s, "club", empty)).toEqual({ name: "ESM", city: "Laval" });
    writeKept(s, "club", empty, empty);
    expect(s.m.size).toBe(0);
  });
  it("ne remplace jamais une fiche changée depuis par quelqu'un d'autre, ni après 7 jours", () => {
    const s = store();
    writeKept(s, "c", { tel: "1" }, { tel: "2" }, 0);
    expect(readKept(s, "c", { tel: "9" }, 1)).toEqual({ tel: "9" });
    expect(readKept(s, "c", { tel: "1" }, 1)).toEqual({ tel: "2" });
    expect(readKept(s, "c", { tel: "1" }, 8 * 86_400_000)).toEqual({ tel: "1" });
  });
  it("une mémoire brisée ou absente ne bloque rien", () => {
    const s = store();
    s.m.set("nv-brouillon:x", "{");
    expect([readKept(s, "x", 1), readKept(null, "x", 2)]).toEqual([1, 2]);
    expect(() => writeKept({ ...s, setItem: () => { throw new Error("plein"); } }, "x", 1, 2)).not.toThrow();
  });
});

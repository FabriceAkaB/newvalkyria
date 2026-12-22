import { describe, expect, it } from "vitest";

import { normalizeLaunch } from "@/lib/season-launch";
import { BOX_POST, chooseSupplier, landed, optionById, optionsFor, priceAt, SUPPLIER_OPTIONS, yearsPlan } from "@/lib/supplier-options";

const base = { estimate: false, supplier: "", url: "", quality: "", note: "", for: "joueuse", buy: null };
const kit = [
  { ...base, id: "chandail", name: "Chandail", unitCents: null },
  { ...base, id: "short", name: "Short", unitCents: null }
];

describe("fournisseurs de la trousse", () => {
  it("chaque fournisseur a un lien sûr, un identifiant unique et des paliers en ordre", () => {
    expect(new Set(SUPPLIER_OPTIONS.map((x) => x.id)).size).toBe(SUPPLIER_OPTIONS.length);
    for (const x of SUPPLIER_OPTIONS) {
      expect(x.url).toMatch(/^https:\/\//);
      expect(x.tiers.map((t) => t[0])).toEqual([...x.tiers.map((t) => t[0])].sort((a, b) => a - b));
    }
    for (const id of ["chandail", "bas", "boite", "cadeau"]) expect(optionsFor(id).length).toBeGreaterThanOrEqual(3);
  });
  it("prend le palier de la quantité, le premier sous le minimum, rien si le prix est à demander", () => {
    const m = optionById("marshal")!;
    expect([priceAt(m, 5), priceAt(m, 200), priceAt(m, 500)]).toEqual([1525, 1380, 1235]);
    expect(priceAt(optionById("brothersbox")!, 500)).toBeNull();
  });
  it("ajoute transport, douane et taxes", () => {
    expect(landed({ priceCents: 1000, shipCents: 200, duty: 0.18 })).toEqual({ priceCents: 1000, shipCents: 200, dutyCents: 180, taxCents: 207, totalCents: 1587 });
  });
  it("un ensemble met le short à 0 $, un chandail seul le remet à trouver", () => {
    const set = chooseSupplier(kit, "chandail", optionById("chengyun")!, 100);
    expect(set[1].unitCents).toBe(0);
    expect(set[0].unitCents).toBe(landed(set[0].buy!).totalCents);
    expect(chooseSupplier(set, "chandail", optionById("marshal")!, 100)[1].unitCents).toBeNull();
  });
  it("plusieurs saisons : la réserve n'est achetée qu'une fois par couleur, un prix inconnu est nommé", () => {
    const p = yearsPlan([{ ...base, id: "a", name: "A", unitCents: 1000 }, { ...base, id: "b", name: "B", unitCents: null }], null, 200, 6);
    expect(p).toEqual({ perGirlCents: 1000, bought: 1240, totalCents: 1_240_000, missing: ["B"] });
  });
  it("poste : carburant et taxes compris, une plus grande boîte coûte plus cher", () => {
    expect(BOX_POST.ecusson).toBe(4039);
    expect(BOX_POST.simple).toBeLessThan(BOX_POST.rectangle);
    expect(BOX_POST.rectangle).toBeLessThan(BOX_POST.ecusson);
    for (const x of optionsFor("boite")) expect(x.postCents).toBeGreaterThan(0);
  });
  it("le coût enregistré est toujours recalculé d'après l'achat", () => {
    const d = normalizeLaunch({ products: [{ id: "x", name: "X", unitCents: 1, buy: { optionId: "marshal", priceCents: 1000, shipCents: 200, duty: 0.18 } }] }, "Été 2027");
    expect(d.products[0].unitCents).toBe(1587);
  });
});

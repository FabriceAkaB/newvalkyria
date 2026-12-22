import { describe, expect, it } from "vitest";

import { computeLaunch, normalizeInputs } from "@/lib/launch-calculator";
import { bestMoves, chooseBox, currentBox, launchOverview, simulateBoxes } from "@/lib/launch-overview";
import { DEFAULT_SEASON_SETTINGS, seasonTotals } from "@/lib/season-budget";
import { defaultLaunch, launchMoney } from "@/lib/season-launch";

const fiche = (id: string, name: string, extra: object) => {
  const inputs = normalizeInputs({ season: "Été 2027", priceCents: 67_500, capacity: 40, sessions: 20, hoursPerSession: 1.5, fieldMode: "hourly", fieldHourlyCents: 5_000, coachLines: [{ name: "", hours: null, hourlyCents: 4_000 }, { name: "", hours: null, hourlyCents: 3_000 }], marketingCents: 10_000, insuranceCents: 5_000, ...extra } as never);
  return { id, name, inputs, results: computeLaunch(inputs, "2026-12-22") };
};
const totals = seasonTotals([fiche("a", "Rosemère", {}), fiche("b", "Montréal", { fieldHourlyCents: 9_000 }), fiche("c", "Camp", { format: "camp", weeks: 8, perWeek: 60, daysPerWeek: 5, priceCents: 25_000, capacity: 480 })], { ...DEFAULT_SEASON_SETTINGS, fill: "method", jpSalaryCents: 10_000_000 });
const d = defaultLaunch("Été 2027");
const m = launchMoney(totals, d);
const list = launchOverview(totals, d, m);
const get = (k: string) => list.find((c) => c.key === k)!;

describe("coûts et entrées par catégorie", () => {
  it("les catégories retombent exactement sur le résultat", () => {
    const side = (s: string) => list.filter((c) => c.side === s).reduce((t, c) => t + c.cents, 0);
    expect(side("in")).toBe(m.revenueCents);
    expect(side("in") - side("out")).toBe(m.leftCents);
  });
  it("taxes : en plus du prix elles ne coûtent que leurs frais de carte, comprises elles sortent de ce qui rentre", () => {
    expect(m.taxCents).toBe(Math.round(m.revenueCents * 0.14975));
    expect(m.taxOutCents).toBe(0);
    const inside = { ...d, taxes: "comprises" as const };
    const mi = launchMoney(totals, inside);
    expect(mi.revenueCents - mi.taxOutCents).toBe(Math.round(mi.revenueCents / 1.14975));
    const l = launchOverview(totals, inside, mi);
    const side = (x: string) => l.filter((c) => c.side === x).reduce((t, c) => t + c.cents, 0);
    expect(side("in") - side("out")).toBe(mi.leftCents);
    // Remettre les prix avant taxes rapporte exactement l'effet annoncé.
    expect(l.find((c) => c.key === "taxes")!.options[0].effectCents).toBe(m.leftCents - mi.leftCents);
  });
  it("le détail d'une catégorie s'additionne", () => {
    for (const k of ["programmes", "camps", "terrain", "coachs", "autres", "trousse", "pub", "materiel"]) expect([k, get(k).rows.reduce((t, r) => t + (r.cents ?? 0), 0)]).toEqual([k, get(k).cents]);
  });
  it("chaque palier propose au moins 3 solutions, la plus payante d'abord", () => {
    for (const c of list) {
      // Une mise en garde (effet négatif) n'est pas une solution.
      expect(c.options.filter((o) => (o.effectCents ?? 0) >= 0).length, c.key).toBeGreaterThanOrEqual(3);
      const pos = c.options.map((o) => o.effectCents).filter((x): x is number => x !== null && x > 0);
      expect(pos).toEqual([...pos].sort((a, b) => b - a));
    }
  });
  it("vise le site le plus cher, prévient quand il y a trop d'enfants par coach", () => {
    expect(get("terrain").options.some((o) => o.title.includes("Camp") || o.title.includes("Montréal"))).toBe(true);
    const warn = get("coachs").options.find((o) => o.title.startsWith("Un coach de plus"))!;
    expect(warn.why).toContain("30 enfants");
    expect(warn.effectCents).toBeLessThan(0);
  });
  it("simule chaque boîte : minimum du fournisseur payé, la plus payante en premier, sans changer le plan", () => {
    const before = JSON.stringify(d);
    const s = simulateBoxes(totals, d, {}, null);
    expect(JSON.stringify(d)).toBe(before);
    expect(s.find((x) => x.id === "fengsheng")!.ordered).toBe(300);
    expect(s.find((x) => x.id === "fussen")!.ordered).toBeLessThan(300);
    expect(s.map((x) => x.leftCents)).toEqual(s.map((x) => x.leftCents).sort((a, b) => b - a));
    const [a, b] = s;
    expect(a.leftCents - b.leftCents).toBe(b.totalCents - a.totalCents);
  });
  it("passe d'une boîte à l'autre et revient sans rien laisser derrière", () => {
    const go = (from: typeof d, id: string) => ({ ...from, ...chooseBox(from, id, 200) });
    const box = (x: typeof d) => x.products.find((p) => p.id === "boite")!;
    const luxe = go(d, "fussen");
    const rect = go(luxe, "fengsheng");
    expect([currentBox(rect), box(rect).qty]).toEqual(["fengsheng", 300]);
    expect(go(rect, "fussen")).toEqual(luxe);
    const crest = go(rect, "ecusson");
    expect([currentBox(crest), box(crest).qty, box(crest).supplier]).toEqual(["ecusson", null, ""]);
    expect(rect.products.filter((p) => p.id !== "boite")).toEqual(d.products.filter((p) => p.id !== "boite"));
    expect(go(rect, "inconnue")).toEqual(rect);
  });
  it("dépenses et revenus vont du plus gros au plus petit, le détail aussi", () => {
    const desc = (xs: number[]) => expect(xs).toEqual([...xs].sort((a, b) => b - a));
    for (const side of ["in", "out"]) desc(list.filter((c) => c.side === side).map((c) => c.cents));
    for (const c of list) desc(c.rows.map((r) => Math.abs(r.cents ?? 0)));
  });
  it("les meilleures idées viennent de catégories différentes", () => {
    const b = bestMoves(list);
    expect(new Set(b.map((x) => x.category)).size).toBe(b.length);
  });
});

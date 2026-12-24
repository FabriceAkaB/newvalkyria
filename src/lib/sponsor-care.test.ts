import { describe, expect, it } from "vitest";

import { CARE_START, careProgress, EMPTY_CARE, readCare, touchesOf, TOUCHES, touchText } from "@/lib/sponsor-care";

const giard = { id: "s1", name: "Giard CPA", contact: "Sara-Ève Audet", since: "2026-10-14" };
describe("prendre soin des commanditaires", () => {
  it("chaque commanditaire reçoit la même suite, et rien n'est en retard avant le début", () => {
    const t = touchesOf([giard], EMPTY_CARE, "2026-12-23");
    expect(t).toHaveLength(TOUCHES.length);
    expect(t[0]).toMatchObject({ due: CARE_START, state: "bientot" });
    expect(careProgress(t)).toMatchObject({ done: 0, late: 0, total: TOUCHES.length });
    expect(t.at(-1)!.due).toBe("2027-12-18");
  });
  it("un commanditaire arrivé en novembre a son renouvellement un an plus tard", () => {
    const t = touchesOf([{ ...giard, since: "2027-11-15" }], EMPTY_CARE, "2027-11-15");
    expect(t.find((x) => x.key.endsWith("renouvellement"))!.due).toBe("2028-11-01");
  });
  it("coche, déplace, ajoute, et dit la prochaine attention", () => {
    const care = readCare(JSON.stringify({ touches: { "s1|merci-appel": { done: "2027-01-05", note: "Aime le rose" }, "s1|post-presentation": { due: "2027-01-20" }, x: 3 }, custom: [{ id: "c1", sponsorId: "s1", title: "Un gâteau", due: "2027-01-10", kind: "zzz" }, { id: "c2" }] }));
    const t = touchesOf([giard], care, "2027-01-12");
    expect(careProgress(t)).toMatchObject({ done: 1, late: 1, total: TOUCHES.length + 1 });
    expect(careProgress(t).next).toMatchObject({ title: "Un gâteau", kind: "message", state: "retard" });
    expect(t.find((x) => x.key === "s1|post-presentation")!.due).toBe("2027-01-20");
  });
  it("le texte prêt salue par le prénom et ne parle jamais d'argent", () => {
    for (const x of touchesOf([giard], EMPTY_CARE, "2027-01-01")) {
      const text = touchText(x, giard.contact);
      if (x.kind === "message") expect(text).toContain("Bonjour Sara-Ève,");
      expect(text ?? "").not.toMatch(/\$|rabais|prix/i);
    }
  });
});

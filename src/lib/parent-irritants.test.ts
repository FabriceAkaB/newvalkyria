import { describe, expect, it } from "vitest";

import { PARENT_IRRITANTS, commitments, readIrritantState, stats, taskDueFor } from "@/lib/parent-irritants";

describe("problèmes des parents", () => {
  it("chaque solution a un identifiant unique", () => {
    const ids = PARENT_IRRITANTS.flatMap((i) => i.solutions.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(PARENT_IRRITANTS.map((i) => i.id)).size).toBe(PARENT_IRRITANTS.length);
  });

  it("lit l'état en ignorant ce qui est mal formé", () => {
    const s = readIrritantState(JSON.stringify({ picks: { "groupes-12": { choice: "oui", when: "ete-2027" }, x: { choice: "peut-etre" } }, custom: [{ id: "perso-1", irritantId: "tard", axis: "chose", text: "  Finir à 20 h  " }, { id: "perso-2", irritantId: "inconnu", axis: "chose", text: "a" }] }));
    expect(Object.keys(s.picks)).toEqual(["groupes-12"]);
    expect(s.custom.map((c) => c.text)).toEqual(["Finir à 20 h"]);
    expect(readIrritantState("pas du json")).toEqual({ picks: {}, custom: [] });
  });

  it("range les engagements par moment et compte les choix", () => {
    const s = readIrritantState({ picks: { "groupes-12": { choice: "oui", when: "hiver-2027-2028" }, "tard-vagues": { choice: "oui" }, "prix-seance": { choice: "non" } }, custom: [] });
    const c = commitments(s);
    expect(c.find((x) => x.when === "ete-2027")!.items.map((i) => i.solution.id)).toEqual(["tard-vagues"]);
    expect(c.find((x) => x.when === "hiver-2027-2028")!.items.map((i) => i.solution.id)).toEqual(["groupes-12"]);
    const st = stats(s);
    expect([st.oui, st.non, st.plusTard, st.open + 3]).toEqual([2, 1, 0, st.total]);
    expect(taskDueFor("maintenant", "2026-12-18")).toBe("2026-12-18");
    expect(taskDueFor(undefined, "2026-12-18")).toBe("2027-01-15");
  });
});

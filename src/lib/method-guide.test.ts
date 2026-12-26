import { describe, expect, it } from "vitest";

import { buildGuide, GUIDE_THEMES } from "@/lib/method-guide";
import { PARENT_IRRITANTS, readIrritantState } from "@/lib/parent-irritants";

const custom = (id: string, irritantId: string, text: string) => ({ id, irritantId, axis: "chose", text });
const state = readIrritantState({
  picks: {
    "ton-dire": { choice: "oui", when: "pratiques" },
    "horaire-raison": { choice: "deja" },
    "formule-une": { choice: "oui", when: "ete-2027" },
    "horaire-texto": { choice: "plus-tard" },
    "club-million": { choice: "non" },
    a: { choice: "deja" },
    b: { choice: "oui", when: "maintenant" },
    c: { choice: "oui", when: "ete-2027" }
  },
  custom: [custom("a", "annulations", "Réglé par les 2 pratiques de réserve."), custom("b", "tard", "Demander à l'École des Falaises de commencer plus tôt."), custom("c", "voyages", "Une cagnotte visible.")]
});

describe("guide « Notre façon de faire »", () => {
  it("sépare ce qu'on continue, ce qu'on commence, ce qui attend et ce qu'on ne fait pas", () => {
    const g = buildGuide(state);
    const texts = (k: "keep" | "start") => g.sections.flatMap((s) => s[k].map((i) => i.id)).filter(Boolean);
    expect(texts("keep").sort()).toEqual(["formule-une", "horaire-raison"]);
    expect(texts("start").sort()).toEqual(["b", "c", "ton-dire"]);
    expect(g.later.map((i) => i.id)).toEqual(["horaire-texto"]);
    expect(g.never.map((i) => i.id)).toEqual(["club-million"]);
    expect(g.counts.byMoment).toEqual({ maintenant: 2, "ete-2027": 1, "hiver-2027-2028": 0 });
  });
  it("pour un nouveau lieu, enlève ce qui est propre à un endroit ou au voyage", () => {
    expect(buildGuide(state, { venue: true }).sections.flatMap((s) => s.start.map((i) => i.id))).toEqual(["ton-dire"]);
  });
  it("ne perd aucune décision : chaque problème de la fiche a un thème", () => {
    for (const i of PARENT_IRRITANTS) {
      const s = i.solutions.find((x) => !/^(garder )/i.test(x.text) && x.id !== "communication-fermer")!;
      const g = buildGuide(readIrritantState({ picks: { [s.id]: { choice: "oui", when: "ete-2027" } } }));
      expect(g.counts.start, i.id).toBe(1);
    }
    expect(new Set(GUIDE_THEMES.map((t) => t.key)).size).toBe(GUIDE_THEMES.length);
  });
});

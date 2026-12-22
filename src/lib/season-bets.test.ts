import { describe, expect, it } from "vitest";

import { DEFAULT_LOYALTY, normalizeLoyalty } from "@/lib/loyalty-box";
import { boxVerdict, EMPTY_ACTUAL, quizVerdict, type FunnelCount } from "@/lib/season-bets";

const c = (matureRequests: number, matureSigned: number): FunnelCount => ({ requests: matureRequests, trials: 0, signed: matureSigned, matureRequests, matureSigned });
const box = (actual: object) => ({ ...DEFAULT_LOYALTY, summerCents: 67_500, winterCents: 84_800, actual: { ...EMPTY_ACTUAL, ...actual } });
const KIT = 11_333;

describe("les paris de la saison", () => {
  it("quiz : pas de verdict sans assez de demandes, ni quand la lecture a raté", () => {
    expect(quizVerdict({ quiz: c(19, 10), form: c(50, 10) }).verdict).toBe("trop-tot");
    // Trop peu à comparer : le but écrit d'avance, une inscription sur quatre.
    expect(quizVerdict({ quiz: c(40, 10), form: c(3, 3) })).toMatchObject({ verdict: "marche", why: expect.stringContaining("but de 25 %") });
    expect(quizVerdict({ quiz: c(40, 4), form: c(3, 0) }).verdict).toBe("arreter");
    expect(quizVerdict(null).verdict).toBe("inconnu");
  });
  it("quiz : comparé à l'ancien formulaire", () => {
    expect(quizVerdict({ quiz: c(40, 12), form: c(50, 10) }).verdict).toBe("marche");
    expect(quizVerdict({ quiz: c(40, 6), form: c(50, 10) }).verdict).toBe("ajuster");
    expect(quizVerdict({ quiz: c(40, 2), form: c(50, 10) }).verdict).toBe("arreter");
    expect(quizVerdict({ quiz: c(40, 0), form: c(50, 0) }).verdict).toBe("arreter");
  });
  it("box : rien n'est jugé tant qu'un chiffre manque, et il est nommé", () => {
    const r = boxVerdict(box({ friends: 10 }), KIT);
    expect(r).toMatchObject({ verdict: "trop-tot", netCents: null });
    expect(r.why).toContain("le vrai coût d'une box");
  });
  it("box : seulement les filles venues ou restées grâce à l'offre", () => {
    const paid = { boxes: 100, rebateCents: 0, boxCents: 10_000, annual: 60 };
    expect(boxVerdict(box({ ...paid, friends: 40, thanks: 20 }), KIT).verdict).toBe("marche");
    expect(boxVerdict(box({ ...paid, friends: 5, thanks: 3 }), KIT).verdict).toBe("arreter");
    expect(boxVerdict(box({ ...paid, friends: 0, thanks: 0 }), KIT).verdict).toBe("arreter");
    const r = boxVerdict(box({ ...paid, friends: 40, thanks: 20 }), KIT);
    expect(r.netCents).toBe(r.gainCents! - r.costCents!);
    expect(r.costCents).toBe(40 * 16_875 + 1_000_000);
  });
  it("chiffres notés : nettoyés, vide = pas noté, jamais zéro", () => {
    expect(normalizeLoyalty({ actual: { friends: -1, boxes: 12.4, posts: "x" } }).actual).toEqual({ ...EMPTY_ACTUAL, boxes: 12 });
  });
});

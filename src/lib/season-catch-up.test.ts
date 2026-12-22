import { describe, expect, it } from "vitest";

import { bankIsFresh, catchUpMoney, isLate, payToCome, previousSeason, type CatchUpFacts, type CatchUpLine } from "@/lib/season-catch-up";

const line = (p: Partial<CatchUpLine>): CatchUpLine => ({ key: "x", kind: "facture", label: "X", cents: 1000, due: null, estimate: false, detail: "", ...p });
const facts = (p: Partial<CatchUpFacts> = {}): CatchUpFacts => ({ seasonLabel: "Hiver", endsOn: "2027-04-18", today: "2026-12-21", bank: { cents: 0, on: "2026-12-20" }, lines: [line({ key: "a", cents: 90_000 }), line({ key: "b", kind: "salaire", cents: 20_000 }), line({ key: "c", kind: "entree", cents: 5_000 })], ...p });
const on = { count: true, skip: [] };

describe("rattrapage de la dernière saison", () => {
  it("à payer, moins ce qui va rentrer, moins la banque", () => {
    expect(catchUpMoney(facts({ bank: { cents: 10_000, on: "2026-12-20" } }), on)).toEqual({ owedCents: 110_000, incomingCents: 5_000, bankCents: 10_000, totalCents: 95_000, surplusCents: 0, missing: [] });
  });
  it("une ligne écartée ne compte pas ; une saison qui ne le porte pas ne paie rien", () => {
    expect(catchUpMoney(facts(), { count: true, skip: ["a"] }).totalCents).toBe(15_000);
    expect(catchUpMoney(facts(), { count: false, skip: [] })).toMatchObject({ totalCents: 0, missing: [] });
  });
  it("une avance se montre, elle n'augmente jamais le résultat", () => {
    expect(catchUpMoney(facts({ bank: { cents: 500_000, on: "2026-12-20" } }), on)).toMatchObject({ totalCents: 0, surplusCents: 395_000 });
  });
  it("l'inconnu est nommé, jamais un zéro silencieux", () => {
    expect(catchUpMoney(facts({ bank: null, lines: [line({ label: "Bonus des coachs", kind: "bonus", cents: null })] }), on).missing).toEqual(["Bonus des coachs", "Solde en banque à jour"]);
    expect(catchUpMoney(null, on).missing).toHaveLength(1);
    expect(bankIsFresh(facts({ bank: { cents: 0, on: "2026-11-02" } }))).toBe(false);
  });
  it("salaires à venir : coût moyen d'une activité × celles qui restent", () => {
    expect([payToCome(500_000, 100, 10), payToCome(0, 0, 10), payToCome(0, 0, 0)]).toEqual([50_000, null, 0]);
  });
  it("retard : une facture passée due seulement", () => {
    expect([isLate(line({ due: "2026-12-20" }), "2026-12-21"), isLate(line({ due: "2026-12-21" }), "2026-12-21"), isLate(line({ kind: "salaire", due: "2026-01-01" }), "2026-12-21")]).toEqual([true, false, false]);
  });
  it("la saison d'avant : la dernière finie avant la nouvelle, même après la bascule", () => {
    const list = [
      { id: "ete-2026", endsOn: null, active: false },
      { id: "automne-hiver-2026", endsOn: "2027-04-18", active: false },
      { id: "ete-2027", endsOn: "2027-08-31", active: true },
      { id: "demo", endsOn: "2027-04-18", active: false }
    ];
    expect(previousSeason(list, "ete-2027", "2027-05-01")?.id).toBe("automne-hiver-2026");
    expect(previousSeason(list, "hiver-2027-2028", "2027-09-01")?.id).toBe("ete-2027");
    expect(previousSeason([], "x", null)).toBeNull();
  });
});

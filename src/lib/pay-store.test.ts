import { describe, expect, it } from "vitest";
import { activeOf, checkPayment, normalizePaid, normalizeStore } from "@/lib/pay-store";

describe("mémoire de Ma paie", () => {
  it("l'ancien plan devient un scénario, en brut comme avant", () => {
    const s = normalizeStore(JSON.stringify({ monthlyCents: 800_000, months: { "2027-05": 800_000 } }));
    expect([s.rev, s.scenarios.length, activeOf(s).name, activeOf(s).plan.mode]).toEqual([0, 1, "Mon plan", "brut"]);
  });
  it("scénarios en double, sans nom ou actif introuvable : remis d'aplomb", () => {
    const s = normalizeStore({ rev: 4, active: "x", scenarios: [{ id: "a", name: " ", plan: {} }, { id: "a", name: "B" }, { id: "b", name: "Prudent", plan: { mode: "net", monthlyCents: 5 } }] });
    expect([s.rev, s.active, s.scenarios.map((x) => x.name)]).toEqual([4, "a", ["Sans nom", "Prudent"]]);
    expect(normalizeStore("{brisé").scenarios).toHaveLength(1);
  });
  it("une paie versée exige une date passée, des montants et une preuve", () => {
    const ok = { id: "1", month: "2027-05", paidOn: "2027-05-31", grossCents: 100, netCents: 70, proof: "talon 1" };
    expect(checkPayment(ok, "2027-06-01")).toBeNull();
    expect([checkPayment(ok, "2027-05-01"), checkPayment({ ...ok, netCents: 200 }, "2027-06-01"), checkPayment({ ...ok, proof: "" }, "2027-06-01")].every(Boolean)).toBe(true);
    expect(normalizePaid([ok, { id: 3 }, null])).toEqual([ok]);
  });
});

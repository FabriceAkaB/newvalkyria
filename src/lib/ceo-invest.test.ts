import { describe, expect, it } from "vitest";

import { bySize, domainMoney, investTotals, normalizeInvest, withInvest, withoutInvest } from "@/lib/ceo-invest";
import { launchOverview } from "@/lib/launch-overview";
import { DEFAULT_SEASON_SETTINGS, seasonTotals } from "@/lib/season-budget";
import { defaultLaunch, launchMoney } from "@/lib/season-launch";

const plan = normalizeInvest({
  season: "Été 2027",
  domains: [
    { id: "ads", title: "Ads", budgetCents: 20_000, trainings: [{ id: "a", title: "A", cents: 15_000, status: "option" }] },
    { id: "coach", title: "Coaching", budgetCents: 30_000, trainings: [{ id: "n", title: "N", cents: 46_300, status: "choisie", due: "2027-01-10" }, { id: "p", title: "P", cents: 1_000, status: "payee" }] },
    { id: "equipe", title: "Équipe", budgetCents: null, trainings: [] }
  ]
});

describe("investir sur soi", () => {
  it("une option ne compte pas ; l'enveloppe compte, ou les formations choisies si elles la dépassent", () => {
    expect(domainMoney(plan.domains[0])).toEqual({ plannedCents: 20_000, chosenCents: 0, paidCents: 0, overCents: 0 });
    expect(domainMoney(plan.domains[1])).toEqual({ plannedCents: 47_300, chosenCents: 47_300, paidCents: 1_000, overCents: 17_300 });
  });
  it("total, reste à payer, prochaine à payer, domaine sans budget nommé", () => {
    const t = investTotals(plan);
    expect([t.plannedCents, t.paidCents, t.leftCents]).toEqual([67_300, 1_000, 66_300]);
    expect(t.toPay.map((x) => x.id)).toEqual(["n"]);
    expect(t.unbudgeted).toEqual(["Équipe"]);
    expect(bySize(plan.domains).map((d) => d.id)).toEqual(["coach", "ads", "equipe"]);
  });
  it("entre une seule fois dans les dépenses de sa saison, dans sa propre catégorie", () => {
    const d = defaultLaunch("Été 2027");
    const charges = withInvest(withInvest(d.charges, plan, "Été 2027"), plan, "Été 2027");
    expect(charges.filter((c) => c.id === "pdg")).toHaveLength(1);
    expect(withoutInvest(charges)).toEqual(d.charges);
    expect(withInvest(d.charges, plan, "Hiver 2027-2028")).toEqual(d.charges);
    const t = seasonTotals([], DEFAULT_SEASON_SETTINGS);
    const m = launchMoney(t, { ...d, charges });
    expect(launchMoney(t, d).leftCents - m.leftCents).toBe(67_300);
    const list = launchOverview(t, { ...d, charges }, m);
    expect(list.find((c) => c.key === "pdg")!.cents).toBe(67_300);
    const side = (s: string) => list.filter((c) => c.side === s).reduce((x, c) => x + c.cents, 0);
    expect(side("in") - side("out")).toBe(m.leftCents);
  });
});

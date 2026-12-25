import { describe, expect, it } from "vitest";

import type { PayLine } from "@/lib/coach-pay";
import { estimateExtra, nextSeasonNeed, NO_BUDGET, normalizeBudget, payBudget, seasonNeeds, teamHourCents, type BudgetSettings } from "@/lib/pay-budget";

const line = (date: string, cents: number, state: PayLine["state"], payDate?: string, paid = false): PayLine => ({ activityId: date, date, start: "18:00", end: "19:30", label: "x", hours: 1.5, cents, state, payDate, paid });
const base = (settings: Partial<BudgetSettings> = {}, over = {}) =>
  payBudget({
    today: "2026-12-24",
    endsOn: "2027-02-06",
    lines: [line("2026-12-15", 100_000, "compte", "2027-01-08"), line("2026-12-01", 20_000, "compte", "2026-12-11"), line("2026-12-02", 99_999, "compte", "2026-12-11", true), line("2027-01-05", 30_000, "prevu", "2027-01-22")],
    activities: [{ date: "2027-01-05", hours: 1.5, coaches: 2, assignedCents: 30_000 }, { date: "2027-01-06", hours: 2, coaches: 0, assignedCents: 0 }, { date: "2027-02-20", hours: 2, coaches: 0, assignedCents: 0 }],
    hourCents: 8_000,
    bonus: { payDate: "2027-02-19", cents: 50_000 },
    settings: { ...NO_BUDGET, ...settings },
    paidSincePotCents: 0,
    ...over
  });

describe("budget paie", () => {
  it("chaque paie jusqu'à la fin de la saison, avec le bonus à la fin", () => {
    const b = base();
    expect(b.rows.map((r) => [r.payDate, r.totalCents])).toEqual([["2027-01-08", 100_000], ["2027-01-22", 46_000], ["2027-02-05", 0], ["2027-02-19", 50_000]]);
    expect(b.rows[1]).toMatchObject({ plannedCents: 30_000, estimatedCents: 16_000 });
    expect(b.overdueCents).toBe(20_000);
    expect(b.totalCents).toBe(216_000);
  });
  it("rien d'inventé : ce que JP n'a pas donné est nommé", () => {
    const b = base();
    expect([b.potCents, b.shortOn, b.rows[0].leftCents]).toEqual([null, null, null]);
    expect(b.missing).toEqual(["l'argent mis de côté", "ta paie", "les charges de l'employeur"]);
    expect(base({}, { hourCents: null }).missing).toContain("le coût des pratiques sans éducateur");
    expect(base({}, { bonus: { payDate: "2027-02-19", cents: null } }).missing).toContain("le montant du bonus de saison");
  });
  it("dit quelle paie manque en premier, la paie de JP comprise", () => {
    // 5 paies à 500 $ pour JP, dont deux regroupées le 8 janvier = 2 500 $ de plus.
    const b = base({ potCents: 300_000, jpCents: 50_000 });
    expect(b.jpCents).toBe(250_000);
    expect(b.rows.map((r) => r.leftCents)).toEqual([80_000, -16_000, -66_000, -166_000]);
    expect([b.shortOn, b.shortCents]).toEqual(["2027-01-22", 166_000]);
    expect(base({ potCents: 500_000, jpCents: 50_000 }).shortOn).toBeNull();
  });
  it("ce qui est marqué payé sort de l'argent mis de côté", () => {
    expect(base({ potCents: 300_000 }, { paidSincePotCents: 40_000 }).potCents).toBe(260_000);
  });
  it("la paie de JP sort de l'argent mis de côté une fois sa date passée, avec les charges", () => {
    const later = (potAt: string) => base({ potCents: 300_000, potAt, jpCents: 50_000, employerPct: 10 }, { today: "2027-01-12", paidSincePotCents: 100_000 }).potCents;
    // Noté le 24 déc. : ses paies du 25 déc. et du 8 janv., plus 1 000 $ aux coachs, plus 10 %.
    expect(later("2026-12-24T15:00:00Z")).toBe(80_000);
    expect(later("2027-01-09T15:00:00Z")).toBe(190_000);
  });
  it("les charges de l'employeur s'ajoutent à toute la paie", () => {
    expect(base({ employerPct: 10 }).rows[0]).toMatchObject({ chargesCents: 10_000, totalCents: 110_000 });
  });
});

it("une pratique avec son équipe ne s'estime pas ; un seul coach, on compte ce qui manque", () => {
  expect(estimateExtra({ date: "x", hours: 1.5, coaches: 2, assignedCents: 5_000 }, 8_000)).toBe(0);
  expect(estimateExtra({ date: "x", hours: 1.5, coaches: 1, assignedCents: 5_000 }, 8_000)).toBe(7_000);
  expect(estimateExtra({ date: "x", hours: 1.5, coaches: 1, assignedCents: 50_000 }, 8_000)).toBe(0);
  expect(estimateExtra({ date: "x", hours: 1.5, coaches: 0, assignedCents: 0 }, null)).toBeNull();
  expect([teamHourCents(80_000, 10), teamHourCents(0, 10)]).toEqual([8_000, null]);
});

it("la prochaine saison commence avec ce qui reste, jamais avec un trou", () => {
  expect(nextSeasonNeed(50_000, { coachCents: 100_000, jpCents: 20_000 })).toEqual({ needCents: 120_000, toFindCents: 70_000 });
  expect(nextSeasonNeed(-5_000, { coachCents: 100_000, jpCents: 0 }).toFindCents).toBe(100_000);
  expect(nextSeasonNeed(null, { coachCents: 1, jpCents: 0 }).toFindCents).toBeNull();
  const two = [{ season: "Été", empty: false, coachCents: 60_000, jpCents: 0 }, { season: "Hiver", empty: false, coachCents: 60_000, jpCents: 0 }];
  expect(seasonNeeds(100_000, two).map((n) => n.toFindCents)).toEqual([0, 20_000]);
  expect(seasonNeeds(null, two).map((n) => n.toFindCents)).toEqual([null, null]);
});

it("réglages : lecture prudente", () => {
  expect(normalizeBudget({ potCents: -5, jpCents: "12", employerPct: 400 })).toEqual({ potCents: null, potAt: null, jpCents: null, employerPct: 100 });
  expect(normalizeBudget({ potCents: 100, potAt: "2026-12-24T10:00:00Z" })).toMatchObject({ potCents: 100, potAt: "2026-12-24T10:00:00Z" });
});

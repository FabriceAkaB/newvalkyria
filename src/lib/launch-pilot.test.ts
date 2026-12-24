import { describe, expect, it } from "vitest";

import { chapterOf, chapterState, CHAPTERS, envelopes, marketingPlan, normalizeDeals, payTruth, signupsFor, siteBudget, yearPay } from "@/lib/launch-budget";
import { officerNote, practiceCount } from "@/lib/launch-pilot";
import { conceptMoney, DEFAULT_CONCEPTS, normalizeConcepts } from "@/lib/launch-concepts";
import { defaultTeam, normalizeTeam, teamGaps, teamMoney } from "@/lib/launch-team";
import { SECTIONS } from "@/lib/season-launch";
import { averageRate } from "@/lib/season-budget";

const post = (key: string, cents: number) => ({ key, label: key, cents, replacesCents: 0, missing: [], section: "projets" as const });
const money = (over: object = {}) => ({ posts: [post("terrain", 60_000), post("coachs", 40_000)], revenueCents: 200_000, costCents: 100_000, taxOutCents: 0, jpSalaryCents: 100_000, reserveCents: 20_000, catchUp: { totalCents: 0 }, ...over });
// 100 inscriptions laissent 0 $ après 1 000 $ de salaire, chaque inscription de plus 10 $.
const points = [{ signups: 100, leftCents: 0 }, { signups: 120, leftCents: 20_000 }];

describe("piloter le lancement", () => {
  it("chaque section est dans un seul chapitre", () => {
    expect(CHAPTERS.flatMap((c) => c.sections).sort()).toEqual(SECTIONS.map((s) => s.key).sort());
    expect(chapterOf("rattrapage")).toBe("charges");
  });

  it("complétée par JP : la coche est là, mais ce qui manque se voit encore", () => {
    const g = (ok: boolean) => [{ section: "charges" as const, ok, label: "x" }];
    expect(chapterState(["charges"], {}, g(false))).toBe("vide");
    expect(chapterState(["charges"], {}, g(true))).toBe("encours");
    expect(chapterState(["charges"], { charges: "2027" }, g(false))).toBe("revoir");
    expect(chapterState(["charges"], { charges: "2027" }, g(true))).toBe("complete");
    expect(chapterState(["charges", "rattrapage"], { charges: "2027" }, g(true))).toBe("encours");
  });

  it("propose des plafonds qui tiennent, sans toucher aux prix confirmés ni donner la permission de dépenser plus", () => {
    const e = envelopes(money(), {});
    expect(e.spendableCents).toBe(80_000);
    expect(e.rows.map((r) => r.ceilingCents)).toEqual([51_000, 34_000]);
    expect([e.overCents, e.saveCents, e.gapCents]).toEqual([20_000, 15_000, 5_000]);
    const locked = envelopes(money(), normalizeDeals({ terrain: { confirmedOn: "2027-01-10" }, coachs: { capCents: 30_000 } }));
    expect(locked.rows.map((r) => [r.key, r.ceilingCents, r.capCents, r.roomCents])).toEqual([["terrain", 60_000, 60_000, 0], ["coachs", 34_000, 30_000, -10_000]]);
    expect(envelopes(money({ revenueCents: 900_000 }), {}).rows.every((r) => r.capCents === r.plannedCents)).toBe(true);
  });

  it("un terrain cher et un moins cher se compensent", () => {
    const s = siteBudget([{ id: "a", name: "A", location: "", hours: 10, hourlyCents: 8_000, cents: 80_000, contract: false }, { id: "b", name: "B", location: "", hours: 10, hourlyCents: 4_000, cents: 40_000, contract: false }], 130_000);
    expect([s.averageCents, s.targetHourlyCents]).toEqual([6_000, 6_500]);
    expect(s.rows.map((r) => r.maxHourlyCents)).toEqual([9_000, 5_000]);
  });

  it("dit combien d'inscriptions il faut, et ne dit jamais « sûr » tant qu'il manque quelque chose", () => {
    expect(signupsFor(points, 100_000, 100_000)).toBe(100);
    expect(signupsFor(points, 100_000, 100_000, 5_000)).toBe(105);
    expect(signupsFor(points, 100_000, 0)).toBe(0);
    const base = { points, wantCents: 100_000, reserveCents: 5_000, capacity: 150, sure: 110, probable: 0, missing: 0, unconfirmed: 0 };
    expect(payTruth(base)).toMatchObject({ verdict: "sur", toFind: 0, payTodayCents: 110_000 });
    expect(payTruth({ ...base, missing: 3 }).verdict).toBe("si");
    expect(payTruth({ ...base, sure: 50, probable: 21 })).toMatchObject({ verdict: "si", counted: 60, toFind: 45 });
    expect(payTruth({ ...base, capacity: 90 }).verdict).toBe("non");
    expect(payTruth({ ...base, points: [] })).toMatchObject({ verdict: "non", needed: null });
  });

  it("compte les pratiques à monter et voit une promesse que le calendrier ne permet pas", () => {
    const list = [{ id: "a", name: "Rosemère", camp: false, sessions: 20, dated: 18 }, { id: "b", name: "Saint-Jérôme", camp: false, sessions: 16, dated: 18 }, { id: "c", name: "Camp", camp: true, sessions: 40, dated: null }];
    const one = practiceCount(list, { shared: true, ready: 2, today: "2027-03-20", startsOn: "2027-05-01" });
    expect([one.give, one.build, one.left, one.perWeek, one.campDays]).toEqual([36, 20, 18, 3, 40]);
    expect(one.rows.map((r) => Boolean(r.warning))).toEqual([true, false, false]);
    expect(practiceCount(list, { shared: false, ready: 0, today: "2027-06-01", startsOn: "2027-05-01" })).toMatchObject({ build: 36, perWeek: null });
  });

  it("l'équipe : seules les idées retenues coûtent, et la moyenne ignore les lignes sans taux", () => {
    const t = defaultTeam("2027-05-01", "2027-08-31");
    expect(teamGaps(t)).toEqual(["une façon de garder tes coachs", "une façon d'en trouver"]);
    expect(teamMoney(t, 5, 3_000)).toMatchObject({ hours: 40, cents: 120_000, missing: [] });
    const chosen = normalizeTeam({ ...t, keep: t.keep.map((x) => ({ ...x, on: x.id === "souper" })) }, t);
    expect(teamMoney(chosen, 5, 0).missing).toHaveLength(1);
    expect(averageRate([{ hours: 10, hourlyCents: 4_000 }, { hours: 30, hourlyCents: 0 }, { hours: 30, hourlyCents: 2_000 }])).toBe(2_500);
  });

  it("le responsable financier parle du chapitre ouvert ; le plan de pub fait 100 %", () => {
    const cat = (key: string, cents: number, effectCents: number) => ({ key, label: key, side: "out" as const, cents, rows: [{ label: "x", detail: "", cents: null }], options: [{ title: key, why: "", watch: "", effectCents }], section: "projets" as const });
    const list = [cat("coachs", 500, 40), cat("charges", 900, 90)];
    expect(officerNote("coachs", list)).toMatchObject({ costCents: 500, missing: 1, best: { gainCents: 40 } });
    expect(officerNote("rapport", list)).toMatchObject({ costCents: null, best: { gainCents: 90 } });
    expect(officerNote("clients", list).best).toBeNull();
    const plan = marketingPlan("2027-02-01", "2027-05-01");
    expect(plan.reduce((s, p) => s + p.share, 0)).toBeCloseTo(1);
    expect(plan.every((p, i) => p.from <= p.to && (!i || p.from > plan[i - 1].to))).toBe(true);
    expect(marketingPlan(null, "2027-05-01")).toEqual([]);
  });

  it("un concept ne montre un montant que si ses trois chiffres sont là", () => {
    expect(normalizeConcepts(undefined)).toBe(DEFAULT_CONCEPTS);
    expect(normalizeConcepts([])).toEqual([]);
    expect(DEFAULT_CONCEPTS.every((c) => conceptMoney(c) === null)).toBe(true);
    expect(conceptMoney({ priceCents: 8_000, people: 10, hours: 2 })).toEqual({ cents: 80_000, hours: 20, perHourCents: 4_000 });
  });

  it("le salaire sur un an : la part de cette saison, le reste aux autres", () => {
    expect(yearPay(12_000_000, 3_000_000)).toEqual({ perMonthCents: 1_000_000, seasonCents: 3_000_000, pct: 25, otherCents: 9_000_000 });
    expect(yearPay(1_000, 5_000)).toMatchObject({ pct: 100, otherCents: 0 });
    expect(yearPay(0, 0).pct).toBe(0);
  });
});

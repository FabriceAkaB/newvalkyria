import { describe, expect, it } from "vitest";

import { computeTrip, eliteTrip, normalizeTrip, tournamentNet } from "@/lib/trip-plan";

const plan = normalizeTrip({
  groups: [{ label: "2016", girls: 5 }, { label: "2015", girls: 5 }],
  playerEurCents: 100_000, adultEurCents: 100_000, adults: 2, rate: 1.5, euroCushion: 0,
  flightCents: 80_000, insuranceCents: 5_000, contingency: 0.1, months: 10,
  tournaments: [{ id: "a", label: "Juin", when: "", teams: 10, feeCents: 30_000, otherCents: 0, costCents: 100_000 }]
});

describe("prix du voyage pour un parent", () => {
  it("additionne le séjour, l'avion, l'assurance, les adultes et les imprévus", () => {
    const c = computeTrip(plan);
    // 1500 + 800 + 50 = 2350 ; 2 adultes à 2350 sur 10 filles = 470 ; total 2820 + 10 %.
    expect(c.grossCents).toBe(310_200);
    expect(c.groupCents).toBe(3_102_000);
  });
  it("les tournois baissent le prix de chaque famille également", () => {
    const c = computeTrip(plan);
    expect(c.tournamentsCents).toBe(200_000);
    expect(c.parentCents).toBe(290_200);
    expect(c.monthlyCents).toBe(29_020);
    expect(c.scenarios.map((s) => s.parentCents)).toEqual([310_200, 300_200, 290_200]);
  });
  it("un tournoi à perte augmente le prix, il n'est pas caché", () => {
    const t = { ...plan.tournaments[0], teams: 1 };
    expect(tournamentNet(t)).toBe(-70_000);
    expect(computeTrip({ ...plan, tournaments: [t] }).parentCents).toBe(317_200);
  });
  it("jamais un prix sous zéro, et ce qui manque est nommé", () => {
    expect(computeTrip({ ...plan, fundsCents: 99_000_000 }).parentCents).toBe(0);
    expect(computeTrip(normalizeTrip(null)).missing).toContain("prix par joueuse");
  });
  it("ne garde que les Élite 2015 et 2016", () => {
    const t = eliteTrip(normalizeTrip({ groups: [{ label: "2016", girls: 16 }, { label: "2015", girls: 16 }, { label: "2017", girls: 8 }] }));
    expect(t.groups).toEqual([{ label: "Élite 2015", girls: 16 }, { label: "Élite 2016", girls: 16 }]);
    expect(computeTrip(eliteTrip(normalizeTrip(null))).girls).toBe(40);
    expect(normalizeTrip(t)).toEqual(t);
    expect(t.friendlies).toBe(2);
  });
});

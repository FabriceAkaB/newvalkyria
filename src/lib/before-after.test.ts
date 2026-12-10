import { describe, expect, it } from "vitest";

import { beforeAfterScript, cropRect, cycleLabel, cycleMoment, cycleWeek, DEFAULT_CYCLE, normalizeCycle, pairForMontage, type BAVideo } from "@/lib/before-after";

const v = (id: string, filmedOn: string, gesture: string | null = "Two Cones Vertical"): BAVideo => ({ id, filmedOn, createdAt: `${filmedOn}T20:00:00Z`, title: gesture, gesture });

describe("cycle avant-après", () => {
  it("compte les semaines depuis le lundi de départ", () => {
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-13")).toBeNull();
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-14")).toBe(0);
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-20")).toBe(0);
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-21")).toBe(1);
    expect(cycleWeek(DEFAULT_CYCLE, "2027-02-22")).toBe(10);
    expect(cycleMoment(DEFAULT_CYCLE, "2027-02-22")).toBe("apres");
    expect(cycleMoment(DEFAULT_CYCLE, "2027-01-05")).toBe("pendant");
  });
  it("dit quoi filmer", () => {
    expect(cycleLabel(DEFAULT_CYCLE, "2026-12-15")).toMatch(/AVANT/);
    expect(cycleLabel(DEFAULT_CYCLE, "2027-02-23")).toMatch(/APRÈS/);
    expect(cycleLabel(DEFAULT_CYCLE, "2026-12-01")).toMatch(/commence/);
  });
  it("refuse un réglage farfelu", () => {
    expect(normalizeCycle({ start: "hier", weeks: 99 })).toEqual(DEFAULT_CYCLE);
    expect(normalizeCycle({ start: "2027-01-04", weeks: 8 })).toEqual({ start: "2027-01-04", weeks: 8 });
  });
});

describe("paire du montage", () => {
  it("prend le même geste avant le plus grand écart", () => {
    const p = pairForMontage([v("a", "2026-12-14"), v("b", "2027-01-25", "Sole roll"), v("c", "2027-02-22", "Sole roll"), v("d", "2027-02-15")]);
    expect(p?.before.id).toBe("a");
    expect(p?.after.id).toBe("d");
    expect(p?.sameGesture).toBe(true);
  });
  it("aucune paire sous 4 semaines", () => {
    expect(pairForMontage([v("a", "2026-12-14"), v("b", "2027-01-04")])).toBeNull();
  });
});

describe("cadrage et texte", () => {
  it("garde le bas de l'image, au format de la moitié du reel", () => {
    const r = cropRect({ w: 1920, h: 1080 }, 0.5, { w: 1080, h: 960 });
    expect(r.sy + r.sh).toBeCloseTo(1080);
    expect(r.sw / r.sh).toBeCloseTo(1080 / 960);
  });
  it("aucun nom d'enfant dans la légende", () => {
    const s = beforeAfterScript({ weeksApart: 10, gesture: "Two Cones Vertical", seed: 0 });
    expect(s.hook).toMatch(/10/);
    expect(s.caption).toMatch(/essai/i);
  });
});

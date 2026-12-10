import { describe, expect, it } from "vitest";

import { beforeAfterScript, cropRect, cycleLabel, cycleMoment, cycleWeek, DEFAULT_CAPTURES, nextCapture, parseTouches, DEFAULT_CYCLE, normalizeCycle, pairForMontage, type BAVideo } from "@/lib/before-after";

const v = (id: string, filmedOn: string, gesture: string | null = "Two Cones Vertical"): BAVideo => ({ id, filmedOn, createdAt: `${filmedOn}T20:00:00Z`, title: gesture, gesture });

describe("cycle avant-après", () => {
  it("chaque prise datée donne sa semaine : 0 (14-19 déc. et 4-9 janv.), 10 (15-20 mars), fin (12-18 avril)", () => {
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-13")).toBeNull();
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-14")).toBe(0);
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-19")).toBe(0);
    expect(cycleWeek(DEFAULT_CYCLE, "2026-12-21")).toBeNull();
    expect(cycleWeek(DEFAULT_CYCLE, "2027-01-06")).toBe(0);
    expect(cycleWeek(DEFAULT_CYCLE, "2027-02-22")).toBeNull();
    expect(cycleWeek(DEFAULT_CYCLE, "2027-03-17")).toBe(10);
    expect(cycleWeek(DEFAULT_CYCLE, "2027-04-15")).toBe(15);
    expect(cycleMoment(DEFAULT_CYCLE, "2027-03-16")).toBe("apres");
    expect(cycleMoment(DEFAULT_CYCLE, "2027-02-01")).toBe("pendant");
    expect(cycleMoment(DEFAULT_CYCLE, "2026-12-01")).toBe("hors");
  });
  it("dit quoi filmer, avec les gestes signature et le compte des touches", () => {
    const l = cycleLabel(DEFAULT_CYCLE, "2026-12-15");
    expect(l).toMatch(/AVANT/);
    expect(l).toMatch(/Two Cones Vertical/);
    expect(l).toMatch(/touches/);
    expect(l).toMatch(/3e geste à choisir par JP/);
    expect(cycleLabel(DEFAULT_CYCLE, "2027-03-16")).toMatch(/APRÈS/);
    expect(cycleLabel(DEFAULT_CYCLE, "2027-02-01")).toMatch(/Prochaine prise.*15 au 20 mars/);
    expect(cycleLabel(DEFAULT_CYCLE, "2027-05-01")).toMatch(/finies/);
    expect(nextCapture(DEFAULT_CYCLE, "2026-12-22")?.id).toBe("s0-janvier");
  });
  it("refuse un réglage farfelu", () => {
    expect(normalizeCycle({ start: "hier", weeks: 99 })).toEqual(DEFAULT_CYCLE);
    const c = normalizeCycle({ start: "2027-01-04", weeks: 8, gestures: ["Sole roll"], captures: [{ from: "2027-03-01", to: "2027-02-01", week: 3 }] });
    expect(c.start).toBe("2027-01-04");
    expect(c.weeks).toBe(8);
    expect(c.gestures).toEqual(["Sole roll", "", ""]);
    expect(c.captures).toEqual(DEFAULT_CAPTURES);
  });
  it("le compte des touches en 30 secondes est un vrai chiffre", () => {
    expect(parseTouches("18")).toBe(18);
    expect(parseTouches("")).toBeNull();
    expect(parseTouches(-2)).toBeNull();
    expect(parseTouches(4.5)).toBeNull();
    expect(parseTouches(999)).toBeNull();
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

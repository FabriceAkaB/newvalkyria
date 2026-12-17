import { describe, expect, it } from "vitest";

import { clipMb, clipNote, clipRange, followRect, fmtTime, guessFilmedOn, pointInVideo, seasonStorage, smoothToward, sourceProblem } from "@/lib/clip-cutter";

const SRC = { w: 3840, h: 1920 };
const VERTICAL = { w: 720, h: 1280 };

describe("followRect", () => {
  it("garde la forme de la sortie, centrée sur la fille", () => {
    const r = followRect(SRC, { x: 0.5, y: 0.5 }, 0.5, VERTICAL);
    expect(r.sh).toBe(960);
    expect(r.sw).toBeCloseTo(540);
    expect(r.sx + r.sw / 2).toBeCloseTo(1920);
    expect(r.sy + r.sh / 2).toBeCloseTo(960);
  });
  it("ne sort jamais de l'image, même au bord", () => {
    const r = followRect(SRC, { x: 0.99, y: 0.99 }, 0.5, VERTICAL);
    expect(r.sx + r.sw).toBeLessThanOrEqual(SRC.w);
    expect(r.sy + r.sh).toBeLessThanOrEqual(SRC.h);
    const l = followRect(SRC, { x: 0, y: 0 }, 0.5, VERTICAL);
    expect(l.sx).toBe(0);
    expect(l.sy).toBe(0);
  });
  it("réduit le cadre s'il serait plus large que la source", () => {
    const r = followRect({ w: 1000, h: 1000 }, { x: 0.5, y: 0.5 }, 1, { w: 1280, h: 720 });
    expect(r.sw).toBe(1000);
    expect(r.sh).toBeCloseTo(562.5);
  });
});

describe("suivre du doigt", () => {
  it("avance en douceur vers la cible", () => {
    const p = smoothToward({ x: 0, y: 0 }, { x: 1, y: 1 }, 0.25);
    expect(p).toEqual({ x: 0.25, y: 0.25 });
  });
  it("ramène le toucher dans l'image malgré les bandes", () => {
    // Vidéo 2:1 dans un cadre 800 × 600 : bandes de 100 px en haut et en bas.
    expect(pointInVideo({ x: 400, y: 300 }, { w: 800, h: 600 }, { w: 2000, h: 1000 })).toEqual({ x: 0.5, y: 0.5 });
    expect(pointInVideo({ x: 400, y: 50 }, { w: 800, h: 600 }, { w: 2000, h: 1000 })).toBeNull();
  });
});

describe("clipRange", () => {
  it("accepte un extrait de 3 à 45 secondes", () => {
    expect(clipRange(10, 30, 600)).toEqual({ start: 10, end: 30 });
  });
  it("refuse trop court, trop long, à l'envers ou incomplet", () => {
    expect(clipRange(10, 11, 600)).toHaveProperty("error");
    expect(clipRange(10, 70, 600)).toHaveProperty("error");
    expect(clipRange(30, 10, 600)).toHaveProperty("error");
    expect(clipRange(null, 10, 600)).toHaveProperty("error");
  });
  it("ramène la fin à la durée de la vidéo", () => {
    expect(clipRange(590, 700, 600)).toEqual({ start: 590, end: 600 });
  });
});

describe("textes et fichiers", () => {
  it("écrit les temps", () => {
    expect(fmtTime(65)).toBe("1:05");
    expect(fmtTime(3723)).toBe("1:02:03");
  });
  it("garde d'où vient l'extrait", () => {
    expect(clipNote("VID_20270105.mp4", 75, 95)).toContain("de 1:15 à 1:35");
  });
  it("refuse le fichier 360 brut et explique quoi faire", () => {
    expect(sourceProblem("VID_001.insv", "")).toMatch(/à plat/);
    expect(sourceProblem("export.mp4", "video/mp4")).toBeNull();
    expect(sourceProblem("photo.jpg", "image/jpeg")).toMatch(/pas une vidéo/);
  });
  it("devine le jour filmé, jamais dans le futur", () => {
    expect(guessFilmedOn(Date.parse("2027-01-05T23:00:00Z"), "2027-01-10")).toBe("2027-01-05");
    expect(guessFilmedOn(Date.parse("2027-02-05T15:00:00Z"), "2027-01-10")).toBe("2027-01-10");
    expect(guessFilmedOn(null, "2027-01-10")).toBe("2027-01-10");
  });
});

describe("stockage", () => {
  it("un extrait de 20 s pèse environ 7,5 Mo", () => {
    expect(clipMb(20)).toBeCloseTo(7.5);
  });
  it("une saison tient dans le forfait Pro", () => {
    const s = seasonStorage({ girls: 93, clipsPerWeek: 2, seconds: 20, weeks: 30 });
    expect(s.gb).toBeCloseTo(41.9, 0);
    expect(s.extraUsdPerMonth).toBe(0);
  });
  it("au-delà de 100 Go, le surplus coûte quelques sous", () => {
    const s = seasonStorage({ girls: 93, clipsPerWeek: 2, seconds: 20, weeks: 30, alreadyGb: 90 });
    expect(s.extraUsdPerMonth).toBeGreaterThan(0);
    expect(s.extraUsdPerMonth).toBeLessThan(1);
  });
});

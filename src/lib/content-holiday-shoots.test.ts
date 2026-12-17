import { describe, expect, it } from "vitest";

import { APPEALS, holidayMornings, JPCOACH_FROM, JPCOACH_SHOOTS, PIECE_SCRIPTS, SESSION_FILMING, VALKYRIE_LIFE } from "@/lib/content-holiday-shoots";
import { FETES_SHOOT_FOR_POST, HOLIDAY_SHOOT_DAYS } from "@/lib/content-plan-90";
import { laboTrials } from "@/lib/labo-formats";

const mornings = holidayMornings();
const pieces = mornings.flatMap((m) => m.pieces);

describe("tournages des Fêtes (JP, 16 déc. 2026)", () => {
  it("8 matins, de 7 h à 9 h, chacun avec son horaire et 4 à 6 prises", () => {
    expect(mornings.map((m) => m.date)).toEqual(HOLIDAY_SHOOT_DAYS);
    for (const m of mornings) {
      expect(m.pieces.length).toBeGreaterThanOrEqual(4);
      expect(m.pieces.length).toBeLessThanOrEqual(6);
      expect(m.schedule.length).toBeGreaterThanOrEqual(5);
      expect(m.theme.length).toBeGreaterThan(10);
    }
    // Les 3 appels se filment une fois, le premier matin.
    expect(mornings[0].appeals).toHaveLength(3);
    expect(mornings.slice(1).every((m) => m.appeals.length === 0)).toBe(true);
    expect(APPEALS.map((a) => a.id)).toEqual(["essai", "ete", "routine"]);
  });

  it("chaque essai du labo tourné par JP et chaque vidéo des Fêtes du calendrier a son script, une seule fois", () => {
    const keys = pieces.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of laboTrials().filter((x) => HOLIDAY_SHOOT_DAYS.includes(x.shootOn))) expect(keys).toContain(`labo:${t.format.id}-${t.trial}`);
    for (const date of Object.keys(FETES_SHOOT_FOR_POST)) expect(keys).toContain(`plan:${date}`);
    // Aucun script écrit pour rien.
    for (const k of Object.keys(PIECE_SCRIPTS)) expect(keys).toContain(k);
  });

  it("la recette des pièces : chaque corps de New Valkyria a 2 ou 3 accroches différentes, un cadrage et un appel", () => {
    for (const p of pieces.filter((x) => x.account === "newvalkyria")) {
      expect(p.hooks.length).toBeGreaterThanOrEqual(2);
      expect(new Set(p.hooks).size).toBe(p.hooks.length);
      expect(p.body.length).toBeGreaterThan(60);
      expect(p.shots.length).toBeGreaterThan(20);
      expect(p.appeal.length).toBeGreaterThan(10);
    }
    expect(pieces.filter((x) => x.account === "newvalkyria").length).toBeGreaterThanOrEqual(30);
  });

  it("JP Coach : 10 vidéos, une prise par matin des Fêtes, publiées dès le 11 janv., sans appel de l'académie", () => {
    expect(JPCOACH_FROM).toBe("2027-01-11");
    expect(JPCOACH_SHOOTS.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const c of JPCOACH_SHOOTS) expect(c.publishOn >= JPCOACH_FROM && c.shootOn < c.publishOn).toBe(true);
    for (const m of mornings) expect(m.pieces.filter((p) => p.account === "jpcoach")).toHaveLength(1);
  });

  it("aucune fille ni garçon pendant les Fêtes ; aucun tiret cadratin ; plus de Valkyria Lab comme rubrique", () => {
    const all = JSON.stringify(mornings);
    expect(all).not.toMatch(/—/);
    expect(all).not.toMatch(/valkyria lab/i);
    expect(all).not.toMatch(/garçon/i);
  });

  it("quand filmer : groupe, solo, semi-privée ; le créatif se fait avant ou après, jamais au milieu", () => {
    expect(SESSION_FILMING.map((s) => s.id)).toEqual(["groupe", "solo", "semi-privee"]);
    for (const s of SESSION_FILMING) {
      expect(s.moments.some((m) => m.creative)).toBe(true);
      expect(s.moments.some((m) => !m.creative)).toBe(true);
    }
    expect(VALKYRIE_LIFE.every((v) => v.faceless.length > 10)).toBe(true);
  });
});

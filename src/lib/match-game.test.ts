import { describe, expect, it } from "vitest";

import {
  FORMATIONS,
  GAME_FORMATS,
  benchOf,
  changeFormation,
  clockAt,
  confirmSubs,
  endGame,
  fairShare,
  formationFits,
  formationSlots,
  minuteSegments,
  newGame,
  newerGame,
  nextPeriod,
  parseGameState,
  pauseClock,
  periodClockAt,
  playerTimes,
  prepareSub,
  startClock,
  summarizeGame,
  swapSlots
} from "@/lib/match-game";

const MIN = 60000;
const players = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

describe("formations", () => {
  it("chaque formation de chaque format a le bon nombre de postes, la gardienne en premier", () => {
    for (const f of GAME_FORMATS) {
      expect(FORMATIONS[f].length).toBeGreaterThan(1);
      for (const form of FORMATIONS[f]) {
        expect(formationFits(f, form)).toBe(true);
        const slots = formationSlots(form);
        expect(slots).toHaveLength(f);
        expect(slots[0].code).toBe("GB");
        expect(new Set(slots.map((s) => s.id)).size).toBe(f);
      }
    }
  });
  it("2-3-1 : deux défenseures, trois milieux, une attaquante", () => {
    expect(formationSlots("2-3-1").map((s) => s.code)).toEqual(["GB", "DG", "DD", "MG", "MC", "MD", "AT"]);
    expect(formationFits(7, "3-3-1")).toBe(false);
  });
});

describe("chrono et temps de jeu", () => {
  const settings = { format: 7, formation: "2-3-1", periods: 2, periodMinutes: 25 };
  it("le chrono s'arrête à la pause et le temps joué suit le chrono", () => {
    let s = newGame(settings, players, 0);
    expect(benchOf(s)).toEqual(["h", "i"]);
    s = startClock(s, 1000);
    s = pauseClock(s, 1000 + 10 * MIN);
    expect(clockAt(s, 1000 + 60 * MIN)).toBe(10 * MIN);
    s = startClock(s, 2000 + 60 * MIN);
    expect(clockAt(s, 2000 + 65 * MIN)).toBe(15 * MIN);
    const a = playerTimes(s, 2000 + 65 * MIN).find((x) => x.playerId === "a")!;
    expect(a.played).toBe(15 * MIN);
    expect(a.currentCode).toBe("GB");
    const h = playerTimes(s, 2000 + 65 * MIN).find((x) => x.playerId === "h")!;
    expect(h.played).toBe(0);
    expect(h.bench).toBe(15 * MIN);
  });

  it("un changement préparé n'a d'effet qu'une fois confirmé ; le temps par poste et l'échange sont comptés", () => {
    let s = startClock(newGame(settings, players, 0), 0);
    s = prepareSub(s, "l2-0", "h", 5 * MIN); // h remplacera g (attaquante)
    expect(s.slots["l2-0"]).toBe("g");
    expect(s.pending).toHaveLength(1);
    s = confirmSubs(s, 5 * MIN);
    expect(s.slots["l2-0"]).toBe("h");
    expect(s.pending).toHaveLength(0);
    s = swapSlots(s, "l0-0", "l1-1", 8 * MIN); // b (DG) ↔ e (MC)
    expect(s.slots["l0-0"]).toBe("e");
    const t = playerTimes(s, 10 * MIN);
    const b = t.find((x) => x.playerId === "b")!;
    expect(b.byPosition).toEqual([
      { code: "DG", ms: 8 * MIN },
      { code: "MC", ms: 2 * MIN }
    ]);
    expect(b.currentCode).toBe("MC");
    expect(b.sinceMs).toBe(2 * MIN);
    expect(b.entries).toBe(1);
    expect(t.find((x) => x.playerId === "g")!.played).toBe(5 * MIN);
    expect(t.find((x) => x.playerId === "h")!.played).toBe(5 * MIN);
    expect(fairShare(s, 10 * MIN)).toBe(Math.round((10 * MIN * 7) / 9));
  });

  it("avant le coup d'envoi, mettre une joueuse du banc la place tout de suite sans compter de temps", () => {
    let s = newGame(settings, players, 0);
    s = prepareSub(s, "gb", "i", 1);
    expect(s.slots.gb).toBe("i");
    expect(s.pending).toHaveLength(0);
    expect(s.stints).toHaveLength(0);
  });

  it("période suivante : chrono de période remis à zéro, temps de match continu", () => {
    let s = startClock(newGame(settings, players, 0), 0);
    s = nextPeriod(s, 25 * MIN);
    expect(s.period).toBe(2);
    expect(s.runningSince).toBeNull();
    s = startClock(s, 30 * MIN);
    expect(periodClockAt(s, 32 * MIN)).toBe(2 * MIN);
    expect(clockAt(s, 32 * MIN)).toBe(27 * MIN);
  });

  it("changer de formation en cours de match garde la gardienne et envoie le surplus au banc", () => {
    let s = startClock(newGame(settings, players, 0), 0);
    s = changeFormation(s, 6, "2-2-1", 10 * MIN);
    expect(s.slots.gb).toBe("a");
    expect(Object.values(s.slots).filter(Boolean)).toHaveLength(6);
    expect(benchOf(s)).toContain("g");
    const g = playerTimes(s, 20 * MIN).find((x) => x.playerId === "g")!;
    expect(g.played).toBe(10 * MIN);
  });

  it("fin du match : sommaire avec temps, postes et changements dans l'ordre ; segments en minutes", () => {
    let s = startClock(newGame(settings, players, 0), 0);
    s = prepareSub(s, "l2-0", "h", 12 * MIN);
    s = confirmSubs(s, 12 * MIN);
    s = swapSlots(s, "l0-0", "l0-1", 20 * MIN);
    s = endGame(s, 50 * MIN);
    expect(s.finished).toBe(true);
    expect(s.stints.every((x) => x.to !== null)).toBe(true);
    const names = Object.fromEntries(players.map((p) => [p, p.toUpperCase()]));
    const sum = summarizeGame(s, names, 99 * MIN);
    expect(sum.durationMs).toBe(50 * MIN);
    expect(sum.players[0].played).toBe(50 * MIN);
    expect(sum.players.find((p) => p.playerId === "i")!.played).toBe(0);
    expect(sum.changes.map((c) => c.kind)).toEqual(["changement", "echange"]);
    expect(sum.changes[0]).toMatchObject({ inName: "H", outName: "G", code: "AT" });
    const segs = minuteSegments(s);
    expect(segs.filter((x) => x.playerId === "b")).toEqual([{ playerId: "b", minuteIn: 0, minuteOut: 50 }]);
    expect(segs.find((x) => x.playerId === "h")).toEqual({ playerId: "h", minuteIn: 12, minuteOut: 50 });
  });
});

describe("hors réseau", () => {
  it("relit une partie gardée et rejette ce qui est abîmé ou inconnu", () => {
    const s = startClock(newGame({ format: 7, formation: "2-3-1", periods: 2, periodMinutes: 25 }, players, 5), 5);
    const back = parseGameState(JSON.stringify(s), new Set(players));
    expect(back?.slots).toEqual(s.slots);
    expect(parseGameState("{abc")).toBeNull();
    expect(parseGameState({ ...s, settings: { ...s.settings, formation: "9-9" } })).toBeNull();
    const filtered = parseGameState(s, new Set(players.slice(0, 3)));
    expect(filtered?.roster).toEqual(["a", "b", "c"]);
    expect(Object.values(filtered!.slots).filter(Boolean)).toHaveLength(3);
  });
  it("la plus récente gagne", () => {
    const a = newGame({ format: 7, formation: "2-3-1", periods: 2, periodMinutes: 25 }, players, 10);
    const b = { ...a, rev: 20 };
    expect(newerGame(a, b)).toBe(b);
    expect(newerGame(null, a)).toBe(a);
  });
});

describe("bulletin", () => {
  it("garde les matchs de la période où elle a joué ou été évaluée, avec minutes, postes et moyenne", async () => {
    const { bulletinMatches } = await import("@/lib/match-game");
    let s = startClock(newGame({ format: 7, formation: "2-3-1", periods: 2, periodMinutes: 25 }, players, 0), 0);
    s = endGame(s, 30 * MIN);
    const summary = summarizeGame(s, {}, 0);
    const out = bulletinMatches("a", {
      matches: [
        { activityId: "m1", date: "2026-11-29", opponent: "Athletic", summary },
        { activityId: "m0", date: "2026-09-01", opponent: "Vieux", summary },
        { activityId: "m2", date: "2026-11-30", opponent: "Sans", summary: null }
      ],
      evaluations: [
        { activityId: "m1", coach: "Maéva", score: 8, strengths: "Calme", toImprove: null, comment: null },
        { activityId: "m1", coach: "JP", score: 7, strengths: null, toImprove: "Lever la tête", comment: null }
      ],
      from: "2026-10-01",
      to: "2026-12-15"
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ activityId: "m1", minutes: 30, positions: ["Gardienne"], scoreOn10: 7.5 });
    expect(bulletinMatches("i", { matches: [{ activityId: "m1", date: "2026-11-29", opponent: null, summary }], evaluations: [], from: "2026-10-01", to: "2026-12-15" })).toHaveLength(0);
  });
});

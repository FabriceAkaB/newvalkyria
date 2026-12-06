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

describe("match à l'interne (JP, 6 déc. 2026)", () => {
  it("propose l'interne pour nos équipes ou un adversaire inconnu, pas contre un autre club", async () => {
    const { suggestsInternal } = await import("@/lib/match-game");
    expect(suggestsInternal("New Valkyria 2015 INT")).toBe(true);
    expect(suggestsInternal("Adversaire")).toBe(true);
    expect(suggestsInternal(null)).toBe(true);
    expect(suggestsInternal("À déterminer (équipe extérieure)")).toBe(true);
    expect(suggestsInternal("FC Boisbriand")).toBe(false);
  });

  it("garde les équipes MCS ou équilibre, et une fille sans équipe va dans la plus petite", async () => {
    const { formInternalTeams } = await import("@/lib/match-game");
    const teamOf = { a1: "Équipe 2015 INT", a2: "Équipe 2015 INT", b1: "Équipe 2016-2017 AV" };
    const kept = formInternalTeams(["a1", "a2", "b1", "x"], { keepMcs: true, teamOf, split: () => [] });
    expect(kept.labels).toEqual(["Équipe 2015 INT", "Équipe 2016-2017 AV"]);
    expect(kept.b).toEqual(["b1", "x"]);
    const split = formInternalTeams(["a1", "a2", "b1", "x"], { keepMcs: false, teamOf, split: (ids) => [ids.slice(0, 2), ids.slice(2)] });
    expect(split).toMatchObject({ a: ["a1", "a2"], b: ["b1", "x"], labels: ["Équipe A", "Équipe B"], keepMcs: false });
  });

  it("change d'équipe, retire une absente, la remet, et garde les notes au temps de match", async () => {
    const m = await import("@/lib/match-game");
    let g = m.newInternalGame({ format: 7, formation: "2-3-1", periods: 2, periodMinutes: 20 }, ["a", "b", "c", "d"], { a: ["a", "b"], b: ["c", "d"], labels: ["Équipe A", "Équipe B"], keepMcs: false }, 1000);
    expect(Object.values(g.slots).every((x) => x === null)).toBe(true);
    g = m.moveToTeam(g, "a", "b", 2000);
    expect(g.internal).toMatchObject({ a: ["b"], b: ["c", "d", "a"] });
    g = m.setPresentInternal(g, "c", false, 3000);
    expect(g.roster).not.toContain("c");
    expect(g.internal!.b).not.toContain("c");
    g = m.setPresentInternal(g, "c", true, 4000);
    expect(g.internal!.a).toContain("c");
    g = m.startClock(g, 5000);
    g = m.addNote(g, { id: "n1", playerId: "b", text: " beau appel de balle ", t: 60000, period: 1 }, 70000);
    g = m.addNote(g, { id: "n1", playerId: "b", text: "doublon" }, 71000);
    g = m.addNote(g, { id: "n2", playerId: null, text: "on presse trop haut" }, 80000);
    expect(g.notes).toHaveLength(2);
    expect(g.notes![0]).toMatchObject({ t: 60000, text: "beau appel de balle" });
    const back = m.parseGameState(JSON.parse(JSON.stringify(g)));
    expect(back?.internal).toEqual(g.internal);
    expect(back?.notes).toEqual(g.notes);
    const sum = m.summarizeGame(m.endGame(g, 90000), { a: "Alice", b: "Béa", c: "Cléo", d: "Dina" }, 90000);
    expect(sum.internal?.a.map((p) => p.name)).toEqual(["Béa", "Cléo"]);
    expect(sum.notes?.map((n) => n.name)).toEqual(["Béa", null]);
    const dossier = m.bulletinMatches("b", { matches: [{ activityId: "m", date: "2026-12-06", opponent: null, summary: sum }], evaluations: [], from: "2026-12-01", to: "2026-12-31", withNotes: true });
    expect(dossier[0].notes).toEqual([{ t: 60000, period: 1, text: "beau appel de balle" }]);
    expect(m.bulletinMatches("b", { matches: [{ activityId: "m", date: "2026-12-06", opponent: null, summary: sum }], evaluations: [], from: "2026-12-01", to: "2026-12-31" })).toHaveLength(0);
  });
});

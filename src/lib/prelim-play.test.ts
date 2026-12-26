import { describe, expect, it } from "vitest";

import { seasonRef, type ClubGirl } from "@/lib/player-clubs";
import { freeSlab, playTotals, shiftNight, type PlayProgram } from "@/lib/prelim-play";
import { cleanSlabs, maxFor, placesOf, readSchedules, viewSlab, type Group, type PlaceSetting, type Slab } from "@/lib/prelim-schedule";

const ETE = seasonRef("Été 2027");
const girls = (n: number, name: string, link?: ClubGirl["link"]): ClubGirl[] => Array.from({ length: n }, (_, i) => ({ playerId: `${name}${i}`, name: `${name}${i}`, year: 2015, city: null, club: null, groups: [], link }));
const group = (key: string, list: ClubGirl[]): Group => ({ key, label: key, elite: key.startsWith("elite"), zone: null, girls: list });
const groups = [group("Saint-Jérôme-petites", girls(16, "p")), group("Saint-Jérôme-grandes-1", girls(7, "g")), group("Saint-Jérôme-grandes-2", [...girls(7, "h"), ...girls(4, "z", "ancienne")]), group("elite-grandes", girls(19, "e"))];
const slab = (id: string, g: string, day: number, start: string, end: string, place = "Saint-Jérôme"): Slab => ({ id, group: g, label: id, day, start, end, place });
const slabs = [slab("a", "Saint-Jérôme-petites", 1, "18:00", "19:25"), slab("b", "Saint-Jérôme-grandes-1", 1, "19:25", "20:55"), slab("c", "Saint-Jérôme-grandes-2", 4, "18:00", "19:25"), slab("e", "elite-grandes", 6, "10:25", "11:55", "Rosemère")];
const see = (l: Slab[]) => l.map((x) => viewSlab(x, groups, {}, ETE));
const max24: Record<string, PlaceSetting> = { "Saint-Jérôme|1": { want: null, max: 24 } };
const programs: PlayProgram[] = [{ id: "sj", name: "Pré-académie (st jerome)", capacity: 40, money: { priceCents: 67_500, sessions: 20, fieldHourlyCents: 5_000, coachHourlyCents: 10_000 } }, { id: "ac", name: "Académie", capacity: 40 }];

describe("jouer avec les places", () => {
  it("24 le mardi à Saint-Jérôme seulement ; les autres soirs gardent le lieu, puis 20", () => {
    expect(slabs.map((x) => maxFor(x, max24))).toEqual([24, 24, 20, 20]);
    expect(maxFor(slabs[2], { ...max24, "Saint-Jérôme": { want: null, max: 18 } })).toBe(18);
    expect(readSchedules({ places: max24 }).places).toEqual(max24);
    expect(placesOf(see(slabs), [], max24).find((x) => x.place === "Saint-Jérôme")).toMatchObject({ room: 68, girls: 30, maxGuessed: true });
  });
  it("libérer le vendredi : ses filles vont le mardi avec le même âge, et rien ne se perd en le gardant", () => {
    const r = freeSlab("c", see(slabs), max24);
    expect([r.to?.id, r.moved, r.slabs.map((x) => x.id)]).toEqual(["b", 7, ["a", "b", "e"]]);
    const v = see(cleanSlabs(r.slabs));
    expect(v.map((x) => [x.slab.id, x.count, x.potential.length])).toEqual([["a", 16, 0], ["b", 14, 4], ["e", 19, 0]]);
    // Une plage qui en a reçu une autre se libère avec tous ses groupes.
    expect(freeSlab("b", see(r.slabs), { "Saint-Jérôme|1": { want: null, max: 30 } }).to?.also).toEqual(["Saint-Jérôme-grandes-1", "Saint-Jérôme-grandes-2"]);
  });
  it("l'heure de départ d'un soir décale tous ses blocs, sans toucher aux autres soirs", () => {
    const r = shiftNight(slabs, "Saint-Jérôme|1", "17:30");
    expect(r.map((x) => [x.id, x.start, x.end])).toEqual([["a", "17:30", "18:55"], ["b", "18:55", "20:25"], ["c", "18:00", "19:25"], ["e", "10:25", "11:55"]]);
    expect(shiftNight(r, "Saint-Jérôme|1", "18:00")).toEqual(slabs);
    // Trop tôt, trop tard, ou une heure pas finie d'écrire : rien ne bouge.
    expect([shiftNight(slabs, "Saint-Jérôme|1", "05:00"), shiftNight(slabs, "Saint-Jérôme|1", "21:00"), shiftNight(slabs, "Saint-Jérôme|1", "")].every((x) => x === slabs)).toBe(true);
  });
  it("pas de place, ou l'élite : personne n'est mêlé, on dit que les filles sont sans plage", () => {
    expect(freeSlab("a", see(slabs), {})).toMatchObject({ to: null, moved: 16 });
    expect(freeSlab("e", see([...slabs, slab("r", "Saint-Jérôme-petites", 0, "18:00", "19:25", "Rosemère")]), max24)).toMatchObject({ to: null, moved: 19 });
    expect(freeSlab("vide", see([slab("vide", "", 3, "18:00", "19:25")]), {})).toEqual({ slabs: [], to: null, moved: 0 });
  });
  it("avant et après : places, heures de terrain, ventes et coûts de chaque programme", () => {
    const before = playTotals(see(slabs), programs, {}, ETE);
    const after = playTotals(see(freeSlab("c", see(slabs), max24).slabs), programs, max24, ETE);
    expect([before.seats, before.girls, after.seats, after.girls, after.over]).toEqual([80, 49, 68, 49, 0]);
    // 24 places, 14 attendues et 4 à ramener : 6 à remplir par de nouvelles familles.
    expect([before.potential, after.potential, before.open, after.open]).toEqual([4, 4, 4 + 13 + 9 + 1, 8 + 6 + 1]);
    expect(before.hours - after.hours).toBeCloseTo(85 / 60);
    expect(after.programs.map((p) => [p.id, p.seats, p.sheet, p.girls])).toEqual([["sj", 48, 40, 30], ["ac", 20, 40, 19]]);
    expect([before.money!.fullCents, after.money!.fullCents, after.money!.nowCents, after.money!.unpriced]).toEqual([60 * 67_500, 48 * 67_500, 30 * 67_500, 1]);
    // Une plage de 1 h 25, 20 séances, 150 $ de l'heure.
    expect(before.money!.costCents - after.money!.costCents).toBe(Math.round((85 / 60) * 20 * 15_000));
    expect(playTotals(see(slabs), [{ id: "sj", name: "Pré-académie (st jerome)", capacity: 40 }], {}, ETE).money).toBeNull();
  });
});

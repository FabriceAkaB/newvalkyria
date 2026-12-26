import { describe, expect, it } from "vitest";

import { NO_CLUB, readWeeks, teamKey, type ClubGirl } from "@/lib/player-clubs";
import { buildGroups, cleanSlabs, fieldNeeds, girlState, programFor, propose, readSchedules, splitDays, SUN, totalsOf, viewSlab, voteFor, zoneOf, type Slab } from "@/lib/prelim-schedule";

const girl = (name: string, over: Partial<ClubGirl> = {}): ClubGirl => ({ playerId: name, name, year: 2016, city: "Boisbriand", club: "FC Révolution", groups: [], ...over });
const slab = (over: Partial<Slab> = {}): Slab => ({ id: "s", group: "g", label: "G", day: 0, start: "18:00", end: "19:25", place: "Rosemère", ...over });
const weeks = readWeeks({ [teamKey("FC Révolution", 2016)]: { days: ["pratique", "pratique", null, null, null, "match", null], hours: [{ start: "18:00", end: "19:15" }, null] }, [teamKey("FC Boréal", 2016)]: { days: [null, null, "pratique"], hours: [null, null, { start: "17:00", end: "18:15" }] } });

describe("horaire préliminaire", () => {
  it("un club à la même heure = conflit, le même jour ailleurs = serré, soirs inconnus jamais devinés", () => {
    const g = girl("a");
    expect(girlState(g, slab(), weeks)).toBe("conflit");
    // 19 h 15 + 30 minutes de route : le bloc de 19 h 25 reste en conflit, 20 h ne l'est plus.
    expect(girlState(g, slab({ start: "19:25", end: "20:55" }), weeks)).toBe("conflit");
    expect(girlState(g, slab({ start: "20:00", end: "21:00" }), weeks)).toBe("serre");
    expect(girlState(g, slab({ day: 1 }), weeks)).toBe("conflit");
    expect(girlState(g, slab({ day: 3 }), weeks)).toBe("libre");
    expect(girlState(girl("b", { club: "ULS" }), slab(), weeks)).toBe("inconnu");
    expect(girlState(girl("c", { club: null }), slab(), weeks)).toBe("inconnu");
    expect(girlState(girl("d", { club: NO_CLUB }), slab(), weeks)).toBe("libre");
  });
  it("garde l'élite ensemble et range les autres au lieu le plus proche, par âge", () => {
    expect([zoneOf(girl("a", { city: "Prevost" })), zoneOf(girl("b", { city: "St jerome " })), zoneOf(girl("c", { city: "Laval" })), zoneOf(girl("d", { city: null }))]).toEqual(["Saint-Jérôme", "Saint-Jérôme", "Rosemère", "Rosemère"]);
    const all = [girl("e1", { groups: ["Lundi 2016-2017 AV"] }), girl("e2", { groups: ["Équipe 2015 AV", "Mercredi 2014-2015 AV"] }), girl("p"), girl("g", { year: 2014 }), girl("n", { year: null })];
    all.push(girl("sans date", { year: null, groups: ["Jeudi 2014-2015"] }));
    const groups = buildGroups(all);
    expect(groups.find((x) => x.key === "Rosemère-grandes")!.girls.map((x) => x.name)).toEqual(["g", "sans date"]);
    expect(groups.reduce((n, x) => n + x.girls.length, 0)).toBe(all.length);
    expect(groups.filter((x) => x.elite).map((x) => x.girls.map((y) => y.name))).toEqual([["e1"], ["e2"]]);
  });
  it("les votes ne comptent que pour une plage vraiment offerte aux parents", () => {
    const g = girl("a", { votes: ["Le lundi à Rosemère, de 18 h à 20 h 55"] });
    expect([voteFor(g, slab()), voteFor(g, slab({ day: SUN, start: "09:00" })), voteFor(g, slab({ day: SUN })), voteFor(g, slab({ day: 2 })), voteFor(girl("b"), slab())]).toEqual(["oui", "non", null, null, null]);
  });
  it("propose trois horaires complets, un seul lieu par jour, en évitant les conflits", () => {
    const all = [...Array.from({ length: 6 }, (_, i) => girl(`r${i}`)), ...Array.from({ length: 4 }, (_, i) => girl(`b${i}`, { club: "FC Boréal", city: "Prévost" })), girl("e", { groups: ["Lundi 2016-2017 AV"] })];
    const groups = buildGroups(all);
    const list = propose(groups, weeks);
    expect(list.map((p) => p.id)).toEqual(["semaine", "elite-dimanche", "rosemere-dimanche"]);
    for (const p of list) {
      expect(p.slabs).toHaveLength(6);
      expect(splitDays(p.slabs)).toEqual([]);
      const t = totalsOf(p.slabs.map((s) => viewSlab(s, groups, weeks)));
      expect([t.girls, t.conflit]).toEqual([all.length, 0]);
    }
    expect(list[0].slabs.every((s) => s.day < 5)).toBe(true);
    expect(list[1].slabs.filter((s) => s.group.startsWith("elite")).every((s) => s.day === SUN)).toBe(true);
  });
  it("dit quel terrain réserver, de la première à la dernière plage", () => {
    const groups = [{ key: "a", label: "", elite: false, zone: null, girls: Array.from({ length: 18 }, (_, i) => girl(`x${i}`)) }, { key: "b", label: "", elite: false, zone: null, girls: [girl("y")] }];
    const [f] = fieldNeeds([slab({ group: "a" }), slab({ group: "b", start: "19:25", end: "20:55" })].map((s) => viewSlab(s, groups, weeks)));
    expect(f).toMatchObject({ start: "18:00", end: "20:55", peak: 18, size: "Grand synthétique" });
    expect(f.hours).toBeCloseTo(2.92, 1);
    expect(splitDays([slab(), slab({ place: "Saint-Jérôme" })])).toEqual([0]);
  });
  it("relit les versions gardées et trouve le programme de chaque plage", () => {
    expect(cleanSlabs([{ day: 9 }, { day: 1, start: "19:00", end: "18:00" }, { day: 1, start: "18:00", end: "19:25" }])).toHaveLength(1);
    expect(readSchedules({ versions: [{ id: "v", name: "", slabs: [] }], chosen: "autre" })).toMatchObject({ chosen: null, versions: [{ name: "Mon horaire" }] });
    const programs = [{ id: "1", name: "Académie" }, { id: "2", name: "Pré-académie ( rosemère ) 2 emplacement" }, { id: "3", name: "Pré-académie ( st jerome ) 1 emplacement" }];
    expect([programFor(slab({ group: "elite-petites" }), programs), programFor(slab(), programs), programFor(slab({ place: "Saint-Jérôme" }), programs), programFor(slab({ place: "Laval" }), programs)]).toEqual(["1", "2", "3", null]);
  });
});

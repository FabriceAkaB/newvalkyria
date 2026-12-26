import { describe, expect, it } from "vitest";

import { DAYS, NO_CLUB, readWeeks, seasonRef, teamKey, type ClubGirl } from "@/lib/player-clubs";
import { buildGroups, cleanSlabs, fieldNeeds, girlState, programFor, propose, readSchedules, splitDays, SUN, totalsOf, viewSlab, voteFor, zoneOf, type Slab } from "@/lib/prelim-schedule";

const girl = (name: string, over: Partial<ClubGirl> = {}): ClubGirl => ({ playerId: name, name, year: 2016, city: "Boisbriand", club: "FC Révolution", groups: [], ...over });
const slab = (over: Partial<Slab> = {}): Slab => ({ id: "s", group: "g", label: "G", day: 0, start: "18:00", end: "19:25", place: "Rosemère", ...over });
const ETE = seasonRef("Été 2027");
const weeks = readWeeks({ [teamKey("FC Révolution", 2016, ETE)]: { days: ["pratique", "pratique", null, null, null, "match", null], hours: [{ start: "18:00", end: "19:15" }, null] }, [teamKey("FC Boréal", 2016, ETE)]: { days: [null, null, "pratique"], hours: [null, null, { start: "17:00", end: "18:15" }] } });

describe("horaire préliminaire", () => {
  it("une hypothèse donne un conflit possible, un club sans programme laisse la fille libre", () => {
    const g = girl("h", { club: "ULS", year: 2016 });
    const k = teamKey("ULS", 2016, ETE);
    const w = (x: object) => readWeeks({ [k]: { days: DAYS.map(() => null), note: "", ...x } });
    const taken = DAYS.map((_, i) => (i === slab().day ? "pratique" : null));
    expect([girlState(g, slab(), w({ days: taken }), ETE), girlState(g, slab(), w({ days: taken, guess: true }), ETE), girlState(g, slab(), w({ off: true, guess: true }), ETE)]).toEqual(["conflit", "selon", "libre"]);
  });
  it("un club à la même heure = conflit, le même jour ailleurs = serré, soirs inconnus jamais devinés", () => {
    const g = girl("a");
    expect(girlState(g, slab(), weeks, ETE)).toBe("conflit");
    // 19 h 15 + 30 minutes de route : le bloc de 19 h 25 reste en conflit, 20 h ne l'est plus.
    expect(girlState(g, slab({ start: "19:25", end: "20:55" }), weeks, ETE)).toBe("conflit");
    expect(girlState(g, slab({ start: "20:00", end: "21:00" }), weeks, ETE)).toBe("serre");
    expect(girlState(g, slab({ day: 1 }), weeks, ETE)).toBe("conflit");
    expect(girlState(g, slab({ day: 3 }), weeks, ETE)).toBe("libre");
    expect(girlState(girl("b", { club: "ULS" }), slab(), weeks, ETE)).toBe("inconnu");
    expect(girlState(girl("c", { club: null }), slab(), weeks, ETE)).toBe("inconnu");
    expect(girlState(girl("d", { club: NO_CLUB }), slab(), weeks, ETE)).toBe("libre");
  });
  it("une 2e pratique réservée à une partie de l'équipe n'est pas un conflit sûr", () => {
    const w = readWeeks({ [teamKey("FC Boréal", 2016, ETE)]: { days: ["pratique", null, "partie"], hours: [{ start: "18:00", end: "19:15" }, null, { start: "18:30", end: "19:45" }] } });
    const g = girl("a", { club: "FC Boréal" });
    expect([girlState(g, slab({ day: 2 }), w, ETE), girlState(g, slab({ day: 2, start: "20:30", end: "21:30" }), w, ETE), girlState(g, slab(), w, ETE)]).toEqual(["selon", "serre", "conflit"]);
    // L'hiver a ses propres soirs, et l'été d'après elle change de catégorie.
    expect([girlState(g, slab(), w, seasonRef("Hiver 2027-2028")), girlState(g, slab(), w, seasonRef("Été 2028"))]).toEqual(["inconnu", "inconnu"]);
  });
  it("l'hiver se passe dans nos gymnases, sans les votes de l'été", () => {
    const hiver = seasonRef("Hiver 2027-2028");
    const groups = buildGroups([girl("a", { votes: ["Le lundi à Rosemère"] }), girl("b", { city: "Prévost" })], hiver);
    const list = propose(groups, {}, hiver);
    expect([...new Set(list[0].slabs.map((x) => x.place))].sort()).toEqual(["Prévost", "Sainte-Thérèse"]);
    expect(totalsOf(list[0].slabs.map((x) => viewSlab(x, groups, {}, hiver)))).toMatchObject({ girls: 2, oui: 0, non: 0 });
  });
  it("garde l'élite ensemble et range les autres au lieu le plus proche, par âge", () => {
    expect([zoneOf(girl("a", { city: "Prevost" }), ETE), zoneOf(girl("b", { city: "St jerome " }), ETE), zoneOf(girl("c", { city: "Laval" }), ETE), zoneOf(girl("d", { city: null }), ETE)]).toEqual(["Saint-Jérôme", "Saint-Jérôme", "Rosemère", "Rosemère"]);
    const all = [girl("e1", { groups: ["Lundi 2016-2017 AV"] }), girl("e2", { groups: ["Équipe 2015 AV", "Mercredi 2014-2015 AV"] }), girl("p"), girl("g", { year: 2014 }), girl("n", { year: null })];
    all.push(girl("sans date", { year: null, groups: ["Jeudi 2014-2015"] }));
    const groups = buildGroups(all, ETE);
    expect(groups.find((x) => x.key === "Rosemère-grandes")!.girls.map((x) => x.name)).toEqual(["g", "sans date"]);
    expect(groups.reduce((n, x) => n + x.girls.length, 0)).toBe(all.length);
    expect(groups.filter((x) => x.elite).map((x) => x.girls.map((y) => y.name))).toEqual([["e1"], ["e2"]]);
  });
  it("les votes ne comptent que pour une plage vraiment offerte aux parents", () => {
    const g = girl("a", { votes: ["Le lundi à Rosemère, de 18 h à 20 h 55"] });
    expect([voteFor(g, slab()), voteFor(g, slab({ day: SUN, start: "09:00" })), voteFor(g, slab({ day: SUN })), voteFor(g, slab({ day: 2 })), voteFor(girl("b"), slab())]).toEqual(["oui", "non", null, null, null]);
  });
  it("compte toutes les filles : pas plus de 20 par groupe, une soirée de plus au besoin, une P1 essaie l'élite", () => {
    const all = [...Array.from({ length: 34 }, (_, i) => girl(`g${i}`, { year: 2015 - (i % 2), link: i > 10 ? "ancienne" : undefined })), girl("p1", { year: 2015, link: "contact", p1: true }), girl("choisie", { tier: "elite-petites" }), girl("sans ville", { city: null, club: "FC Boréal" })];
    const groups = buildGroups(all, ETE);
    expect(groups.every((x) => x.girls.length <= 20)).toBe(true);
    expect(groups.filter((x) => x.key.startsWith("Rosemère-grandes")).map((x) => [x.label, x.girls.length])).toEqual([["Rosemère, groupe 1 (2015)", 17], ["Rosemère, groupe 2 (2014)", 17]]);
    expect(groups.filter((x) => x.elite).map((x) => x.girls.map((y) => y.name))).toEqual([["choisie"], ["p1"]]);
    expect(groups.find((x) => x.key === "Saint-Jérôme-petites")!.girls.map((x) => x.name)).toEqual(["sans ville"]);
    for (const p of propose(groups, weeks, ETE)) {
      expect(p.slabs.map((x) => x.group).sort()).toEqual(groups.map((x) => x.key).sort());
      expect(splitDays(p.slabs)).toEqual([]);
      expect(new Set(p.slabs.map((x) => `${x.day}${x.start}`)).size).toBe(p.slabs.length);
    }
    expect(viewSlab(slab({ group: "Rosemère-grandes-1" }), groups, weeks, ETE)).toMatchObject({ count: 17 });
  });
  it("propose trois horaires complets, un seul lieu par jour, en évitant les conflits", () => {
    const all = [...Array.from({ length: 6 }, (_, i) => girl(`r${i}`)), ...Array.from({ length: 4 }, (_, i) => girl(`b${i}`, { club: "FC Boréal", city: "Prévost" })), girl("e", { groups: ["Lundi 2016-2017 AV"] })];
    const groups = buildGroups(all, ETE);
    const list = propose(groups, weeks, ETE);
    expect(list.map((p) => p.id)).toEqual(["semaine", "elite-dimanche", "lieu-dimanche"]);
    for (const p of list) {
      expect(p.slabs).toHaveLength(6);
      expect(splitDays(p.slabs)).toEqual([]);
      const t = totalsOf(p.slabs.map((s) => viewSlab(s, groups, weeks, ETE)));
      expect([t.girls, t.conflit]).toEqual([all.length, 0]);
    }
    expect(list[0].slabs.every((s) => s.day < 5)).toBe(true);
    expect(list[1].slabs.filter((s) => s.group.startsWith("elite")).every((s) => s.day === SUN)).toBe(true);
  });
  it("dit quel terrain réserver, de la première à la dernière plage", () => {
    const groups = [{ key: "a", label: "", elite: false, zone: null, girls: Array.from({ length: 18 }, (_, i) => girl(`x${i}`)) }, { key: "b", label: "", elite: false, zone: null, girls: [girl("y")] }];
    const [f] = fieldNeeds([slab({ group: "a" }), slab({ group: "b", start: "19:25", end: "20:55" })].map((s) => viewSlab(s, groups, weeks, ETE)), ETE);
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

import { describe, expect, it } from "vitest";

import { bestProposal, isClosedDay, maxFor, MAX_GIRLS_WINTER } from "@/lib/prelim-schedule";
import { DAYS, NO_CLUB, readWeeks, seasonRef, teamKey, type ClubGirl } from "@/lib/player-clubs";
import { buildGroups, placesOf, programFill, cleanSlabs, fieldNeeds, girlState, isPotential, isSemi, keysOf, loneSlabs, maybeSemi, programFor, propose, readSchedules, splitDays, SUN, totalsOf, viewSlab, voteFor, zoneOf, type Slab } from "@/lib/prelim-schedule";

const girl = (name: string, over: Partial<ClubGirl> = {}): ClubGirl => ({ playerId: name, name, year: 2016, city: "Boisbriand", club: "FC Révolution", groups: [], ...over });
const slab = (over: Partial<Slab> = {}): Slab => ({ id: "s", group: "g", label: "G", day: 0, start: "18:00", end: "19:25", place: "Rosemère", ...over });
const ETE = seasonRef("Été 2027");
const weeks = readWeeks({ [teamKey("FC Révolution", 2016, ETE)]: { days: ["pratique", "pratique", null, null, null, "match", null], hours: [{ start: "18:00", end: "19:15" }, null] }, [teamKey("FC Boréal", 2016, ETE)]: { days: [null, null, "pratique"], hours: [null, null, { start: "17:00", end: "18:15" }] } });

describe("horaire préliminaire", () => {
  it("Révolution le mardi, jeudi et vendredi : une fille du club n'est libre que les autres soirs", () => {
    const h = { start: "18:00", end: "19:25" };
    const w = readWeeks({ [teamKey("FC Révolution", 2017, ETE)]: { days: [null, "pratique", null, "pratique", "pratique", "match", null], hours: [null, h, null, h, h, null, null] }, [teamKey("FC Révolution", 2016, ETE)]: { days: [null, "pratique", null, "pratique", "pratique", "match", null], hours: [null, { start: "19:25", end: "20:55" }, null, h, h, null, null] } });
    const at = (year: number, start: string, end: string) => [0, 1, 2, 3, 4, 5, 6].map((day) => girlState(girl("r", { year }), slab({ day, start, end }), w, ETE));
    expect(at(2017, "18:00", "19:25")).toEqual(["libre", "conflit", "libre", "conflit", "conflit", "libre", "libre"]);
    // Le temps de la route : finir à 19 h 25 ailleurs et commencer à 19 h 25 ici reste un conflit.
    expect(at(2016, "19:25", "20:55")).toEqual(["libre", "conflit", "libre", "conflit", "conflit", "libre", "libre"]);
    expect(at(2017, "20:00", "21:00")[1]).toBe("serre");
    // À 16 h, tous les matchs de la ligue des Laurentides sont finis ; plus tôt dans la journée, on ne sait pas l'heure. Un club d'ailleurs n'a pas cette règle.
    expect([at(2017, "15:00", "16:25")[5], at(2017, "16:15", "17:40")[5], at(2017, "16:30", "17:55")[5], at(2017, "17:30", "18:55")[5]]).toEqual(["selon", "selon", "libre", "libre"]);
    const away = readWeeks({ [teamKey("ULS", 2016, ETE)]: { days: [null, null, null, "match"], hours: [] } });
    expect(girlState(girl("u", { club: "ULS" }), slab({ day: 3 }), away, ETE)).toBe("selon");
  });
  it("places voulues et maximum de chaque lieu, et ce qu'il manque", () => {
    const groups = buildGroups([girl("a"), girl("b", { year: 2014 })], ETE);
    const views = [slab({ id: "1", group: "Rosemère-petites" }), slab({ id: "2", group: "Rosemère-grandes", start: "19:25", end: "20:55" })].map((x) => viewSlab(x, groups, {}, ETE));
    const programs = [{ id: "p", name: "Pré-académie (Rosemère)", capacity: 60 }];
    expect(placesOf(views, programs, {})[0]).toMatchObject({ place: "Rosemère", girls: 2, want: 60, wantGuessed: true, max: 20, maxGuessed: true, room: 40, moreSlabs: 1, full: [] });
    expect(placesOf(views, programs, { Rosemère: { want: 30, max: 24 } })[0]).toMatchObject({ want: 30, wantGuessed: false, max: 24, room: 48, moreSlabs: 0 });
    expect(readSchedules({ places: { Rosemère: { want: 40, max: "x" } } }).places).toEqual({ Rosemère: { want: 40, max: null } });
  });
  it("total de places par programme et ce qu'il reste à remplir", () => {
    const groups = buildGroups([girl("a"), girl("b", { link: "essai" }), girl("c", { groups: ["Lundi 2016-2017 AV"] })], ETE);
    const views = [slab({ id: "1", group: "Rosemère-petites" }), slab({ id: "2", group: "elite-petites", day: 2 })].map((x) => viewSlab(x, groups, {}, ETE));
    const f = programFill(views, [{ id: "m", name: "Pré-académie (Montréal)", capacity: 40 }, { id: "r", name: "Pré-académie (Rosemère)", capacity: 40 }, { id: "a", name: "Académie", capacity: 1 }, { id: "x", name: "Sans places", capacity: 0 }]);
    expect(f.rows.map((r) => [r.id, r.seats, r.enrolled, r.known, r.toFill, r.slabs])).toEqual([["a", 1, 1, 0, 0, 1], ["r", 40, 1, 1, 39, 1], ["m", 40, 0, 0, 40, 0]]);
    expect([f.seats, f.enrolled, f.known, f.toFill, f.pooled, f.inSchedule]).toEqual([81, 2, 1, 79, false, { seats: 41, toFill: 39 }]);
    // Des programmes qui partagent toutes les plages : les filles comptent une fois pour l'ensemble.
    expect(programFill(views, [{ id: "t", name: "Team Valkyria", capacity: 30 }, { id: "n", name: "New Valkyria", capacity: 20 }])).toMatchObject({ seats: 50, enrolled: 2, known: 1, toFill: 48, pooled: true });
  });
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
  it("une 2e ou 3e pratique du groupe élite est obligatoire : un conflit sûr", () => {
    const w = readWeeks({ [teamKey("FC Boréal", 2016, ETE)]: { days: ["pratique", null, "partie"], hours: [{ start: "18:00", end: "19:15" }, null, { start: "18:30", end: "19:45" }] } });
    const g = girl("a", { club: "FC Boréal" });
    expect([girlState(g, slab({ day: 2 }), w, ETE), girlState(g, slab({ day: 2, start: "20:30", end: "21:30" }), w, ETE), girlState(g, slab(), w, ETE)]).toEqual(["conflit", "serre", "conflit"]);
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
  it("l'hiver : trois groupes élite par année, une pratique par semaine et une plage en alternance, sans compter une fille deux fois", () => {
    const hiver = seasonRef("Hiver 2027-2028");
    const av = (n: string, year: number) => girl(n, { year, groups: ["Lundi 2016-2017 AV"] });
    const all = [av("a", 2018), av("b", 2017), av("c", 2016), av("d", 2015), av("e", 2014), av("semi", 2013), girl("p", { year: 2016 }), girl("q", { year: 2015, city: "Prévost" })];
    const groups = buildGroups(all, hiver);
    expect(groups.filter((g) => g.elite).map((g) => [g.key, g.girls.map((x) => x.name).join("")])).toEqual([["elite-2017", "ab"], ["elite-2016", "c"], ["elite-2015", "de"]]);
    for (const p of propose(groups, {}, hiver)) {
      for (const k of ["elite-2017", "elite-2016", "elite-2015"]) {
        const mine = p.slabs.filter((x) => x.group === k);
        expect(mine.map((x) => Boolean(x.alterne)).sort(), `${p.id} ${k}`).toEqual([false, true]);
        expect(mine.find((x) => x.alterne)!.day).toBeGreaterThan(4);
      }
      expect(splitDays(p.slabs)).toEqual([]);
      expect(loneSlabs(p.slabs)).toEqual([]);
      expect(new Set(p.slabs.map((x) => x.id)).size).toBe(p.slabs.length);
      expect(totalsOf(p.slabs.map((x) => viewSlab(x, groups, {}, hiver))).girls).toBe(7);
      expect(cleanSlabs(p.slabs)).toEqual(p.slabs);
    }
    // L'été garde ses deux groupes.
    expect(buildGroups(all, ETE).filter((g) => g.elite).map((g) => g.key)).toEqual(["elite-petites", "elite-grandes"]);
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
    const all = [...Array.from({ length: 34 }, (_, i) => girl(`g${i}`, { year: 2015 - (i % 2), link: i > 10 ? "ancienne" : undefined, answered: i > 10 })), girl("p1", { year: 2015, link: "contact", p1: true }), girl("choisie", { tier: "elite-petites" }), girl("sans ville", { city: null, club: "FC Boréal" })];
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
    // Les anciennes sans réponse sont du Potentiel : elles n'ouvrent pas de groupe de plus, et sont montrées à part, jamais comptées.
    const quiet = buildGroups(all.map((g) => ({ ...g, answered: undefined })), ETE);
    expect(quiet.filter((x) => x.key.startsWith("Rosemère-grandes")).map((x) => x.key)).toEqual(["Rosemère-grandes"]);
    const v = viewSlab(slab({ group: "Rosemère-grandes" }), quiet, weeks, ETE);
    expect([v.count, v.potential.length, v.potential.every((g) => g.link === "ancienne"), Object.values(v.girls).flat().some(isPotential)]).toEqual([11, 23, true, false]);
    // Deux groupes et du Potentiel : chacune suit son âge, personne ne se perd.
    const two = buildGroups([...Array.from({ length: 24 }, (_, i) => girl(`s${i}`, { year: i < 12 ? 2015 : 2014 })), girl("q", { year: 2014, link: "ancienne" })], ETE).filter((x) => x.key.startsWith("Rosemère-grandes"));
    expect([two.map((x) => x.girls.length), two[1].girls.at(-1)!.name]).toEqual([[12, 13], "q"]);
    expect([isPotential(girl("x", { link: "essai" })), isPotential(girl("x", { link: "essai", answered: true })), isPotential(girl("x", { link: "ancienne", votes: ["Le lundi"] })), isPotential(girl("x"))]).toEqual([true, false, false, false]);
  });
  it("les 2011 à 2013 vont en semi-privé, même avancées ; une année incertaine ne se devine pas", () => {
    const l = [girl("a", { year: 2013 }), girl("b", { year: 2012, tier: "elite-grandes" }), girl("c", { year: null, groups: ["Samedi semi-privée 2013-2012"] }), girl("d", { year: null, groups: ["2013-2014"] }), girl("e", { year: 2014 }), girl("f", { year: null })];
    expect([l.filter(isSemi).map((g) => g.name), l.filter(maybeSemi).map((g) => g.name)]).toEqual([["a", "b", "c"], ["d"]]);
    expect(buildGroups(l, ETE).flatMap((g) => g.girls.map((x) => x.name)).sort()).toEqual(["d", "e", "f"]);
  });
  it("un horaire gardé suit un groupe qui se coupe en deux ou redevient un seul", () => {
    const has = (...keys: string[]) => keys.map((key) => ({ key, label: key, elite: false, zone: null, girls: [] }));
    expect(keysOf({ group: "R-grandes" }, has("R-grandes-1", "R-grandes-2"))).toEqual(["R-grandes-1"]);
    expect([keysOf({ group: "R-grandes-1", also: ["R-grandes-2"] }, has("R-grandes")), keysOf({ group: "" }, has("R-grandes"))]).toEqual([["R-grandes", "R-grandes-2"], []]);
  });
  it("Rosemère n'ouvre jamais le mercredi, dans aucune proposition", () => {
    const groups = buildGroups([girl("a"), girl("b", { year: 2014 }), girl("c", { groups: ["Lundi 2016-2017 AV"] }), girl("d", { city: "Prévost" })], ETE);
    // Tous les autres soirs sont pris par le club : le mercredi serait tentant.
    const busy = readWeeks({ [teamKey("FC Révolution", 2016, ETE)]: { days: ["pratique", "pratique", null, "pratique", "pratique", "pratique", "pratique"], hours: [] } });
    for (const p of propose(groups, busy, ETE)) expect(p.slabs.filter((x) => x.place === "Rosemère" && x.day === 2)).toEqual([]);
  });
  it("un lieu ouvert pour un seul bloc se signale", () => {
    expect(loneSlabs([slab({ id: "1" }), slab({ id: "2", start: "19:25", end: "20:55" }), slab({ id: "3", day: 4 }), slab({ id: "4", place: "Saint-Jérôme" })]).map((x) => x.id)).toEqual(["3", "4"]);
  });
  it("propose des horaires complets, un seul lieu par jour, en évitant les conflits", () => {
    const all = [...Array.from({ length: 6 }, (_, i) => girl(`r${i}`)), ...Array.from({ length: 4 }, (_, i) => girl(`b${i}`, { club: "FC Boréal", city: "Prévost" })), girl("e", { groups: ["Lundi 2016-2017 AV"] })];
    const groups = buildGroups(all, ETE);
    const list = propose(groups, weeks, ETE);
    expect(list.map((p) => p.id)).toEqual(["semaine", "elite-dimanche", "elite-samedi", "lieu-dimanche", "samedi-dimanche"]);
    for (const p of list) {
      expect(p.slabs).toHaveLength(6);
      expect(splitDays(p.slabs)).toEqual([]);
      const t = totalsOf(p.slabs.map((s) => viewSlab(s, groups, weeks, ETE)));
      expect([t.girls, t.conflit]).toEqual([all.length, 0]);
    }
    expect(list[0].slabs.every((s) => s.day < 5)).toBe(true);
    expect(list[2].slabs.filter((s) => s.group.startsWith("elite")).map((s) => [s.day, s.start])).toEqual([[5, "18:00"], [5, "19:25"]]);
    expect(list.map((p) => p.id)).toContain(bestProposal(list, groups, weeks, ETE)!.id);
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
  it("plafond gymnase hiver : 12 joueuses max par gymnase et Rosemère fermé le mercredi", () => {
    const HIVER = seasonRef("Hiver 2027-2028");
    const many = Array.from({ length: 15 }, (_, i) => girl(`h${i}`, { year: 2016, city: "Sainte-Thérèse" }));
    const groups = buildGroups(many, HIVER);
    const st = groups.filter((g) => g.zone === "Sainte-Thérèse" && g.girls.length > 0);
    expect(st.length).toBeGreaterThanOrEqual(2);
    expect(st.every((g) => g.girls.length <= MAX_GIRLS_WINTER)).toBe(true);
    expect(maxFor(slab({ place: "Sainte-Thérèse" }), {}, "hiver")).toBe(12);
    expect(maxFor(slab({ place: "Rosemère" }), {}, "ete")).toBe(20);
    expect(isClosedDay("Rosemère", 2)).toBe(true);
    expect(isClosedDay("Rosemère", 0)).toBe(false);
  });
});

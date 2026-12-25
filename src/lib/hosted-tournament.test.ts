import { describe, expect, it } from "vitest";

import { buildMatches, checkPlan, fingerprint, money, normalizeTournament, parseRoster, parseScore, planDay, podium, poolSizes, publicView, resolve, roundRobin, shifts, table, teamDays, type Finish, type Score, type Tournament } from "@/lib/hosted-tournament";

const make = (counts: number[], over: Record<string, unknown> = {}, finish: Finish = "demi"): Tournament => {
  const t = normalizeTournament({
    name: "Coupe", date: "2027-02-20", start: "09:00", end: "18:00", fields: ["T1", "T2", "T3"], matchMin: 20, changeMin: 5, guaranteed: 3, priceCents: 40000,
    categories: counts.map((_, i) => ({ id: `c${i}`, name: `Cat ${i}`, years: "2016", size: 7, finish })),
    teams: counts.flatMap((n, i) => Array.from({ length: n }, (_, k) => ({ id: `c${i}t${k}`, categoryId: `c${i}`, name: `Équipe ${i}.${k}`, club: "X", email: "secret@x.ca", status: "inscrite", players: [{ number: "7", name: "Léa Secret" }] }))),
    ...over
  });
  const p = planDay(t);
  return { ...t, matches: p.matches, scheduledFor: fingerprint(t) };
};
const S = (t: Tournament, f: (id: string, i: number) => [number, number]) => new Map<string, Score>(t.matches.map((m, i) => { const [a, b] = f(m.id, i); return [m.id, { matchId: m.id, a, b, pa: null, pb: null, done: true }]; }));

describe("les poules", () => {
  it("de 4 ou 5 dès que possible, et tout le monde y est", () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 20].map((n) => poolSizes(n).join("+"))).toEqual(["2", "3", "4", "5", "3+3", "4+3", "4+4", "5+4", "5+5", "4+4+3", "4+4+4", "5+4+4", "4+4+4+4", "4+4+4+4+4"]);
    expect(poolSizes(1)).toEqual([]);
  });
  it("chacune contre chacune, une seule fois", () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const g = roundRobin(Array.from({ length: n }, (_, i) => i)).flat().map(([a, b]) => [a, b].sort().join("-"));
      expect([g.length, new Set(g).size]).toEqual([(n * (n - 1)) / 2, (n * (n - 1)) / 2]);
    }
  });
});

describe("la promesse : 3 matchs garantis, et une journée qui se tient", () => {
  it("de 2 à 20 équipes, avec ou sans finales, chaque équipe joue au moins 3 fois et l'horaire n'a aucun conflit", () => {
    for (const finish of ["demi", "finale", "aucune"] as Finish[])
      for (let n = 2; n <= 20; n++) {
        const t = make([n], { end: "23:59" }, finish);
        const days = teamDays(t);
        expect(Math.min(...days.map((d) => d.matches)), `${n} équipes, ${finish}`).toBeGreaterThanOrEqual(3);
        expect(checkPlan(t).map((p) => p.text), `${n} équipes, ${finish}`).toEqual([]);
        expect(days.every((d) => d.minRest === null || d.minRest >= 25), `repos ${n} ${finish}`).toBe(true);
      }
  });
  it("tient aussi avec 4 matchs garantis, et plusieurs catégories en même temps", () => {
    for (const counts of [[4, 4], [6, 5, 4], [8, 6, 3], [12, 8]]) {
      const t = make(counts, { end: "23:59", guaranteed: 4 });
      expect(Math.min(...teamDays(t).map((d) => d.matches)), counts.join()).toBeGreaterThanOrEqual(4);
      expect(checkPlan(t)).toEqual([]);
    }
  });
  it("respecte la pause, et dit de combien la journée dépasse", () => {
    const t = make([8, 8], { pauseFrom: "12:00", pauseTo: "13:00", end: "23:00" });
    expect(t.matches.some((m) => m.start < 780 && m.start + 20 > 720)).toBe(false);
    const short = normalizeTournament({ ...t, end: "11:00", matches: [] });
    expect(planDay(short).overBy).toBeGreaterThan(0);
  });
  it("les demi-finales et la finale attendent, avec du repos", () => {
    const t = make([8]);
    const at = (p: string) => t.matches.filter((m) => m.phase === p).map((m) => m.start);
    expect(Math.min(...at("demi"))).toBeGreaterThan(Math.max(...at("poule")) + 25);
    expect(Math.min(...at("finale"))).toBeGreaterThan(Math.max(...at("demi")) + 25);
  });
  it("voit un conflit fait à la main", () => {
    const t = make([4]);
    const [x, y] = t.matches;
    const bad = { ...t, matches: t.matches.map((m) => (m.id === y.id ? { ...m, start: x.start, field: x.field } : m)) };
    expect(checkPlan(bad)[0].matchIds).toEqual([x.id, y.id]);
    expect(checkPlan({ ...t, matches: t.matches.map((m) => (m.phase === "finale" ? { ...m, start: 540, field: 2 } : m)) }).some((p) => /avant la fin/.test(p.text))).toBe(true);
  });
  it("une équipe à inviter ou qui refuse n'est pas dans l'horaire, et un changement se voit", () => {
    const t = make([5]);
    const less = { ...t, teams: t.teams.map((x, i) => (i ? x : { ...x, status: "refus" as const })) };
    expect(planDay(less).matches.some((m) => JSON.stringify(m).includes("c0t0"))).toBe(false);
    expect(fingerprint(less)).not.toBe(t.scheduledFor);
  });
});

describe("scores et classements", () => {
  it("3, 1 et 0 points ; à égalité, le match entre les deux, puis la différence", () => {
    const t = make([4], {}, "aucune");
    const by = (x: string, y: string) => t.matches.find((m) => JSON.stringify([m.a, m.b]).includes(`"${x}"`) && JSON.stringify([m.a, m.b]).includes(`"${y}"`))!;
    const set = new Map<string, Score>();
    const put = (x: string, y: string, gx: number, gy: number) => { const m = by(x, y); const flip = JSON.stringify(m.a).includes(`"${y}"`); set.set(m.id, { matchId: m.id, a: flip ? gy : gx, b: flip ? gx : gy, pa: null, pb: null, done: true }); };
    put("c0t0", "c0t1", 0, 1); put("c0t0", "c0t2", 9, 0); put("c0t0", "c0t3", 9, 0); put("c0t1", "c0t2", 1, 0); put("c0t1", "c0t3", 0, 1); put("c0t2", "c0t3", 2, 2);
    const rows = table(t, "c0", "A", set);
    expect(rows.map((r) => [r.teamId, r.points])).toEqual([["c0t1", 6], ["c0t0", 6], ["c0t3", 4], ["c0t2", 1]]);
    expect(podium(t, "c0", set)).toEqual(["c0t1", "c0t0", "c0t3"]);
  });
  it("les finales se remplissent toutes seules, jamais avant la fin de la poule", () => {
    const t = make([8]);
    const semi = t.matches.find((m) => m.phase === "demi")!;
    expect(resolve(t, "c0", semi.a, new Map())).toBeNull();
    const all = S(t, (_, i) => [2 + (i % 3), 1]);
    const final = t.matches.find((m) => m.phase === "finale")!;
    expect([resolve(t, "c0", semi.a, all), resolve(t, "c0", final.a, all)].every(Boolean)).toBe(true);
    const [one, two, three] = podium(t, "c0", all);
    expect(new Set([one, two, three]).size).toBe(3);
  });
  it("une finale à égalité attend les tirs au but", () => {
    const t = make([4]);
    const all = S(t, () => [1, 0]);
    const f = t.matches.find((m) => m.phase === "finale")!;
    all.set(f.id, { matchId: f.id, a: 1, b: 1, pa: null, pb: null, done: true });
    expect(podium(t, "c0", all)[0]).toBeNull();
    all.set(f.id, { matchId: f.id, a: 1, b: 1, pa: 3, pb: 4, done: true });
    expect(podium(t, "c0", all)[0]).toBeTruthy();
  });
  it("de 3 à 20 équipes, toutes les finales trouvent leurs équipes, jamais la même deux fois", () => {
    for (let n = 3; n <= 20; n++) {
      const t = make([n], { end: "23:59" });
      const all = S(t, (_, i) => [1 + (i % 4), i % 2 ? 0 : 5]);
      for (const m of t.matches.filter((x) => x.phase !== "poule")) {
        const [a, b] = [resolve(t, "c0", m.a, all), resolve(t, "c0", m.b, all)];
        expect(a && b && a !== b, `${n} ${m.label}`).toBe(true);
      }
    }
  });
});

describe("ce que les parents voient, l'argent et les bénévoles", () => {
  it("jamais une joueuse, un contact ni un montant", () => {
    const v = JSON.stringify(publicView(make([4]), []));
    expect(v).toContain("Équipe 0.0");
    expect(v).not.toMatch(/Secret|secret|40000|club/);
    const w = publicView(make([4]), [], (c) => (c === "X" ? "https://x/logo.png" : null));
    expect(w.matches[0].a).toMatchObject({ known: true, logo: "https://x/logo.png", ours: false });
    expect(w.matches.find((m) => m.phase === "finale")!.a).toMatchObject({ known: false, logo: null });
  });
  it("compte ce qui est reçu, ce qui manque et le seuil", () => {
    const t = make([4]);
    const m = money({ ...t, costs: [{ id: "x", label: "Terrain", cents: 90000 }], teams: t.teams.map((x, i) => (i ? x : { ...x, status: "payee" as const, paidCents: 40000 })) });
    expect(money({ ...t, teams: t.teams.map((x, i) => (i ? x : { ...x, club: "New Valkyria" })) })).toMatchObject({ teams: 4, unpaid: 3, owed: 120000 });
    expect(m).toEqual({ teams: 4, unpaid: 3, received: 40000, owed: 120000, costs: 90000, left: 70000, breakEven: 3 });
  });
  it("une table par terrain, et un bénévole couvre son quart", () => {
    const t = make([8], { volunteers: [{ id: "v", name: "Marc", role: "Table et pointage", field: "T1", from: "08:30", to: "18:00", confirmed: true }] });
    const s = shifts(t);
    expect(s.filter((x) => x.field === "T1").every((x) => x.who?.name === "Marc")).toBe(true);
    expect(s.filter((x) => x.field === "T2").every((x) => x.who === null)).toBe(true);
  });
  it("lit une liste de joueuses collée, et refuse un faux score", () => {
    expect(parseRoster("7 Léa Roy\nZoé Côté, 10\n\nMia")).toEqual([{ number: "7", name: "Léa Roy" }, { number: "10", name: "Zoé Côté" }, { number: "", name: "Mia" }]);
    expect([parseScore({ a: -1, b: 2 }), parseScore({ a: 2, b: 1, pa: 3, pb: 2, done: true })]).toEqual([null, { a: 2, b: 1, pa: null, pb: null, done: true }]);
  });
  it("une équipe d'un même club ne tombe pas dans la même poule quand elles se suivent", () => {
    const { pools } = buildMatches({ id: "c", name: "", years: "", size: 7, finish: "demi" }, ["a1", "a2", "b", "c", "d", "e", "f", "g"], 3);
    expect(pools.some((p) => p.teams.includes("a1") && p.teams.includes("a2"))).toBe(false);
  });
});

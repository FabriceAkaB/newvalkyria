import { describe, expect, it } from "vitest";

import { blockOf, blocksFromCalendar, blocksFromTypical, calendarGaps, cleanReview, collisions, movedMeta, needsDecision, pickToday, progressOf, rollover, score, slotIntoDay, totalOf, weekKey, type DayBlock, type SuiviTask } from "@/lib/jp-suivi";
import { cleanNumbers, latest, leadCost, moneyAt, pace, targetOn } from "@/lib/jp-suivi-kpis";

const T = "2027-01-12"; // mardi, S2
const t = (id: string, due: string, x: Partial<SuiviTask> = {}): SuiviTask => ({ id, code: id, title: id, due, planned: due, status: "a_faire", doneOn: null, week: "2027-W02", goal: "2027-01.1", block: "construire", side: "nv", priority: 2, min: 45, fixed: false, moved: 0, ...x });
const b = (block: DayBlock["block"], start: string, end: string, date = T): DayBlock => ({ date, start, end, block, label: block });

describe("semaines", () => {
  it("S1 = du 4 au 10 janvier 2027, et le changement d'année tient", () => {
    expect(["2027-01-04", "2027-01-10", "2027-01-11", "2027-01-01", "2027-04-04", "2027-12-31"].map(weekKey)).toEqual(["2027-W01", "2027-W01", "2027-W02", "2026-W53", "2027-W13", "2027-W52"]);
  });
});

describe("report", () => {
  it("passe le retard à aujourd'hui et décale la suite du même objectif seulement", () => {
    expect(rollover([t("a", "2027-01-11"), t("b", T), t("c", T, { goal: "2027-01.2" }), t("d", "2027-01-20")], T)).toEqual([{ id: "a", from: "2027-01-11", to: T, why: "retard" }, { id: "b", from: T, to: "2027-01-13", why: "suite" }]);
  });
  it("ne bouge jamais une date fixe, une tâche faite ou coupée", () => {
    expect(rollover([t("a", "2027-01-08", { fixed: true }), t("b", "2027-01-08", { status: "fait" }), t("c", "2027-01-08", { status: "abandonne" })], T)).toEqual([]);
  });
  it("sans objectif, une tâche ne décale personne", () => {
    expect(rollover([t("a", "2027-01-11", { goal: null }), t("b", T, { goal: null })], T).map((m) => m.id)).toEqual(["a"]);
  });
  it("compte les vrais reports, garde la date d'origine, demande de trancher au 3e", () => {
    let x = t("a", "2027-01-08");
    for (const why of ["retard", "suite", "demain", "retard"] as const) x = { ...x, ...movedMeta(x, T, x.due, T, why) };
    expect([x.moved, x.planned, x.log?.length, needsDecision(x), needsDecision({ ...x, fixed: true })]).toEqual([3, "2027-01-08", 4, true, false]);
  });
  it("avertit quand une préparation dépasse sa date fixe", () => {
    const fixed = t("f", "2027-01-31", { fixed: true });
    expect(collisions([fixed, t("a", "2027-02-01", { planned: "2027-01-28" }), t("b", "2027-02-02"), t("c", "2027-02-01", { planned: "2027-01-28", goal: "2027-01.2" })]).map((c) => c.task.id)).toEqual(["a"]);
  });
});

describe("les 3 priorités", () => {
  it("le choix de JP d'abord, puis la date fixe ou l'objectif n° 1", () => {
    const fixed = t("f", T, { fixed: true, goal: null, week: "x" });
    const top = t("top", T, { top: true, goal: null, week: "x" });
    expect([fixed, top, t("n1", T)].map((x) => score(x, T, "2027-W02"))).toEqual([100, 200, 100]);
  });
  it("jamais plus de 3, même après en avoir coché une", () => {
    const list = ["a", "b", "c", "d", "e"].map((x) => t(x, T));
    expect(pickToday(list, T)).toMatchObject({ todo: [{ id: "a" }, { id: "b" }, { id: "c" }], waiting: 2 });
    list[0] = { ...list[0], status: "fait", doneOn: T };
    const p = pickToday(list, T);
    expect([p.done.length, p.todo.map((x) => x.id), p.waiting]).toEqual([1, ["b", "c"], 2]);
  });
  it("rien aujourd'hui : dit la prochaine", () => {
    expect(pickToday([t("z", "2027-01-15"), t("y", "2027-01-14")], T)).toMatchObject({ todo: [], next: { id: "y" } });
  });
});

describe("agenda", () => {
  it("reconnaît ses blocs", () => {
    expect(["💻🧲 Promouvoir académie", "💻🧱 Construit l'entreprise", "⚽ Programme & expérience coaching", "🔵 Cf coaching", "Pratique : Programme intensif garçons 2015", "Souper"].map(blockOf)).toEqual(["promouvoir", "construire", "coaching", "terrain", "terrain", null]);
    expect(["🎬🐸 CONTENU (3 h) : préparer, puis tourner", "🎞️ CONTENU : montage en lot", "🛠️🐸 VENDREDI SYSTÈMES", "🧠🐸 DEEP WORK 1 (3 h)", "💻 BÂTIR : samedi", "⚽ LIVRER : la semaine des familles", "🗓️🐸 REVUE DES PRATIQUES", "⚽ Programme et expérience coaching n° 1", "🧱 Fin de journée : cocher mes 3 priorités", "🧱 Revue du défi de la semaine", "🏋️ Gym (1 h)"].map(blockOf))
      .toEqual(["promouvoir", "promouvoir", "construire", "construire", "construire", "terrain", "terrain", "coaching", null, null, null]);
    expect(blocksFromCalendar([{ summary: "🧲", date: T, start: null, end: null, startMs: 0, endMs: 0, allDay: true }])).toEqual([]);
  });
  it("place dans le premier bloc libre, pas dans un bloc fini ni plein", () => {
    const day = [b("construire", "05:00", "06:00"), b("construire", "09:00", "10:00"), b("construire", "13:00", "15:00")];
    const s = slotIntoDay([t("a", T), t("b", T), t("c", T, { block: "promouvoir" })], day, T, "08:00");
    expect([s.get("a")?.start, s.get("b")?.start, s.has("c")]).toEqual(["09:00", "13:00", false]);
  });
  it("signale un bloc absent ou trop court dans les 7 jours", () => {
    const month = { key: "2027-01", goals: [{ rank: 2 as const, block: "promouvoir" as const, side: "nv" as const, title: "x" }] };
    expect(calendarGaps([t("a", T, { min: 90 })], [b("construire", "09:00", "10:00"), b("promouvoir", "05:00", "07:00", "2027-01-20")], month, T)).toEqual([{ block: "promouvoir", need: 0, have: 0 }, { block: "construire", need: 90, have: 60 }]);
  });
  it("semaine type : lundi = 1, dimanche = 7", () => {
    const typical = [{ dow: 1, start: "05:00", end: "07:00", block: "promouvoir" as const, label: "x" }, { dow: 7, start: "08:00", end: "09:00", block: "terrain" as const, label: "y" }];
    expect(blocksFromTypical(typical, "2027-01-04", 7).map((x) => x.date)).toEqual(["2027-01-04", "2027-01-10"]);
  });
});

describe("barres et vendredi", () => {
  it("une tâche coupée sort du compte", () => {
    expect(progressOf([t("a", T, { status: "fait" }), t("b", T), t("c", T, { status: "abandonne" })])).toEqual({ done: 1, total: 2, pct: 50 });
    expect(progressOf([])).toEqual({ done: 0, total: 0, pct: 0 });
  });
  it("note sur 10, les 5 critères et la simplification exigés", () => {
    expect(totalOf(cleanReview({ week: "2027-W01", scores: [2, 1, 2, 2, 1], exercises: 3, simplification: "Moins de cônes" }))).toBe(8);
    expect(() => cleanReview({ scores: [2, 1, 2, 2], simplification: "ok ok" })).toThrow();
    expect(() => cleanReview({ scores: [2, 1, 2, 2, 3], simplification: "ok ok" })).toThrow();
    expect(() => cleanReview({ scores: [2, 1, 2, 2, 1], simplification: " " })).toThrow();
  });
});

describe("chiffres", () => {
  const offers = [{ key: "camp", label: "Camp", unit: "sem.", priceCents: 10000, final: 100 }, { key: "soir", label: "Soir", unit: "places", priceCents: 50000, final: 20 }];
  const ms = [{ on: "2027-02-11", label: "", values: { camp: 10, soir: 4 } }, { on: "2027-02-21", label: "", values: { camp: 30, soir: 4 } }];
  const open = "2027-02-01";
  const n = (on: string, sold: Record<string, number>, x = {}) => ({ on, sold, diagnostics: null, families: null, adCents: null, ...x });
  it("cible entre deux jalons, zéro avant l'ouverture, la dernière après", () => {
    expect(["2027-01-15", open, "2027-02-06", "2027-02-11", "2027-02-16", "2027-05-01"].map((d) => targetOn(ms, "camp", open, d))).toEqual([0, 0, 5, 10, 20, 30]);
  });
  it("rythme en argent, jamais deviné", () => {
    expect(pace(offers, ms, open, n("2027-02-11", { camp: 20, soir: 2 }))).toBe(1);
    expect(pace(offers, ms, open, n("2027-02-11", { camp: 5 }))).toBe(0.5);
    expect([pace(offers, ms, open, null), pace(offers, ms, open, n("2027-01-20", { camp: 3 })), pace(offers, ms, open, n("2027-02-11", {}))]).toEqual([null, null, null]);
  });
  it("garde le dernier chiffre noté de chaque case", () => {
    expect(latest([n("2027-02-15", { soir: 3 }), n("2027-02-08", { camp: 4, soir: 1 }, { diagnostics: 12 })])).toEqual(n("2027-02-15", { camp: 4, soir: 3 }, { diagnostics: 12 }));
    expect(latest([])).toBeNull();
  });
  it("argent entre les points du plan, jamais négatif", () => {
    const pts = [{ fill: 0.5, nv: 100, perso: 10, winter: 0 }, { fill: 0.8, nv: 400, perso: 40, winter: 0 }, { fill: 1, nv: 500, perso: 50, winter: 0 }];
    expect([0, 0.5, 0.65, 0.9, 1, 2].map((f) => moneyAt(pts, "nv", f))).toEqual([0, 100, 250, 450, 500, 500]);
  });
  it("refuse un chiffre impossible et calcule le coût d'un diagnostic", () => {
    expect(cleanNumbers({ on: "2027-02-01", sold: { camp: -1, soir: 2, autre: 5 }, diagnostics: 1.5 }, offers)).toEqual(n("2027-02-01", { soir: 2 }));
    expect(() => cleanNumbers({ on: "demain" }, offers)).toThrow();
    expect([leadCost(n(open, {}, { adCents: 10000, diagnostics: 5 })), leadCost(n(open, {}, { adCents: 10000 }))]).toEqual([2000, null]);
  });
});

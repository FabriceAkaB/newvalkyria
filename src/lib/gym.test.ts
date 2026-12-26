import { describe, expect, it } from "vitest";

import { lastWasLight, addDays, advise, notch, restOn, calorieTarget, cleanDay, cleanSettings, emptyEx, EXERCISES, historyOf, marksOf, mergeDays, minutesFor, missedThisWeek, skippedLast, totalPlanned, weekWorkouts, weightPace, newDay, nextPlanned, phaseOf, plannedOn, progressOf, proteinGoal, review, weekProof, setsOn, stalled, toCsv, weekOf, WORKOUTS, type DayLog, type ExerciseId, type Past, type SetLog } from "@/lib/gym";

const set = (lb: number | null, reps: number, rir: number | null = 2): SetLog => ({ lb, reps, rir, done: true });
const past = (sets: SetLog[], over: Partial<Past["log"]> = {}): Past => ({ day: "2027-01-04", sets, log: { sets, tech: "bonne", pain: false, note: "", ...over } });
const item = WORKOUTS["haut-a"].items[0];
const day = (d: string, workout: DayLog["workout"], ex: DayLog["ex"] = {}, finished = true): DayLog => ({ ...newDay(d, workout), ex, finishedAt: finished ? `${d}T20:00:00Z` : null, rev: 1 });

describe("la gym de JP", () => {
  it("donne la bonne séance chaque jour", () => {
    expect(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2028-06-27"].map((d) => plannedOn(d, 4))).toEqual(["jour0", null, "haut-a", "bas-a", null, "haut-b", null, "bas-b", null]);
    // Trois fois par semaine : on continue où on était rendu, même après une séance manquée.
    expect(plannedOn("2026-12-28", 3)).toBe("haut-a");
    expect([plannedOn("2026-12-31", 3, [day("2026-12-28", "haut-a")]), plannedOn("2027-01-04", 3, [day("2026-12-28", "haut-a")]), plannedOn("2026-12-29", 3)]).toEqual(["bas-a", "bas-a", null]);
    expect(nextPlanned("2026-12-26", 4, [])).toEqual({ day: "2026-12-28", workout: "haut-a" });
  });
  it("cinq jours : du lundi au vendredi, jamais le même muscle deux jours de suite", () => {
    expect(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"].map((d) => plannedOn(d, 5))).toEqual(["haut-a", "bas-a", "epaules-bras", "bas-b", "haut-c", null, null]);
    const main = (w: DayLog["workout"]) => new Set(WORKOUTS[w].items.filter((x) => x.ex !== "gainage" && x.ex !== "dead-bug").flatMap((x) => EXERCISES[x.ex].main as readonly string[]));
    const week = weekWorkouts(5);
    for (let n = 1; n < 5; n++) expect([...main(week[n])].filter((m) => main(week[n - 1]).has(m))).toEqual([]);
    // Chaque priorité est travaillée au moins deux fois par semaine.
    for (const m of ["pecs", "epaules", "dos", "biceps", "triceps", "quadriceps", "ischios"]) expect(week.filter((w) => main(w).has(m)).length, m).toBeGreaterThanOrEqual(2);
    expect(totalPlanned(5)).toBe(390);
    // Chaque séance complète tient dans son bloc d'une heure.
    for (const w of week) expect(minutesFor(w, "2027-03-01"), w).toBeLessThanOrEqual(60);
  });
  it("une séance manquée se reprend une à la fois, et on le dit dès la première", () => {
    const days = [day("2026-12-28", "haut-a"), day("2026-12-30", "epaules-bras")];
    expect(missedThisWeek("2027-01-02", 5, days)).toEqual(["bas-a", "bas-b", "haut-c"]);
    expect([skippedLast("2026-12-28", 5, []), skippedLast("2026-12-30", 5, [days[0]]), skippedLast("2026-12-31", 5, days)]).toEqual([false, true, false]);
    expect(skippedLast("2027-01-04", 5, [day("2027-01-02", "haut-c")])).toBe(false);
  });
  it("les preuves du jour donnent une note de semaine, sans compter avant le départ", () => {
    expect([proteinGoal(140), proteinGoal(null), proteinGoal(400)]).toEqual([4, 4, 8]);
    const s = cleanSettings({ weights: [{ on: "2026-12-26", lb: 140 }], daily: [{ on: "2026-12-26", protein: 4, sleep: true }, { on: "2026-12-26", protein: 99 }, { on: "x" }] });
    expect(s.daily).toEqual([{ on: "2026-12-26", protein: 0, sleep: false }]);
    const good = cleanSettings({ weights: s.weights, daily: [{ on: "2026-12-26", protein: 6, sleep: true }] });
    expect(weekProof("2026-12-26", good, [day("2026-12-26", "jour0")])).toEqual({ sessions: [1, 1], protein: [4, 4], nights: [1, 1], score: 100 });
    expect(weekProof("2026-12-27", good, []).score).toBe(33);
  });
  it("suit la prise de poids sur deux semaines au moins", () => {
    expect(weightPace([{ on: "2026-12-26", lb: 140 }, { on: "2027-01-02", lb: 141 }])).toBeNull();
    expect(weightPace([{ on: "2026-12-26", lb: 140 }, { on: "2027-01-09", lb: 141 }])).toBeNull();
    expect(weightPace([{ on: "2026-12-28", lb: 140 }, { on: "2027-01-04", lb: 140.5 }, { on: "2027-01-11", lb: 141 }])).toBe(0.5);
  });
  it("le bilan décide une seule chose à la fois, et laisse deux semaines entre deux changements", () => {
    const w = (...lb: number[]) => lb.map((v, n) => ({ on: addDays("2026-12-28", n * 7), lb: v }));
    const s = (lb: number[], over = {}) => cleanSettings({ weights: w(...lb), profile: { cm: 175, age: 30 }, ...over });
    expect(review("2026-12-28", s([]))).toMatchObject({ weighDue: true, missing: 3, verdict: "attends", kcal: null });
    expect([review("2027-01-10", s([140, 140])).weighDue, review("2027-01-11", s([140, 140])).weighDue]).toEqual([false, true]);
    expect(review("2027-01-05", s([140, 140]))).toMatchObject({ weighDue: false, missing: 1, verdict: "attends" });
    expect(review("2027-01-11", s([140, 140, 140]))).toMatchObject({ verdict: "trop-peu", change: 200, range: [0.35, 0.7] });
    expect(review("2027-01-11", s([140, 140, 140], { extra: 200, changedOn: "2027-01-04" }))).toMatchObject({ verdict: "trop-peu", change: 0 });
    expect(review("2027-01-11", s([140, 140.5, 141]))).toMatchObject({ verdict: "bon", change: 0 });
    expect(review("2027-01-11", s([140, 142, 144]))).toMatchObject({ verdict: "trop-vite", change: -200 });
    const base = calorieTarget(s([140]))!;
    expect(base).toBeGreaterThan(2500);
    expect(calorieTarget(s([140], { extra: 200 }))! - base).toBe(200);
    expect(calorieTarget(cleanSettings({ weights: w(140) }))).toBeNull();
  });
  it("deux séries par exercice la première semaine, puis le vrai volume", () => {
    expect([setsOn(item, "2027-01-03"), setsOn(item, "2027-01-04")]).toEqual([2, 3]);
    expect([phaseOf("2026-12-26").name, phaseOf("2027-02-01").name, phaseOf("2028-06-26").name]).toEqual(["Fondations", "Construction musculaire", "Consolidation"]);
  });
  it("monte la charge seulement quand tout est maîtrisé", () => {
    expect(advise(item, []).kind).toBe("depart");
    expect(advise(item, [past([set(20, 10), set(20, 9), set(20, 8)])])).toMatchObject({ kind: "garde", lb: 20 });
    expect(advise(item, [past([set(20, 12), set(20, 12), set(20, 12)])])).toMatchObject({ kind: "monte", lb: 22.5 });
    expect(advise(item, [past([set(20, 7), set(20, 6)])])).toMatchObject({ kind: "baisse", lb: 17.5 });
  });
  it("une séance trouvée trop légère fait monter d'un cran, jamais avec une douleur ni une série presque à fond", () => {
    const p = (sets: SetLog[], felt: "leger" | "lourd", over = {}) => ({ ...past(sets, over), felt });
    const two = [set(20, 12, null), set(20, 10, null)];
    expect(advise(item, [p(two, "leger")])).toMatchObject({ kind: "monte", lb: 22.5 });
    expect(advise(item, [p(two, "leger", { pain: true })]).kind).toBe("arret");
    expect(advise(item, [p(two, "leger", { tech: "revoir" })]).kind).toBe("garde");
    expect(advise(item, [p([set(20, 12), set(20, 12, 0)], "leger")]).kind).toBe("garde");
    expect(advise(item, [p([set(15, 12), set(20, 12)], "leger")])).toMatchObject({ kind: "garde", lb: 20 });
    expect(advise(item, [p([set(20, 12), set(20, 12)], "lourd")]).kind).toBe("garde");
    expect([notch(10, "haltere"), notch(30, "haltere"), notch(85, "machine"), notch(120, "machine")]).toEqual([2.5, 5, 5, 10]);
    expect(advise(item, [], 140, true)).toMatchObject({ kind: "depart", lb: 22.5 });
    const d = { ...newDay("2026-12-26", "jour0"), finishedAt: "2026-12-26T18:00:00Z", felt: "leger" as const };
    expect([lastWasLight([d], "2026-12-28"), lastWasLight([d], "2026-12-26")]).toEqual([true, false]);
  });
  it("garde l'échauffement et l'impression, et une vieille copie sans eux reste lisible", () => {
    expect(cleanDay({ day: "2027-01-04", workout: "haut-a", warm: ["marche", "x"], felt: "leger" })).toMatchObject({ warm: ["marche"], felt: "leger" });
    expect(cleanDay({ day: "2027-01-04", workout: "haut-a", felt: "x" })).toMatchObject({ warm: [], felt: null });
  });
  it("repos plus court en janvier, puis le vrai temps", () => {
    expect([restOn(item, "2027-01-15"), restOn(item, "2027-02-01"), restOn({ ...item, rest: 75 }, "2027-01-15")]).toEqual([90, 120, 60]);
  });
  it("propose un départ prudent d'après le poids du corps, et des repères qui montent", () => {
    expect(marksOf("developpe-incline", 140)).toEqual({ start: 20, mid: 35, end: 50 });
    expect([marksOf("gainage", 140), marksOf("curl-biceps", null)]).toEqual([null, null]);
    for (const id of Object.keys(EXERCISES) as ExerciseId[]) {
      const m = marksOf(id, 140);
      if (EXERCISES[id].load === "corps") expect(m).toBeNull();
      else expect(m!.start > 0 && m!.start < m!.mid && m!.mid < m!.end, id).toBe(true);
    }
    expect(advise(item, [], 140)).toMatchObject({ kind: "depart", lb: 20 });
    // Dès qu'il a une vraie charge, elle passe avant l'estimation.
    expect(advise(item, [past([set(15, 10), set(15, 9)])], 140).lb).toBe(15);
  });
  it("jamais de hausse avec une douleur, un geste à revoir, ou une donnée manquante", () => {
    const full = [set(20, 12), set(20, 12)];
    expect(advise(item, [past(full, { pain: true })]).kind).toBe("arret");
    expect(advise(item, [past(full, { tech: "revoir" })]).kind).toBe("garde");
    expect(advise(item, [past([set(20, 12), set(20, 12, null)])]).kind).toBe("garde");
    expect(advise(item, [past([set(20, 12), set(20, 12, 0)])]).kind).toBe("garde");
    expect(advise(item, [past([set(20, 12)])]).kind).toBe("garde");
  });
  it("gainage : du temps, jamais des livres", () => {
    expect(advise(WORKOUTS["bas-a"].items[4], [past([set(null, 45), set(null, 45)])])).toMatchObject({ kind: "monte", lb: null });
  });
  it("retrouve la dernière fois, peu importe la séance, et voit quand ça n'avance plus", () => {
    const log = (lb: number) => ({ "elevations-laterales": { ...emptyEx(0), sets: [set(lb, 12), { ...set(99, 1), done: false }] } });
    const days = [day("2026-12-28", "haut-a", log(10)), day("2026-12-31", "haut-b", log(15))];
    expect(historyOf(days, "elevations-laterales", "2027-01-04").map((p) => [p.day, p.sets.length])).toEqual([["2026-12-31", 1], ["2026-12-28", 1]]);
    expect(stalled([past([set(20, 10)]), past([set(20, 10)]), past([set(20, 10)]), past([set(20, 10)])])).toBe(true);
    expect(stalled([past([set(25, 8)]), past([set(20, 10)]), past([set(20, 10)]), past([set(20, 10)])])).toBe(false);
  });
  it("nettoie ce qui arrive, et la copie la plus récente gagne", () => {
    expect(cleanDay({ day: "2027-01-04", workout: "autre" })).toBeNull();
    const d = cleanDay({ day: "2027-01-04", workout: "haut-a", rev: 5, energy: 9, ex: { "curl-biceps": { sets: [{ lb: 22.5, reps: 10, rir: 9, done: true }, { lb: -4 }], pain: "oui" }, inconnu: {} } })!;
    expect(d.ex["curl-biceps"]).toEqual({ sets: [{ lb: 22.5, reps: 10, rir: null, done: true }, { lb: null, reps: null, rir: null, done: false }], tech: null, pain: false, note: "" });
    expect([Object.keys(d.ex), d.energy]).toEqual([["curl-biceps"], null]);
    expect(mergeDays([{ ...d, rev: 5 }], [{ ...d, rev: 9, energy: 4 }])[0].energy).toBe(4);
    expect(mergeDays([{ ...d, rev: 9, energy: 4 }], [d])[0].energy).toBe(4);
  });
  it("suit la séance, la semaine et les pesées", () => {
    const d = newDay("2026-12-26", "jour0");
    d.ex["developpe-incline"] = { ...emptyEx(0), sets: [set(20, 10), set(20, 10)] };
    expect(progressOf(d)).toEqual({ done: 1, total: 8, next: "tirage-vertical" });
    expect(weekOf("2026-12-30", 4, [day("2026-12-28", "haut-a")]).done).toBe(1);
    expect(cleanSettings({ perWeek: 7, weights: [{ on: "2026-12-26", lb: 140.04 }, { on: "x", lb: 9 }, { on: "2026-12-26", lb: 141 }] })).toEqual({ perWeek: 5, weights: [{ on: "2026-12-26", lb: 141 }], daily: [], profile: null, extra: 0, changedOn: null });
  });
  it("chaque exercice du programme existe, et l'export reste sûr dans un tableur", () => {
    const used = new Set(Object.values(WORKOUTS).flatMap((w) => w.items.map((x) => x.ex)));
    expect([...used].sort()).toEqual((Object.keys(EXERCISES) as ExerciseId[]).sort());
    const csv = toCsv([day("2026-12-28", "haut-a", { "curl-biceps": { ...emptyEx(0), sets: [set(15, 12)], note: "=1+1" } })]);
    expect(csv.split("\n")[1]).toContain("'=1+1");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

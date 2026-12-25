import { describe, expect, it } from "vitest";

import type { PayrollRow } from "@/lib/coach-payroll-data";
import { addRecord, dayActivities, finishedReports, missingRecord, normalizeEvening, presenceItems, punctuality, reminderEmail, reportItems, reportState, toRemind, type EveningRecord } from "@/lib/evening-check";

const H = 3_600_000;
const at = (iso: string) => Date.parse(iso);
// Pratique du lundi 4 janv. 2027, finie à 19 h 30 à Montréal (00 h 30 UTC) ; limite le 7 au soir, fermeture le 9 au soir.
const END = at("2027-01-05T00:30:00Z");
const row = (over: Partial<PayrollRow> = {}) =>
  ({ assignmentId: "a1", coachId: "m", coachName: "Maéva D.", activityId: "x1", activityDate: "2027-01-04", activityStart: "18:00", activityEnd: "19:30", activityLabel: "Filles", attendance: "present", confirmed: true, reportMissing: { attendance: 0, evaluations: 1, feedback: 0 }, missingDetail: ["1 évaluation à faire (Stella R.)"], role: "Entraîneur principal", reportConfirmedAt: null, reportExcused: false, practiceCancelled: false, ...over }) as unknown as PayrollRow;
const stateAt = (nowMs: number, over: Partial<PayrollRow> = {}) => reportItems([row(over)], { nowMs })[0]?.state;

describe("état d'un rapport", () => {
  it("3 jours pour finir, puis en retard, fermé après 5 jours", () => {
    expect(stateAt(END + 2 * H)).toBe("a-faire");
    expect(stateAt(END + 48 * H)).toBe("bientot");
    expect(stateAt(END + 73 * H)).toBe("en-retard");
    expect(stateAt(END + 121 * H)).toBe("ferme");
  });
  it("un rapport fini est jugé à la date où il a été fini, même rouvert après", () => {
    const done = (h: number) => ({ reportConfirmedAt: new Date(END + h * H).toISOString() });
    expect(stateAt(END + 200 * H, done(71))).toBe("a-temps");
    expect(stateAt(END + 200 * H, done(80))).toBe("fait-en-retard");
    expect(stateAt(END + 200 * H, done(130))).toBe("ferme");
  });
  it("jamais contre l'éducateur quand la date manque, ou quand JP l'a accepté", () => {
    expect(reportState({ endMs: END, doneAtMs: null, complete: true, nowMs: END + 200 * H })).toBe("sans-date");
    expect(stateAt(END + 200 * H, { reportExcused: true })).toBe("accepte");
  });
  it("seulement les coachs présents et confirmés, avec un rapport demandé, depuis le 18 décembre", () => {
    const none = (over: Partial<PayrollRow>, skip?: string) => expect(reportItems([row(over)], { nowMs: END + 2 * H, skipCoachId: skip })).toEqual([]);
    none({ role: "Assistant" });
    none({ confirmed: false });
    none({ attendance: "absent" });
    none({ reportMissing: null });
    none({ practiceCancelled: true });
    none({ activityDate: "2026-12-17" });
    none({}, "m");
    expect(reportItems([row()], { nowMs: END - H })).toEqual([]);
  });
});

it("assiduité : à temps, en retard, à faire", () => {
  const rows = [row(), row({ assignmentId: "a2", activityDate: "2026-12-28" }), row({ assignmentId: "a3", activityDate: "2026-12-29", reportConfirmedAt: "2026-12-30T12:00:00Z" })];
  expect(punctuality(reportItems(rows, { nowMs: END + 2 * H }))).toEqual([{ coachId: "m", name: "Maéva D.", onTime: 1, late: 1, open: 1 }]);
});

it("rapports finis : la date, et la paie qu'ils touchent", () => {
  // Pratiques du mardi 22 déc. (période de la paie du 8 janvier).
  const dec = (id: string, doneAt: string | null, over = {}) => row({ assignmentId: id, activityDate: "2026-12-22", reportConfirmedAt: doneAt, ...over });
  const pays = (rows: PayrollRow[]) => finishedReports(reportItems(rows, { nowMs: at("2026-12-24T20:00:00Z") }), "2026-12-24").map((f) => f.payDate);
  expect(pays([dec("a", "2026-12-23T15:00:00Z")])).toEqual(["2027-01-08"]);
  expect(pays([dec("a", "2026-12-23T15:00:00Z"), dec("b", null)])).toEqual([null]);
  // Pratique du 18 déc., rapport fini le 21 : paie du 25, regroupée avec le 8 janvier.
  expect(pays([dec("a", "2026-12-21T15:00:00Z", { activityDate: "2026-12-18" })])).toEqual(["2027-01-08"]);
});

it("présences pas confirmées, et qui était là ce jour-là", () => {
  const rows = [row(), row({ assignmentId: "b", coachId: "w", coachName: "William", confirmed: false }), row({ assignmentId: "c", coachId: "n", coachName: "Noura", attendance: "absent", confirmed: false })];
  expect(presenceItems(rows, { nowMs: END + H, from: "2027-01-01" }).map((p) => p.name)).toEqual(["William"]);
  const practices = [{ activityId: "x1", date: "2027-01-04", start: "18:00", end: "19:30", group: "Filles" }, { activityId: null, date: "2027-01-04", start: "19:30", end: "20:55", group: "Autres" }];
  expect(dayActivities(practices, rows, "2027-01-04", END + 3 * H)).toMatchObject([{ confirmed: ["Maéva D."], waiting: ["William"], absent: ["Noura"] }, { confirmed: [] }]);
  expect(dayActivities(practices, rows, "2027-01-04", END + H)).toHaveLength(1);
});

describe("relevés du soir", () => {
  const rec = (day: string, reportsLate = 0): EveningRecord => ({ day, at: `${day}T03:25:00Z`, mcsProblem: null, activities: 1, noCoach: 0, unconfirmed: 0, reportsSoon: 0, reportsLate, reportsClosed: 0, shortOn: null });
  it("un seul par jour : 23 h remplace 22 h", () => {
    const s = addRecord(addRecord(normalizeEvening(null), rec("2027-01-04")), rec("2027-01-04", 2));
    expect(s.records).toHaveLength(1);
    expect(s.records[0].reportsLate).toBe(2);
    expect(normalizeEvening(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it("dit quand la vérification d'hier n'a pas roulé, jamais avant la première", () => {
    const s = addRecord(normalizeEvening(null), rec("2027-01-04"));
    expect(missingRecord(s, "2027-01-05", 9)).toBe(false);
    expect(missingRecord(s, "2027-01-06", 9)).toBe(true);
    expect(missingRecord(s, "2027-01-06", 6)).toBe(false);
    expect(missingRecord(normalizeEvening(null), "2027-01-06", 9)).toBe(false);
  });
});

it("rappel : éteint par défaut, une fois par rapport, sans aucun nom de fille", () => {
  expect(normalizeEvening({}).remind).toBe(false);
  const items = reportItems([row()], { nowMs: END + 48 * H });
  expect(toRemind(items, [])).toHaveLength(1);
  expect(toRemind(items, ["a1"])).toEqual([]);
  const m = reminderEmail("Maéva", items, "https://www.newvalkyria.com");
  expect(m.text).toContain("1 évaluation à faire");
  expect(m.text + m.html).not.toContain("Stella");
  expect(m.html).toContain("/entraineur/activites/x1");
});

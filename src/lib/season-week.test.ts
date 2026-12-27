import { describe, expect, it } from "vitest";

import { EMPTY_INPUTS, normalizeInputs, type LaunchInputs } from "@/lib/launch-calculator";
import { seasonWeek, type WeekProgram } from "@/lib/season-week";

const p = (id: string, over: Partial<LaunchInputs>): WeekProgram => ({ id, name: id, launched: true, inputs: normalizeInputs({ ...EMPTY_INPUTS, startTime: "18:00", endTime: "19:30", location: "Rosemère", ...over }) });

describe("la semaine type du simulateur", () => {
  it("compte les heures de JP, les camps à part", () => {
    const w = seasonWeek([p("a", { days: [1, 3], jpLed: true }), p("b", { days: [2], coachLines: [{ name: "JP", hours: null, hourlyCents: 0 }, { name: "Noura", hours: null, hourlyCents: 3_000 }] }), p("c", { days: [4], coachLines: [{ name: "Maéva", hours: null, hourlyCents: 4_000 }] }), p("camp", { format: "camp", days: [1, 2], startTime: "09:00", endTime: "12:00", jpLed: true })]);
    expect([w.jpHours, w.jpCampHours]).toEqual([4.5, 6]);
    expect(w.blocks.filter((b) => b.day === 2).map((b) => [b.id, b.jp])).toEqual([["camp", "seul"], ["b", "equipe"]]);
    expect([w.freeEvenings, w.jpFreeEvenings]).toEqual([[5], [4, 5]]);
  });
  it("nomme les conflits : JP à deux endroits, le même terrain, ou deux équipes de coachs", () => {
    const kinds = (a: Partial<LaunchInputs>, b: Partial<LaunchInputs>) => seasonWeek([p("a", { days: [1], ...a }), p("b", { days: [1], ...b })]).clashes.map((c) => c.kind);
    expect(kinds({ jpLed: true }, { jpLed: true, location: "Laval" })).toEqual(["jp"]);
    expect(kinds({}, { location: "ROSEMERE" })).toEqual(["terrain"]);
    expect(kinds({}, { location: "Laval" })).toEqual(["equipe"]);
    expect(kinds({ location: "" }, { location: "" })).toEqual(["equipe"]);
    expect(seasonWeek([p("a", { days: [1, 2, 3] }), p("b", { days: [2, 3] })]).clashes).toEqual([{ days: [2, 3], kind: "terrain", names: ["a", "b"] }]);
    expect(kinds({}, { startTime: "19:30", endTime: "21:00" })).toEqual([]);
    expect(kinds({ startDate: "2027-05-01", endDate: "2027-06-30" }, { startDate: "2027-07-01", endDate: "2027-08-31" })).toEqual([]);
  });
  it("sans heure, le jour se voit quand même ; sans jour, il reste à choisir", () => {
    const w = seasonWeek([p("a", { days: [6], startTime: null, endTime: null, hoursPerSession: 2 }), p("b", { days: [], jpLed: true, hoursPerSession: 2.5 })]);
    expect(w.blocks[0]).toMatchObject({ start: null, hours: 2 });
    expect(w.unplaced).toEqual([{ id: "b", name: "b", jp: true, hours: 2.5 }]);
  });
});

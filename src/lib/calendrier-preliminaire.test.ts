import { describe, expect, it } from "vitest";

import { calendarHref, offOf, prelimSummary, prelimWeek, programsOf, readCalendarQuery } from "@/lib/calendrier-preliminaire";

describe("calendrier préliminaire", () => {
  it("chaque plage vient d'un programme du lancement, sans conflit", () => {
    for (const w of ["ete", "A", "B"] as const) {
      const slots = prelimWeek(w);
      for (const s of slots) expect(programsOf(s).length, s.title).toBeGreaterThan(0);
      const r = prelimSummary(slots);
      expect(r.clashes).toEqual([]);
      expect(r.perso).toBeGreaterThan(0);
      expect(r.places.length).toBeGreaterThan(0);
    }
    expect(prelimWeek("ete").filter((s) => s.side === "perso").map((s) => s.day)).toEqual([3, 3]);
  });
  it("suit les réglages du lancement", () => {
    const off = offOf({ scope: "core", summerOn: false, off: ["garcons"] });
    expect(off).toEqual(expect.arrayContaining(["vendredi", "camp", "garcons-ete", "garcons"]));
    expect(prelimWeek("ete", off).some((s) => s.side === "perso" || s.day === 4)).toBe(false);
    expect(prelimWeek("A", off).some((s) => s.day === 1)).toBe(false);
    const q = Object.fromEntries(new URL(calendarHref("B", off, "70"), "https://x").searchParams);
    expect(readCalendarQuery(q)).toEqual({ week: "B", fill: "70", off });
    expect(readCalendarQuery({ semaine: "zz", sans: "<b>" })).toEqual({ week: "ete", fill: "85", off: [] });
  });
});

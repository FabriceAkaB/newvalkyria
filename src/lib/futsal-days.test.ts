import { describe, expect, it } from "vitest";

import { futsalTeams, weekendDays } from "@/lib/futsal-days";

describe("les journées de futsal de l'élite", () => {
  it("alterne pratique et match chaque fin de semaine, sans les Fêtes ni la relâche", () => {
    for (const day of [5, 6] as const) {
      const l = weekendDays("Hiver 2027-2028", day);
      expect(l.every((d) => (new Date(`${d.date}T12:00:00Z`).getUTCDay() + 6) % 7 === day)).toBe(true);
      expect(l[0].kind).toBe("pratique");
      l.forEach((d, i) => expect(d.kind).toBe(i % 2 ? "match" : "pratique"));
      expect(l.some((d) => (d.date >= "2027-12-20" && d.date <= "2028-01-03") || (d.date >= "2028-03-01" && d.date <= "2028-03-07"))).toBe(false);
      expect(l[0].date >= "2027-10-15" && l.at(-1)!.date <= "2028-04-18").toBe(true);
    }
    expect(weekendDays("Hiver 2027-2028", 5)).toHaveLength(24);
  });
  it("plafond gymnase à 12 filles : 2 équipes de 6 en 5 contre 5, au moins une", () => expect([futsalTeams(12), futsalTeams(8), futsalTeams(4)]).toEqual([2, 1, 1]));
});

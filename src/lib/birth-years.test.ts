import { describe, expect, it } from "vitest";

import { birthYearBreakdown, birthYearOf, categoryYears } from "@/lib/birth-years";

describe("années de naissance", () => {
  it("lit l'année et refuse une date impossible", () => {
    expect(birthYearOf("2018-07-02", 2026)).toBe(2018);
    expect(birthYearOf("2026-08-26", 2026)).toBeNull();
    expect(birthYearOf(null, 2026)).toBeNull();
  });
  it("lit les années d'une catégorie", () => {
    expect(categoryYears("2017-2018")).toEqual([2017, 2018]);
    expect(categoryYears("2013–2012")).toEqual([2012, 2013]);
    expect(categoryYears("2016")).toEqual([2016]);
  });
  it("sépare les 2017 et les 2018 d'une même catégorie et signale le reste", () => {
    const b = birthYearBreakdown(
      [
        { id: "a", player_dob: "2017-01-12", category_label: "2017-2018" },
        { id: "b", player_dob: "2018-11-29", category_label: "2017-2018" },
        { id: "c", player_dob: "2017-04-13", category_label: "2016" },
        { id: "d", player_dob: null, category_label: "2015" },
        { id: "e", player_dob: "2026-08-26", category_label: "2015" }
      ],
      2026
    );
    expect(b.years).toEqual([{ year: 2018, ids: ["b"] }, { year: 2017, ids: ["a", "c"] }]);
    expect(b.outside).toEqual([{ id: "c", year: 2017, category: "2016" }]);
    expect(b.missing).toEqual(["d"]);
    expect(b.invalid).toEqual(["e"]);
  });
});

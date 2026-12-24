import { describe, expect, it } from "vitest";

import type { GirlStatus } from "@/lib/launch-clients";
import { DEFAULT_GROUPS, defaultMilestones, groupOfGirl, groupViews, normalizeGroups } from "@/lib/launch-groups";

const girl = (key: string, year: number | null, elite: boolean, bucket: GirlStatus["bucket"]): GirlStatus => ({ key, first: key, last: "", familyKey: "", bucket, slots: [], source: null, noted: false, year, elite });

describe("groupes de la prochaine saison", () => {
  it("place chaque fille selon son année et son niveau ; le choix de JP passe avant", () => {
    expect(groupOfGirl(girl("a", 2016, true, "sure"), DEFAULT_GROUPS)).toBe("1617-elite");
    expect(groupOfGirl(girl("a", 2014, false, "sure"), DEFAULT_GROUPS)).toBe("1415-academie");
    expect(groupOfGirl(girl("a", 2019, false, "sure"), DEFAULT_GROUPS)).toBeNull();
    expect(groupOfGirl(girl("a", 2016, false, "sure"), { ...DEFAULT_GROUPS, placed: { a: "1617-elite" } })).toBe("1617-elite");
    expect(groupOfGirl(girl("a", 2016, true, "sure"), { ...DEFAULT_GROUPS, placed: { a: "" } })).toBeNull();
  });
  it("dit combien il en manque pour 20, sans compter les peut-être, et montre celles à placer", () => {
    const v = groupViews([girl("a", 2016, true, "sure"), girl("b", 2017, true, "probable"), girl("c", 2016, true, "non"), girl("d", null, false, "sure")], DEFAULT_GROUPS);
    expect(v[0]).toMatchObject({ toFind: 19, probable: [{ key: "b" }], gone: [{ key: "c" }] });
    expect(v.at(-1)).toMatchObject({ group: null, sure: [{ key: "d" }] });
  });
  it("nettoie ce qui est mal formé et cale les dates sur l'ouverture", () => {
    expect(normalizeGroups(null)).toBe(DEFAULT_GROUPS);
    expect(normalizeGroups({ list: [{ name: "X", years: [2016, "a"], goal: -2 }] }).list[0]).toMatchObject({ years: [2016], goal: 20 });
    expect(defaultMilestones("2027-02-01", "2027-05-01").map((x) => x.on)).toEqual(["2027-01-20", "2027-02-01", "2027-02-15", "2027-02-28", "2027-04-21", "2027-05-01"]);
  });
});

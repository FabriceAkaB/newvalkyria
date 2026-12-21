import { describe, expect, it } from "vitest";

import { familyBoxStatus, trackingUrl, EMPTY_BOX, boxStep } from "@/lib/jersey-box";
import { teamNoticeTo } from "@/lib/birthday-party";
import { birthYear, buildBook, filterBook, type BookEntry } from "@/lib/client-book";

const e = (p: Partial<BookEntry>): BookEntry => ({ email: "a@x.com", parent: "Julie Roy", phone: "1", first: "Léa", last: "Roy", birth: "2016-03-01", gender: "fille", status: "ancienne", where: "Été 2026", at: "2026-05-01", ...p });

describe("carnet des familles", () => {
  it("une famille par courriel, une enfant une seule fois, le meilleur statut", () => {
    const b = buildBook([e({}), e({ email: "A@x.com ", status: "inscrite", where: "Hiver", at: "2026-10-01", first: "Lea" }), e({ first: "Tom", birth: "2018", gender: "garcon", status: "contact" })]);
    expect(b).toHaveLength(1);
    expect(b[0].children.map((c) => [c.name, c.year, c.status])).toEqual([["Lea Roy", 2016, "inscrite"], ["Tom Roy", 2018, "contact"]]);
    expect([b[0].status, b[0].seasons]).toEqual(["inscrite", ["Hiver", "Été 2026"]]);
  });
  it("l'année et le genre doivent être ceux du même enfant", () => {
    const b = buildBook([e({}), e({ first: "Tom", birth: "2018", gender: "garcon" })]);
    expect(filterBook(b, { year: 2018, gender: "garcon" })).toHaveLength(1);
    expect(filterBook(b, { year: 2016, gender: "garcon" })).toHaveLength(0);
  });
  it("courriel invalide ignoré, année lue dans une date ou une catégorie", () => {
    expect(buildBook([e({ email: "rien" }), e({ email: null })])).toEqual([]);
    expect([birthYear("2016-03-01"), birthYear("2017-2018"), birthYear("10 ans")]).toEqual([2016, 2017, null]);
  });
});

describe("boîte vue par la famille", () => {
  it("rien tant qu'elle n'est pas prête, puis le suivi du colis", () => {
    expect(familyBoxStatus(EMPTY_BOX, false)).toBeNull();
    const b = { ...EMPTY_BOX, shirtSize: "M", shortSize: "M", sockSize: "M", shirtName: "LEA", shirtNumber: "7", ready: true, tracking: "1234 5678 9012 3456" };
    expect(boxStep(b, false)).toBe("livrer");
    expect(familyBoxStatus(b, false)?.url).toContain("/details/1234567890123456");
    expect(trackingUrl("Autre", "123456789")).toBeNull();
    expect(trackingUrl("", "x/../y")).toBeNull();
  });
});

it("la personne fêtée n'est jamais prévenue de sa propre fête", () => {
  expect(teamNoticeTo("Maéva Desjardins", "jp", "ch")).toEqual(["jp", "ch"]);
  expect(teamNoticeTo("Christine Durand", "jp", "ch")).toEqual(["jp"]);
  expect(teamNoticeTo("Jean-Paul Aka Boidi", "jp", "ch")).toEqual(["ch"]);
});

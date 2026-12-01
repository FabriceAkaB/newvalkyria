import { describe, expect, it } from "vitest";

import { mergeCalendar, readReview, reviewScore, type CalendarItem } from "@/lib/consultant-core";

const ID = "11111111-1111-4111-8111-111111111111";
const item = (p: Partial<CalendarItem>): CalendarItem => ({ key: "k", date: "2026-11-30", start: "18:00", label: "2016-2017 AV", kind: "pratique", activityId: null, ...p });

describe("readReview", () => {
  it("analyse de l'activité : textes seulement, jamais de notes", () => {
    expect(readReview({ strengths: " Bon rythme ", criteria: { passe: 5 } }, "match")).toEqual({ registrationId: null, positionCode: null, criteria: {}, strengths: "Bon rythme", toImprove: null, comment: null });
  });
  it("joueuse à un match : critères connus de 1 à 5 seulement", () => {
    expect(readReview({ registrationId: ID, positionCode: "MC", criteria: { passe: 4, dribble: 9, inconnu: 3 } }, "match")).toMatchObject({ registrationId: ID, positionCode: "MC", criteria: { passe: 4 } });
  });
  it("joueuse à une pratique : les 3 critères", () => expect(readReview({ registrationId: ID, criteria: { Prestation: 3, passe: 5 } }, "pratique")?.criteria).toEqual({ Prestation: 3 }));
  it("vide ou joueuse illisible : rien", () => {
    expect(readReview({}, "match")).toBeNull();
    expect(readReview({ registrationId: "x", comment: "y" }, "match")).toBeNull();
    expect(readReview(null, "pratique")).toBeNull();
  });
});

describe("reviewScore", () => {
  it("pratique ramenée sur 10, vide = pas de note", () => {
    expect(reviewScore({ criteria: { Prestation: 4, Attitude: 5 } })).toBe(9);
    expect(reviewScore({ criteria: {} })).toBeNull();
  });
});

describe("mergeCalendar", () => {
  it("une seule ligne pour la même activité, l'activité du site d'abord", () => {
    const out = mergeCalendar([item({ activityId: "a1" })], [item({ start: "18:10", label: "Lundi 2016-2017 AV" }), item({ activityId: "a1" }), item({ kind: "match", start: "18:00", label: "Match" }), item({ start: "19:30" })]);
    expect(out.map((x) => [x.start, x.kind, x.activityId])).toEqual([["18:00", "pratique", "a1"], ["18:00", "match", null], ["19:30", "pratique", null]]);
  });
});

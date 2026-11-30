import { describe, expect, it } from "vitest";

import { computeReport } from "@/lib/coach-report";
import { summarizeResults } from "@/lib/practice-survey-results-core";
import { estimateAnswers, isSkipReason, readSkip } from "@/lib/survey-skip";

const none = (registrationId: string) => ({ registrationId, rating: null, fatigue: null });

describe("sondage pas complété", () => {
  it("note estimée = moyenne de ses propres réponses, arrondie", () => {
    const e = estimateAnswers([none("a")], [{ registrationId: "a", rating: 10, fatigue: 7 }, { registrationId: "a", rating: 6, fatigue: 8 }, { registrationId: "z", rating: 1, fatigue: 1 }]);
    expect(e).toEqual([{ registrationId: "a", rating: 8, fatigue: 8, source: "elle" }]);
  });
  it("sans réponse passée : moyenne du groupe ; sans rien du tout : aucune note inventée", () => {
    expect(estimateAnswers([none("a"), none("b")], [{ registrationId: "a", rating: 9, fatigue: 4 }])[1]).toEqual({ registrationId: "b", rating: 9, fatigue: 4, source: "groupe" });
    expect(estimateAnswers([none("a")], [])).toEqual([{ registrationId: "a", rating: null, fatigue: null, source: "aucune" }]);
  });
  it("une vraie réponse n'est jamais remplacée", () => {
    const past = [{ registrationId: "a", rating: 5, fatigue: 5 }];
    expect(estimateAnswers([{ registrationId: "a", rating: 10, fatigue: 2 }], past)).toEqual([]);
    expect(estimateAnswers([{ registrationId: "a", rating: null, fatigue: 9 }], past)).toEqual([{ registrationId: "a", rating: 5, fatigue: null, source: "elle" }]);
  });
  it("raison connue seulement ; pas déclaré = null", () => {
    expect(isSkipReason("temps")).toBe(true);
    expect(isSkipReason("x")).toBe(false);
    expect(readSkip({ survey_skipped_at: null })).toBeNull();
    expect(readSkip({ survey_skipped_at: "2026-11-29", survey_skipped_reason: "borne" })).toMatchObject({ reason: "borne", approved: false });
  });
  it("une note estimée ne compte pas dans les moyennes", () => {
    const row = { registrationId: "a", name: "A", practiceRating: null, fatigue: null, estimatedRating: 9, estimatedFatigue: 4, coachHelped: null, coachHelpers: [], peerHelped: null, peerHelpers: [], themeAnswer: null, themeCorrect: null, wantsMore: [] };
    expect(summarizeResults([row])).toMatchObject({ respondents: 0, pleasure: null, fatigue: null });
  });
  it("le rapport n'attend plus le sondage une fois accepté, mais attend toujours le reste", () => {
    const base = { activity: { activity_type: "Pratique", activity_date: "2026-11-25", title: "Filles 2016" }, roster: [{ registrationId: "a", name: "Léa" }], attendance: [{ registration_id: "a", status: "present" as const }], evaluations: [] };
    expect(computeReport(base).feedbackMissing).toEqual(["Léa"]);
    const skipped = computeReport({ ...base, surveySkipped: true });
    expect(skipped.feedbackMissing).toEqual([]);
    expect(skipped.complete).toBe(false);
  });
});

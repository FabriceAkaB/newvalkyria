import { describe, expect, it } from "vitest";
import { dueAt, uniqueMatches, videoTask } from "@/lib/match-video-watch";

describe("vidéo du match chez les parents", () => {
  it("due 6 h après la fin du dernier match du jour", () => {
    const at = dueAt([{ date: "2026-12-13", start: "16:30", end: "18:00", label: "a" }, { date: "2026-12-13", start: "10:00", end: null, label: "b" }], 0);
    expect(at).toBe((18 * 60 + 360) * 60_000);
  });
  it("un match du site et sa plage à la même heure comptent une fois", () => {
    expect(uniqueMatches([{ date: "2026-12-13", start: "16:30:00", end: null, label: "a" }, { date: "2026-12-13", start: "16:30", end: null, label: "b" }])).toHaveLength(1);
  });
  it("dit combien de vidéos manquent", () => {
    expect(videoTask("2026-12-13", [{ date: "2026-12-13", start: "16:30", end: "18:00", label: "contre Stanley" }], 0).details).toContain("il en manque 1");
  });
});

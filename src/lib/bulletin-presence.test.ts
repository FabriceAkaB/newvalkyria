import { describe, expect, it } from "vitest";
import { parseBulletinPresences, presenceFromMcs } from "@/lib/bulletin-presence";

describe("présence du bulletin lue dans MonClubSportif", () => {
  it("compte les pratiques assignées, sans les matchs, les annulées ni les doublons ; sans réponse = présente", () => {
    const cell = (eventId: number, date: string, state: string | undefined, game = false, cancelled = false) => ({ eventId, date, state, game, cancelled });
    const p = presenceFromMcs(
      [cell(1, "2026-10-01", "present"), cell(2, "2026-10-08", "absent"), cell(3, "2026-10-15", "unknown"), cell(4, "2026-10-18", "present", true), cell(5, "2026-10-22", "present", false, true), cell(1, "2026-10-01", "present"), cell(6, "2026-12-20", "present"), cell(7, "2026-10-29", "late")],
      "2026-09-01",
      "2026-12-15"
    );
    expect(p).toEqual({ present: 3, total: 4, absent: 1, noAnswer: 1 });
  });
  it("lit le réglage, avec ou sans enveloppe rows", () => {
    expect(parseBulletinPresences(JSON.stringify({ rows: { "a:mi-saison": { present: 5, total: 6, absent: 1, noAnswer: 0 }, "b:mi-saison": { present: 0, total: 0 } } }))).toEqual({ "a:mi-saison": { present: 5, total: 6, absent: 1, noAnswer: 0 } });
    expect(parseBulletinPresences("pas du json")).toEqual({});
  });
});

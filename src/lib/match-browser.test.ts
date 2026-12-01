import { describe, expect, it } from "vitest";

import { matchesFilter, shortTeam, teamsOf, toBrowserMatch } from "@/lib/match-browser";
import type { MatchCard } from "@/lib/match-results-core";

const card = (p: Partial<MatchCard>): MatchCard =>
  ({ id: "m", activityId: "a", slotId: null, kind: "Match", date: "2026-11-22", start: "17:00", end: null, category: "Équipe 2015 avancé (filles)", location: "Complexe sportif Terrebonne, terrain 4", field: null, opponent: "JF PREPA · Academie JF PREPA", opponentLogo: null, homeAway: "home", status: "scheduled", scoreUs: null, scoreThem: null, summary: null, analysis: { strengths: "", fixes: "", actions: "" }, videoUrl: null, videoPath: null, activityVideoUrl: null, playerCount: 0, ourName: "New Valkyria", organization: null, filmed: [], filmPending: false, ...p }) as MatchCard;
const row = (p: Partial<MatchCard>) => toBrowserMatch(card(p), "2026-12-01", (m) => `/x/${m.id}`);

describe("chercher un match", () => {
  it("la même équipe écrite de deux façons = une équipe", () => {
    expect(shortTeam("Équipe 2016-2017 intermédiaire (filles)")).toBe("2016-2017 INT");
    expect(shortTeam("Programme intensif Garçons 2015")).toBe("Garçons 2015");
    expect(teamsOf([row({}), row({ category: "Équipe 2015 AV" }), row({ category: "Équipe 2015 INT" })])).toEqual([
      { id: "2015av", label: "2015 AV", count: 2 },
      { id: "2015int", label: "2015 INT", count: 1 }
    ]);
  });
  it("vidéo : lien direct, sinon c'est écrit", () => {
    expect(row({ filmed: [{ id: "v", title: "t" }] })).toMatchObject({ video: "oui", videoHref: "/x/m#video", videoOutside: false });
    expect(row({ videoUrl: "https://youtu.be/abcdefghijk" })).toMatchObject({ video: "oui", videoOutside: true });
    expect(row({}).video).toBe("non");
    expect(row({ filmPending: true }).video).toBe("preparation");
    expect(row({ date: "2026-12-12" }).video).toBe("a-venir");
    expect(row({ category: "Programme intensif Garçons 2015" }).video).toBe("jamais");
  });
  it("filtre par équipe, par vidéo et par mots (accents ignorés)", () => {
    const m = row({});
    const f = { team: null, video: "tous" as const, query: "" };
    expect(matchesFilter(m, { ...f, team: "2015av" }, "22 novembre")).toBe(true);
    expect(matchesFilter(m, { ...f, team: "2015int" }, "22 novembre")).toBe(false);
    expect(matchesFilter(m, { ...f, query: "jf prepa 2015" }, "22 novembre")).toBe(true);
    expect(matchesFilter(m, { ...f, query: "prépa" }, "22 novembre")).toBe(true);
    expect(matchesFilter(m, { ...f, video: "avec" }, "")).toBe(false);
    expect(matchesFilter(m, { ...f, video: "sans" }, "")).toBe(true);
  });
});

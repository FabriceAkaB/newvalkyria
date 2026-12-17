import { describe, expect, it } from "vitest";

import { cleanUrl, ideaProblems, keepVeilleReports, normalizeVeilleReport, timesOf, veilleBrief, veilleFor, veilleSeen, veilleWatchRows, type VeilleReport } from "@/lib/content-agents-core";

const idea = (n: number, extra: Record<string, unknown> = {}) => ({ title: `Idée ${n}`, concept: "Le concept", hook: "Ta fille touche le ballon 20 fois ?", filming: "Pieds et ballon, caméra au sol", format: "pieds-ballon", cta: "essai", inspiredBy: ["https://www.tiktok.com/@x/video/1"], whyHere: "Parle aux parents", ...extra });
const meta = { day: "2026-12-17", by: "test", at: "2026-12-17T11:00:00Z" };
const raw = {
  summary: "Résumé",
  trends: [{ title: "Défi en 3 cônes", scope: "autre-sport", sport: "basketball", network: "tiktok", analysis: { hook: "Question", filming: "Plan serré", format: "défi", sound: "son qui monte", cta: "Essaie-le", why: "Simple" }, examples: [{ url: "https://www.tiktok.com/@a/video/2", account: "@a", views: "1 200 000", normal: "100000" }] }],
  breakouts: [
    { title: "Gymnaste", url: "https://www.instagram.com/reel/abc", account: "@g", network: "instagram", scope: "autre-sport", sport: "gymnastique", views: 900000, normal: 60000, analysis: { hook: "h" } },
    { title: "Sans normale", url: "https://youtube.com/shorts/z", network: "youtube", scope: "soccer", views: 500000, times: 40 },
    { title: "Mauvais lien", url: "javascript:alert(1)" }
  ],
  ideas: [idea(1), idea(2, { format: "visage" }), idea(3, { concept: "Avec les garçons du club" }), idea(4)],
  sources: [{ title: "Later", url: "https://later.com/blog/tiktok-trends/" }, { url: "pas un lien" }]
};

describe("veille du matin", () => {
  it("vérifie les liens et ne devine jamais un chiffre", () => {
    expect(cleanUrl("https://a.com/x")).toBe("https://a.com/x");
    expect(cleanUrl("javascript:alert(1)")).toBeNull();
    expect(timesOf(900000, 60000)).toBe(15);
    expect(timesOf(500000, null)).toBeNull();
  });

  it("nettoie le rapport : 3 idées valables, sans garçons, sans visage, sources réunies", () => {
    const { report, errors, warnings } = normalizeVeilleReport(raw, meta);
    expect(errors).toEqual([]);
    expect(report!.ideas.map((i) => i.title)).toEqual(["Idée 1", "Idée 2", "Idée 4"]);
    expect(report!.ideas[1].format).toBe("pieds-ballon");
    expect(warnings.join()).toContain("garçons");
    expect(report!.trends[0].examples[0]).toMatchObject({ views: 1200000, normal: 100000, times: 12 });
    expect(report!.breakouts).toHaveLength(2);
    expect(report!.breakouts[1].times).toBeNull();
    expect(report!.sources.map((s) => s.url)).toContain("https://www.instagram.com/reel/abc");
    expect(report!.sources).toHaveLength(4);
  });

  it("refuse un rapport incomplet", () => {
    expect(normalizeVeilleReport({ ideas: [idea(1)], sources: [] }, meta).errors).toHaveLength(2);
    expect(ideaProblems({ title: "a", concept: "Seulement 99 $", hook: "", filming: "" })).toEqual(["parle de prix"]);
  });

  it("garde 30 jours, donne au Scénariste le rapport frais et envoie les percées mesurées à la vigie", () => {
    const r = normalizeVeilleReport(raw, meta).report!;
    const old: VeilleReport = { ...r, day: "2026-11-01" };
    const prev: VeilleReport = { ...r, day: "2026-12-16" };
    const list = keepVeilleReports([prev, old, { ...r, summary: "ancien" }], r);
    expect(list.map((x) => x.day)).toEqual(["2026-12-17", "2026-12-16"]);
    expect(list[0].summary).toBe("Résumé");
    expect(veilleFor(list, "2026-12-18")!.day).toBe("2026-12-17");
    expect(veilleFor(list, "2026-12-25")).toBeNull();
    expect(veilleBrief(r)!.idees).toHaveLength(3);
    expect(veilleWatchRows(r).map((w) => w.url)).toEqual(["https://www.instagram.com/reel/abc"]);
    expect(veilleSeen(list, "2026-12-17").ideas[0]).toContain("2026-12-16");
  });
});

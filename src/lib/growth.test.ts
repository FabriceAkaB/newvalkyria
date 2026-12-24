import { describe, expect, it } from "vitest";

import { judge, lessons, type Decision, type Reading } from "@/lib/growth";
import { countedPath, isBot, sourceOf, visitStats, type ViewRow } from "@/lib/site-visits";

const d = (over: Partial<Decision> = {}): Decision => ({ id: "a", madeOn: "2027-01-15", title: "Nouvelle page", why: null, metric: "essais", days: 7, final: null, finalNote: null, by: "JP", ...over });
const flow = (metric: string, from: string, values: number[]): Reading[] => values.map((value, i) => ({ metric, value, day: new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10) }));

describe("juger une décision", () => {
  const up = flow("essais", "2027-01-08", [1, 0, 1, 0, 1, 0, 1, 2, 1, 1, 2, 1, 1, 2]);
  it("compare autant de jours avant et après", () => {
    expect(judge(d(), up, [], "2027-01-22")).toMatchObject({ before: 4, after: 10, changePct: 150, verdict: "garder" });
    expect(judge(d(), flow("essais", "2027-01-08", [2, 2, 2, 2, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0]), [], "2027-01-22").verdict).toBe("couper");
    expect(judge(d(), flow("essais", "2027-01-08", Array(14).fill(1)), [], "2027-01-22").verdict).toBe("neutre");
  });
  it("ne conclut ni trop tôt, ni sur trop peu, et le mot de JP passe avant", () => {
    expect(judge(d(), up, [], "2027-01-20").verdict).toBe("trop-tot");
    expect(judge(d(), flow("essais", "2027-01-08", [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]), [], "2027-01-22").verdict).toBe("pas-assez");
    expect(judge(d({ metric: null }), up, [], "2027-01-22").verdict).toBe("pas-assez");
    expect(judge(d({ final: "couper" }), up, [], "2027-01-22").verdict).toBe("couper");
  });
  it("dit quand deux décisions se mélangent", () => {
    const other = d({ id: "b", title: "Pub", madeOn: "2027-01-17" });
    const j = judge(d(), up, [d(), other, d({ id: "c", metric: "visites" })], "2027-01-22");
    expect(j.mixedWith).toEqual(["Pub"]);
    expect(lessons([j]).garder[0]).toContain("+150 %");
  });
});

describe("le compteur de visites", () => {
  it("compte le site public, jamais une page privée ni un lien personnel", () => {
    expect([countedPath("/"), countedPath("/soccer-filles/joliette/"), countedPath("/avec/CDFSOCCER?par=texto"), countedPath("/blogue/soccer-hiver-filles-laurentides")]).toEqual(["/", "/soccer-filles/joliette", "/avec/CDFSOCCER", "/blogue/soccer-hiver-filles-laurentides"]);
    for (const p of ["/admin/visibilite", "/compte/progression", "/partenaire-club/abc", "/entraineur", "/offre/x", "/tache/x"]) expect(countedPath(p), p).toBeNull();
  });
  it("sait d'où la personne arrive", () => {
    const u = "https://www.newvalkyria.com/";
    expect([sourceOf(u, "https://www.google.ca/"), sourceOf(`${u}?source=tiktok`, ""), sourceOf(`${u}?fbclid=1`, ""), sourceOf(`${u}avec/CDF`, "https://l.facebook.com/"), sourceOf(u, "https://chatgpt.com/"), sourceOf(u, "https://csln.ca/x"), sourceOf(u, `${u}methode`), sourceOf(u, "")]).toEqual(["google", "tiktok", "facebook", "partenaire", "ia", "autre", "direct", "direct"]);
    expect([isBot("Googlebot/2.1"), isBot("Mozilla/5.0 (iPhone)")]).toEqual([true, false]);
  });
  it("une visite de trois pages compte une fois, avec tout son temps", () => {
    const r = (visit: string, path: string, seconds: number, source: string, at: string): ViewRow => ({ visit, path, seconds, source, day: "2027-01-01", at });
    const s = visitStats([r("a", "/", 20, "google", "1"), r("a", "/inscription", 100, "google", "2"), r("b", "/", 4, "direct", "3")]);
    expect(s).toMatchObject({ visits: 2, avgSeconds: 62, quickPct: 50 });
    expect(s.sources.map((x) => [x.id, x.visits, x.avgSeconds])).toEqual([["google", 1, 120], ["direct", 1, 4]]);
    expect(s.pages[0]).toEqual({ path: "/", views: 2, avgSeconds: 12 });
  });
});

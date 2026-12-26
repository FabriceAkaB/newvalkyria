import { describe, expect, it } from "vitest";

import { academyLink, bioLink, brandGoals, BRAND_NETWORKS, BRAND_SECTIONS, cleanHandle, DEFAULT_BRAND, linesOf, nextVideos, normalizeBrand, publishedPerDay, rhythm, SECTION_GROUPS } from "./personal-brand";
import { familiesByNetwork, isJpCoachDetail, networkOfFamily } from "./social-publications";
import { networkParam } from "./jp-hub";
import { scopeId } from "./social-scope";
import { parseSourceParam } from "./trial-invite";

const days = (from: string, n: number, each = 1) =>
  new Map(Array.from({ length: n }, (_, i) => [new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10), each] as const));

describe("ma marque", () => {
  it("jamais dans le même tiroir que l'académie", () => {
    expect(scopeId("perso")).not.toBe(scopeId("academie"));
  });
  it("le lien de bio de chaque réseau coche JP Coach, compté dans la marque et jamais inconnu", () => {
    for (const n of BRAND_NETWORKS) {
      const s = parseSourceParam(new URL(academyLink(n), "https://x.ca").searchParams.get("source"));
      expect(s?.source).toBe("reseaux");
      expect(networkParam(new URL(bioLink(n)).searchParams.get("de"))).toBe(n);
      expect(isJpCoachDetail(s?.detail)).toBe(true);
      expect(networkOfFamily("reseaux", s?.detail)).toBe(n);
      expect(familiesByNetwork([{ day: "2027-01-12", source: "reseaux", detail: s!.detail, kind: "essai", family: "a" }], "2027-01-01").rows.find((r) => r.network === n)?.trials).toBe(1);
    }
    expect(isJpCoachDetail("TikTok")).toBe(false);
    expect(isJpCoachDetail(null)).toBe(false);
  });
  it("lit un nom de compte collé de n'importe quelle façon", () => {
    expect(["@jp.coach", "https://www.tiktok.com/@jp.coach?lang=fr", "instagram.com/jp.coach/", " jp.coach "].map(cleanHandle)).toEqual(Array(4).fill("jp.coach"));
    expect(cleanHandle("deux mots")).toBe("");
  });
  it("garde seulement ce qui est valide ; un objectif pas décidé reste vide", () => {
    const b = normalizeBrand({ handles: { tiktok: "@a", autre: "b" }, goals: { tiktok: 20000, youtube: -3, instagram: "x" }, perDay: 9, goalDate: "demain", sections: { phrase: "Oui", inconnu: "non", connu: "  " } });
    expect(b).toEqual({ ...DEFAULT_BRAND, handles: { tiktok: "a" }, goals: { tiktok: 20000 }, sections: { phrase: "Oui" } });
    expect(normalizeBrand(null)).toEqual(DEFAULT_BRAND);
  });
  it("une ligne par idée, sans puces", () => {
    expect(linesOf("- un\n\n• deux\n3. trois\n2027 sera grand")).toEqual(["un", "deux", "trois", "2027 sera grand"]);
  });
  it("chaque section a sa rubrique et un seul identifiant", () => {
    expect(new Set(BRAND_SECTIONS.map((s) => s.id)).size).toBe(BRAND_SECTIONS.length);
    for (const g of SECTION_GROUPS) expect(BRAND_SECTIONS.some((s) => s.group === g.id)).toBe(true);
  });
});

describe("rythme de publication", () => {
  it("la même vidéo sur 3 réseaux compte une fois ; le calendrier complète", () => {
    const m = publishedPerDay(
      ["tiktok", "instagram", "youtube"].map((network) => ({ network, posted_on: "2027-01-11" })).concat([{ network: "tiktok", posted_on: "2027-01-12" }, { network: "tiktok", posted_on: "2027-01-12" }]),
      [{ publishOn: "2027-01-11", status: "publie" }, { publishOn: "2027-01-13", status: "publie" }, { publishOn: "2027-01-14", status: "monte" }]
    );
    expect([...m.entries()].sort()).toEqual([["2027-01-11", 1], ["2027-01-12", 2], ["2027-01-13", 1]]);
  });
  const b = { perDay: 1, startOn: "2027-01-11" };
  it("rien d'exigé avant la première publication", () => {
    expect(rhythm(new Map(), b, "2026-12-25")).toEqual({ started: false, week: { done: 0, target: 0, full: 0 }, held: 0, canGoUp: false });
  });
  it("on monte seulement après 4 semaines entières tenues", () => {
    expect(rhythm(days("2027-01-11", 21), b, "2027-02-02").canGoUp).toBe(false);
    const ok = rhythm(days("2027-01-11", 29), b, "2027-02-08");
    expect([ok.held, ok.canGoUp, ok.week]).toEqual([4, true, { done: 1, target: 1, full: 7 }]);
    expect(rhythm(days("2027-01-11", 29), { ...b, perDay: 2 }, "2027-02-08").held).toBe(0);
  });
  it("une semaine ratée remet le compte à zéro ; départ en milieu de semaine", () => {
    const m = days("2027-01-11", 28);
    m.delete("2027-02-05");
    expect(rhythm(m, b, "2027-02-08").held).toBe(0);
    expect(rhythm(days("2027-01-14", 2), { ...b, startOn: "2027-01-14" }, "2027-01-15").week).toEqual({ done: 2, target: 2, full: 4 });
  });
});

describe("objectifs et prochaines vidéos", () => {
  it("sans relevé, sans objectif ou sans date, aucun rythme inventé", () => {
    const f = [{ network: "tiktok" as const, followers: 16000 }];
    const get = (g: object) => brandGoals({ goals: {}, goalDate: null, ...g }, f, "2027-01-01").find((r) => r.network === "tiktok")!;
    expect(get({})).toMatchObject({ followers: 16000, goal: null, pct: null, perWeek: null });
    expect(get({ goals: { tiktok: 20000 } }).perWeek).toBeNull();
    expect(get({ goals: { tiktok: 20000 }, goalDate: "2027-01-29" })).toMatchObject({ pct: 80, perWeek: 1000 });
    expect(brandGoals({ goals: { youtube: 500 }, goalDate: "2027-06-01" }, f, "2027-01-01").find((r) => r.network === "youtube")).toMatchObject({ followers: null, pct: null, perWeek: null });
  });
  it("en retard, à venir, idées, publiées", () => {
    const v = nextVideos([{ publish_on: "2027-01-12", status: "idee" }, { publish_on: "2027-01-11", status: "planifie" }, { publish_on: null, status: "idee" }, { publish_on: "2027-01-10", status: "publie" }], "2027-01-12");
    expect([v.late.length, v.dated.length, v.ideas.length, v.done.length]).toEqual([1, 1, 1, 1]);
  });
});

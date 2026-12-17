import { describe, expect, it } from "vitest";

import { WINNER_HOOK } from "@/lib/content-plan-90";
import type { ChannelStatRow } from "@/lib/marketing-posts-core";
import {
  bestReels,
  CONNECTIONS,
  connectionTask,
  followersPerDay,
  followerSummary,
  headline,
  hookIdOf,
  linkCandidates,
  mondayOf,
  nextTests,
  parseUsernames,
  planResults,
  referenceHits,
  retentionOf,
  reusesToFill,
  weekRanking,
  winnersHistory,
  type BoardPost,
  type PlanRow,
  type ReferencePost
} from "@/lib/social-board-core";

let seq = 0;
const post = (o: Partial<BoardPost>): BoardPost => ({
  id: ++seq,
  group_id: `g${seq}`,
  network: "instagram",
  format: "reel",
  paid: false,
  posted_on: "2026-12-15",
  url: null,
  title: null,
  theme: null,
  views: null,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  followers_gained: null,
  spend_cents: null,
  leads: null,
  registrations: null,
  note: null,
  stats_updated_at: null,
  created_at: "2026-12-15T12:00:00Z",
  source: "api",
  ...o
});
const row = (o: Partial<PlanRow>): PlanRow => ({ id: `r${++seq}`, title: "Sujet (version A)", hook: "Un crochet", publishOn: "2026-12-15", status: "idee", funnel: "haut", family: "educatif", networks: ["instagram"], postGroupId: null, ...o });
const stat = (channel: string, measured_at: string, followers: number): ChannelStatRow => ({ id: ++seq, channel, measured_at, followers });

describe("tableau de bord du contenu", () => {
  it("chaque réseau pas branché donne une tâche claire, sans mot de passe", () => {
    expect(CONNECTIONS.map((c) => c.id)).toEqual(["meta", "youtube", "tiktok"]);
    const t = connectionTask(CONNECTIONS[0]);
    expect(t.title).toMatch(/Instagram et Facebook/);
    expect(t.details).toMatch(/api\/admin\/reseaux\/connexion\/meta/);
    expect(t.details).toMatch(/Aucun mot de passe/);
  });

  it("rétention : donnée par le réseau, sinon temps moyen ÷ durée, sinon inconnue", () => {
    expect(retentionOf({ retention_pct: 62 })).toBe(62);
    expect(retentionOf({ avg_watch_seconds: 9, duration_seconds: 18 })).toBe(50);
    expect(retentionOf({ avg_watch_seconds: 9 })).toBeNull();
  });

  it("abonnés : total, gagnés depuis une date et par jour (jour sans relevé = vide)", () => {
    const stats = [stat("instagram", "2026-12-10", 100), stat("instagram", "2026-12-11", 104), stat("instagram", "2026-12-13", 110), stat("tiktok", "2026-12-11", 50), stat("tiktok", "2026-12-13", 49)];
    const s = followerSummary(stats, "2026-12-11");
    expect(s.total).toBe(159);
    expect(s.gained).toBe(6 + -1);
    const days = followersPerDay(stats, "2026-12-13", 4);
    expect(days).toEqual([
      { day: "2026-12-10", gained: null },
      { day: "2026-12-11", gained: 4 },
      { day: "2026-12-12", gained: null },
      { day: "2026-12-13", gained: 6 - 1 }
    ]);
    expect(followerSummary([], "2026-12-01")).toMatchObject({ total: null, gained: null });
  });

  it("grands chiffres et meilleurs reels : jamais de chiffre inventé", () => {
    expect(headline([], "2026-11-30")).toEqual({ videos: 0, views: null, saves: null, shares: null, record: null });
    const ps = [post({ views: 100, saves: 3 }), post({ views: 1000 }), post({ views: 200, network: "tiktok" }), post({ views: 50, format: "photo" })];
    const h = headline(ps, "2026-11-30");
    expect(h.views).toBe(1300);
    expect(h.saves).toBe(3);
    expect(h.record?.views).toBe(1000);
    const best = bestReels(ps);
    expect(best[0].post.views).toBe(1000);
    expect(best.every((b) => b.post.format !== "photo")).toBe(true);
  });

  it("gagnant de la semaine : la rétention si 2 tests l'ont, sinon les vues ; reprises à remplir", () => {
    expect(mondayOf("2027-02-14")).toBe("2027-02-08");
    const a = row({ title: "S (version A)", hook: "Crochet A", postGroupId: "ga", publishOn: "2027-02-08" });
    const b = row({ title: "S (version B, crochet C010)", hook: "Crochet B", postGroupId: "gb", publishOn: "2027-02-08" });
    const c = row({ title: "S (version C, crochet C011)", hook: "Crochet C", postGroupId: "gc", publishOn: "2027-02-09" });
    const reuse = row({ title: "Reprise du gagnant : S (version C)", hook: WINNER_HOOK, publishOn: "2027-02-16" });
    const posts = [
      post({ group_id: "ga", views: 900, retention_pct: 30 }),
      post({ group_id: "gb", views: 400, retention_pct: 55 }),
      post({ group_id: "gb", network: "tiktok", views: 100 }),
      post({ group_id: "gc", views: 0 })
    ];
    const res = planResults([a, b, c, reuse], posts);
    expect(res[1].views).toBe(500);
    expect(res[1].retention).toBe(55);
    const w = weekRanking(res, "2027-02-08");
    expect(w.by).toBe("retention");
    expect(w.ranked.map((r) => r.row.hook)).toEqual(["Crochet B", "Crochet A"]);
    expect(winnersHistory(res, "2027-02-16")[0].winner.row.hook).toBe("Crochet B");
    expect(reusesToFill([a, reuse], "2027-02-15").map((r) => r.id)).toEqual([reuse.id]);
    expect(hookIdOf(b.title)).toBe("C010");
    const next = nextTests([a, b, c], res, "2027-02-08");
    expect(next.upcoming.map((r) => hookIdOf(r.title))).toEqual(["C010", "C011"]);
  });

  it("relier au calendrier : même jour, même réseau, crochet retrouvé dans la légende", () => {
    const r1 = row({ hook: "Pourquoi nos coachs prennent des notes sur chaque fille.", publishOn: "2026-12-15" });
    const r2 = row({ hook: "Voici ce qu'une coach dit après une erreur.", publishOn: "2026-12-15" });
    const p = post({ posted_at: "2026-12-16T02:00:00Z", posted_on: "2026-12-16", caption: "POURQUOI nos coachs prennent des notes sur chaque fille ! #soccer" });
    const { candidates, auto } = linkCandidates(p, [r1, r2]);
    expect(candidates).toHaveLength(2);
    expect(auto?.id).toBe(r1.id);
    expect(linkCandidates(post({ caption: "autre chose" }), [r1, r2]).auto).toBeNull();
  });

  it("ce qui cartonne chez les autres : x fois la normale du compte", () => {
    const ref = (likes: number, i: number): ReferencePost => ({ username: "footie.elite", id: String(i), permalink: null, caption: null, mediaType: "Reel", postedAt: null, likes, comments: null, views: null });
    const hits = referenceHits([ref(10, 1), ref(12, 2), ref(11, 3), ref(9, 4), ref(60, 5)]);
    expect(hits).toHaveLength(1);
    expect(hits[0].metric).toBe("likes");
    expect(Math.round(hits[0].times)).toBe(5);
    expect(parseUsernames("@Footie.Elite, https://www.instagram.com/autre_compte/ ; @footie.elite")).toEqual(["footie.elite", "autre_compte"]);
  });
});

describe("objectifs d'un an", () => {
  it("rythme par semaine et jamais de faux chiffre", async () => {
    const { followerGoals } = await import("@/lib/social-board-core");
    const sum = (ig: number | null, gained: number | null) => ({ total: ig, gained, from: null, byNetwork: [{ network: "instagram" as const, followers: ig, gained, lastDay: "2026-12-10" }, { network: "facebook" as const, followers: null, gained: null, lastDay: null }, { network: "youtube" as const, followers: null, gained: null, lastDay: null }, { network: "tiktok" as const, followers: null, gained: null, lastDay: null }] });
    const g = followerGoals(sum(500, null), sum(500, 200), "2027-01-04"); // un an à partir de la 1re publication
    const ig = g.find((x) => x.network === "instagram")!;
    expect(ig.missing).toBe(9500);
    expect(ig.perWeekNeeded).toBe(Math.ceil(9500 / 53)); // 365 jours = 53 semaines entamées
    expect(ig.onTrack).toBe(true);
    expect(g.find((x) => x.network === "facebook")!.perWeekNeeded).toBeNull();
  });
});

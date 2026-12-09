import { describe, expect, it } from "vitest";

import type { BoardPost, PlanRow } from "@/lib/social-board-core";
import { familiesByNetwork, formatWatch, networkOfFamily, networkTotals, publicationRows, totalsOf, watchSecondsOf } from "@/lib/social-publications";

const post = (o: Partial<BoardPost>): BoardPost => ({
  id: 1,
  group_id: "g1",
  network: "instagram",
  format: "reel",
  paid: false,
  posted_on: "2026-12-14",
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
  created_at: "2026-12-14T12:00:00Z",
  ...o
});

describe("toutes nos publications", () => {
  it("temps regardé = vues × temps moyen, inconnu sans temps moyen", () => {
    expect(watchSecondsOf({ views: 1000, avg_watch_seconds: 6 })).toBe(6000);
    expect(watchSecondsOf({ views: 1000, avg_watch_seconds: null })).toBeNull();
    expect(formatWatch(6000)).toBe("1 h 40");
    expect(formatWatch(45)).toBe("45 s");
    expect(formatWatch(600)).toBe("10 min");
    expect(formatWatch(null)).toBe("—");
  });

  it("une publication additionne ses réseaux ; moyennes pondérées par les vues", () => {
    const t = totalsOf([
      post({ views: 1000, avg_watch_seconds: 10, duration_seconds: 20, likes: 50, saves: 10 }),
      post({ id: 2, network: "tiktok", views: 3000, likes: 100 })
    ]);
    expect(t.views).toBe(4000);
    expect(t.watchSeconds).toBe(10000); // TikTok ne donne pas le temps : seulement Instagram
    expect(t.avgWatchSeconds).toBe(10);
    expect(t.retention).toBe(50);
    expect(t.engagementRate).toBeCloseTo((160 / 4000) * 100);
    expect(totalsOf([post({})]).views).toBeNull();
  });

  it("regroupe par publication, relie le calendrier, filtre et trie", () => {
    const plan: PlanRow[] = [{ id: "p1", title: "Ball mastery (version A, crochet C012)", hook: "Elle a 9 ans", publishOn: "2026-12-14", status: "publie", funnel: "haut", family: "Démo", networks: [], postGroupId: "g1" }];
    const posts = [
      post({ id: 1, group_id: "g1", network: "instagram", views: 500, avg_watch_seconds: 8, title: "Ball mastery" }),
      post({ id: 2, group_id: "g1", network: "tiktok", views: 1500 }),
      post({ id: 3, group_id: "g2", network: "instagram", views: 900, avg_watch_seconds: 4, posted_on: "2026-12-15", format: "photo" }),
      post({ id: 4, group_id: "g3", network: "youtube", views: null, posted_on: "2026-12-16" })
    ];
    const all = publicationRows(posts, plan);
    expect(all.map((r) => r.key)).toEqual(["g3", "g2", "g1"]);
    const g1 = all.find((r) => r.key === "g1")!;
    expect(g1.views).toBe(2000);
    expect(g1.posts.map((p) => p.network)).toEqual(["tiktok", "instagram"]);
    expect(g1.plan?.id).toBe("p1");
    expect(publicationRows(posts, plan, { sort: "vues" }).map((r) => r.key)).toEqual(["g1", "g2", "g3"]);
    expect(publicationRows(posts, plan, { sort: "temps" }).map((r) => r.key)).toEqual(["g1", "g2", "g3"]);
    expect(publicationRows(posts, plan, { network: "instagram" }).map((r) => r.views)).toEqual([900, 500]);
    expect(publicationRows(posts, plan, { kind: "video" }).map((r) => r.key)).toEqual(["g3", "g1"]);
    expect(publicationRows(posts, plan, { from: "2026-12-15", to: "2026-12-15" }).map((r) => r.key)).toEqual(["g2"]);
  });

  it("chiffres par réseau sur la période", () => {
    const rows = networkTotals([post({ views: 100 }), post({ id: 2, views: 50, posted_on: "2026-11-01" })], "2026-12-01");
    expect(rows.find((r) => r.network === "instagram")).toMatchObject({ posts: 1, views: 100 });
    expect(rows.find((r) => r.network === "tiktok")).toMatchObject({ posts: 0, views: null });
  });

  it("le réseau d'une famille vient de sa réponse, et chaque famille compte une fois", () => {
    expect(networkOfFamily("reseaux", "Instagram")).toBe("instagram");
    expect(networkOfFamily("reseaux", "vu sur Tik Tok")).toBe("tiktok");
    expect(networkOfFamily("publicite", "pub Facebook")).toBe("facebook");
    expect(networkOfFamily("google", "")).toBeNull();
    expect(networkOfFamily("reseaux", "")).toBeNull();
    const r = familiesByNetwork(
      [
        { day: "2026-12-14", source: "reseaux", detail: "Instagram", kind: "essai", family: "a@x.ca" },
        { day: "2026-12-20", source: "reseaux", detail: "Instagram", kind: "inscription", family: "a@x.ca" },
        { day: "2026-12-15", source: "reseaux", detail: null, kind: "essai", family: "b@x.ca" },
        { day: "2026-11-01", source: "reseaux", detail: "TikTok", kind: "essai", family: "c@x.ca" }
      ],
      "2026-12-01"
    );
    expect(r.rows.find((x) => x.network === "instagram")).toEqual({ network: "instagram", families: 1, trials: 1, inscriptions: 1 });
    expect(r.rows.find((x) => x.network === "tiktok")?.families).toBe(0);
    expect(r.unknown).toBe(1);
  });
});

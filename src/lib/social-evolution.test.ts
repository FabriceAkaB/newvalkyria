import { describe, expect, it } from "vitest";

import type { BoardPost } from "@/lib/social-board-core";
import { byOrigin, clientRows, curves, originOf, periodOf, weeks, type Touch } from "@/lib/social-evolution";

const stat = (channel: string, day: string, followers: number) => ({ id: 1, channel, measured_at: day, followers });
const post = (network: string, day: string, views: number | null, group = day) => ({ network, posted_on: day, views, group_id: group, title: `Vidéo ${day}`, url: null }) as unknown as BoardPost;
const touch = (x: Partial<Touch>): Touch => ({ at: "2027-01-13T15:00:00Z", family: "a@x.ca", name: "Parent A", child: null, source: "reseaux", detail: "Instagram", stage: "essai", ...x });

describe("évolution et clients", () => {
  it("la courbe commence au premier relevé, et un jour sans relevé garde le dernier chiffre", () => {
    const c = curves([stat("tiktok", "2027-01-10", 100), stat("tiktok", "2027-01-13", 130)], [post("tiktok", "2027-01-12", 5)], "2027-01-14", 30);
    const t = c.find((x) => x.network === "tiktok")!;
    expect(t.days).toEqual(["2027-01-10", "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14"]);
    expect(t.followers).toEqual([100, 100, 100, 130, 130]);
    expect(t.posts).toEqual([0, 0, 1, 0, 0]);
    expect([t.now, t.gained]).toEqual([130, 30]);
    expect(c.find((x) => x.network === "facebook")).toMatchObject({ now: null, gained: null, days: [] });
  });
  it("une période plus courte part du dernier chiffre connu", () => {
    const t = curves([stat("tiktok", "2026-01-01", 50), stat("tiktok", "2027-01-14", 60)], [], "2027-01-14", 3).find((x) => x.network === "tiktok")!;
    expect(t.followers).toEqual([50, 50, 60]);
  });
  it("une famille = une ligne, sa première provenance et son étape la plus loin", () => {
    const rows = clientRows([touch({}), touch({ at: "2027-02-01T00:00:00Z", source: "google", detail: null, stage: "inscrite", child: "Léa " }), touch({ child: "léa" }), touch({ family: "b@x.ca", source: "reseaux", detail: "JP Coach · TikTok", stage: "page" })], new Map([["a@x.ca", 50000]]), { academie: [post("instagram", "2027-01-11", 9), post("instagram", "2027-01-05", 9)], perso: [] });
    const a = rows.find((r) => r.family === "a@x.ca")!;
    expect(rows).toHaveLength(2);
    expect([originOf(a), a.stage, a.cents, a.day, a.hint?.day, a.children]).toEqual(["Instagram", "inscrite", 50000, "2027-01-13", "2027-01-11", ["Léa"]]);
    const b = rows.find((r) => r.family === "b@x.ca")!;
    expect([originOf(b), b.scope, b.hint]).toEqual(["JP Coach · TikTok", "perso", null]);
    expect(byOrigin(rows)[0]).toEqual({ origin: "Instagram", clients: 1, trials: 0, registered: 1, cents: 50000 });
  });
  it("la semaine met le contenu en face des clients des réseaux", () => {
    const posts = [post("instagram", "2027-01-12", 100, "g"), post("tiktok", "2027-01-12", 50, "g"), post("instagram", "2027-01-13", null)];
    const cs = curves([stat("tiktok", "2027-01-10", 100), stat("tiktok", "2027-01-13", 130)], posts, "2027-01-14", 30);
    const rows = clientRows([touch({}), touch({ family: "c", source: "google", detail: null })], new Map(), { academie: posts, perso: [] });
    const [w] = weeks(posts, cs, rows, "2027-01-14", 2);
    expect(w).toMatchObject({ monday: "2027-01-11", posts: 2, views: 150, gained: 30, clients: 1, registered: 0 });
    expect(w.best?.views).toBe(100);
    expect(weeks(posts, cs, rows, "2027-01-14", 8)).toHaveLength(1);
    expect(weeks([], [], [], "2027-01-14", 4)).toEqual([]);
  });
  it("période inconnue = 90 jours", () => expect(periodOf("x").days).toBe(90));
});

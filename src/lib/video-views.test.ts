import { describe, expect, it } from "vitest";

import { viewsByVideo, viewTotals } from "@/lib/video-views";

const v = (video: string, user: string, at: string) => ({ video, user, at: `2026-12-${at}:00Z` });
const list = [v("m1", "a", "20T18:00"), v("m1", "a", "20T18:10"), v("m1", "a", "21T09:00"), v("m1", "b", "21T10:00"), v("m2", "a", "20T18:05")];

describe("visionnements des parents", () => {
  it("une page rechargée ne compte pas deux fois, un retour le lendemain oui", () => {
    const m = viewsByVideo(list);
    expect(m.get("m1")).toMatchObject({ count: 3, viewers: [{ user: "a", count: 2 }, { user: "b", count: 1 }] });
    expect(m.get("m2")!.count).toBe(1);
  });
  it("totaux, parents différents et 28 derniers jours", () => {
    expect(viewTotals([...list, { video: "m1", user: "c", at: "2026-11-01T10:00:00Z" }], new Date("2026-12-24T12:00:00Z"))).toMatchObject({ total: 5, parents: 3, videos: 2, last28: 4 });
    expect(viewTotals([], new Date())).toEqual({ total: 0, parents: 0, videos: 0, last28: 0, since: null });
  });
});

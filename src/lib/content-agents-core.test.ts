import { describe, expect, it } from "vitest";

import {
  canPublishWith,
  publishScopesOf,
  adBlockers,
  costPerTrial,
  cueAt,
  cuesFromText,
  defaultPublishAt,
  laboSlotDays,
  median,
  mondayReport,
  NETWORK_SPECS,
  networkBlockers,
  networkCaptions,
  newHookFor,
  recyclePicks,
  shootFirst,
  toSrt,
  torontoOffset,
  trialsToDrop,
  watchHits,
  type NetworkCheckInput
} from "@/lib/content-agents-core";

describe("monteur", () => {
  it("coupe le texte en sous-titres courts qui couvrent la durée", () => {
    const cues = cuesFromText("Elle a travaillé ce geste mardi et elle l'a réussi dimanche devant toute son équipe.", { duration: 10 });
    expect(cues.length).toBeGreaterThan(1);
    expect(cues.every((c) => c.text.length <= 32)).toBe(true);
    expect(cues[0].start).toBe(0);
    expect(cues.at(-1)!.end).toBeLessThanOrEqual(10.01);
    expect(cueAt(cues, 0.1)?.text).toBe(cues[0].text);
  });

  it("écrit un fichier .srt valide", () => {
    const srt = toSrt([{ start: 0, end: 1.5, text: "Bonjour" }]);
    expect(srt).toContain("1\n00:00:00,000 --> 00:00:01,500\nBonjour");
  });

  it("légendes dans les limites de chaque réseau, lien seulement là où il est cliquable", () => {
    const caps = networkCaptions({ hook: "Regarde ses pieds après 10 semaines", body: "x".repeat(5000), cta: "Réserve l'essai gratuit" });
    for (const n of ["instagram", "facebook", "youtube", "tiktok"] as const) expect(caps[n].caption.length).toBeLessThanOrEqual(NETWORK_SPECS[n].captionMax);
    expect(caps.instagram.caption).not.toContain("https://");
    expect(caps.facebook.caption).toContain("source=facebook");
    expect(caps.youtube.title!.length).toBeLessThanOrEqual(100);
    expect(caps.youtube.title).toContain("#Shorts");
  });

  it("heure proposée selon la version et l'heure avancée", () => {
    expect(defaultPublishAt("2026-12-15", "A")).toBe("2026-12-15T12:00:00-05:00");
    expect(defaultPublishAt("2027-06-01", "C")).toBe("2027-06-01T20:30:00-04:00");
    expect(torontoOffset("2027-03-13")).toBe("-05:00");
    expect(torontoOffset("2027-03-14")).toBe("-04:00");
    expect(torontoOffset("2027-11-07")).toBe("-05:00");
  });
});

describe("publicateur multi-réseaux", () => {
  const base: NetworkCheckInput = {
    network: "facebook",
    now: new Date("2026-12-20T20:00:00Z"),
    enabled: true,
    connected: true,
    scopes: ["pages_manage_posts"],
    planned: true,
    videoPath: "a/b.mp4",
    caption: "Légende",
    publishAt: "2026-12-20T18:00:00Z",
    approvedAt: "2026-12-19T12:00:00Z",
    consentCheckedAt: "2026-12-19T12:00:00Z",
    done: false
  };
  it("publie seulement avec le clic de JP, la case, l'interrupteur et la permission", () => {
    expect(networkBlockers(base)).toEqual([]);
    expect(networkBlockers({ ...base, approvedAt: null }).join()).toContain("approuvé");
    expect(networkBlockers({ ...base, consentCheckedAt: null }).join()).toContain("autorisation");
    expect(networkBlockers({ ...base, enabled: false }).join()).toContain("pas activé");
    expect(networkBlockers({ ...base, scopes: [] }).join()).toContain("Rebrancher");
    expect(networkBlockers({ ...base, now: new Date("2026-12-12T20:00:00Z"), publishAt: "2026-12-12T18:00:00Z" }).join()).toContain("14 décembre");
    expect(networkBlockers({ ...base, publishAt: "2026-12-21T18:00:00Z" }).join()).toContain("heure");
    expect(networkBlockers({ ...base, network: "tiktok", scopes: ["video.upload"] })).toEqual([]);
  });
});

describe("vigie internationale", () => {
  it("garde les vidéos à 5 fois la normale", () => {
    const c = (views: number, normal: number | null) => ({ network: "youtube" as const, country: "us", account: "x", externalId: String(views), url: null, title: null, views, normal, postedAt: null });
    const hits = watchHits([c(1000, 300), c(5000, 1000), c(20000, 1000), c(9000, null)]);
    expect(hits.map((h) => h.times)).toEqual([20, 5]);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([])).toBeNull();
  });

  it("place 3 essais sur des jours sans labo, 2 jours d'écart", () => {
    const labo = new Map([["2026-12-20", 1]]);
    expect(laboSlotDays(labo, "2026-12-19")).toEqual(["2026-12-19", "2026-12-21", "2026-12-23"]);
  });

  it("reste à 2 reels d'essai par jour, version B gardée d'abord", () => {
    const rows = [
      { id: "a", version: "A", trialReel: true },
      { id: "b", version: "B", trialReel: true },
      { id: "c", version: "C", trialReel: false }
    ];
    expect(trialsToDrop(rows, 1)).toEqual(["a"]);
    expect(trialsToDrop(rows, 0)).toEqual([]);
    expect(trialsToDrop(rows, 2).sort()).toEqual(["a", "b"]);
  });
});

describe("gardien, rapport, recycleur, pubs", () => {
  it("ce que Will filme d'abord : le plus proche pas prêt", () => {
    const rows = [
      { date: "2026-12-18", status: "idee" },
      { date: "2026-12-16", status: "monte" },
      { date: "2026-12-15", status: "planifie" },
      { date: "2027-01-10", status: "idee" }
    ];
    expect(shootFirst(rows, "2026-12-14").map((r) => r.date)).toEqual(["2026-12-15", "2026-12-18"]);
  });

  it("une seule décision, la réserve d'abord, aucun chiffre inventé", () => {
    const r = mondayReport({ monday: "2026-12-21", goals: [{ network: "instagram", label: "Instagram", followers: null, perWeekNeeded: null, lastWeek: null, onTrack: null }], winner: null, tests: 0, hundred: { total: 0, days: 0 }, reserveDays: 5, laboWinners: [] });
    expect(r.lines[0]).toContain("pas encore lu");
    expect(r.decision).toContain("réserve");
    const ok = mondayReport({ monday: "2026-12-21", goals: [], winner: null, tests: 0, hundred: { total: 280, days: 7 }, reserveDays: 14, laboWinners: [] });
    expect(ok.decision).toContain("Règle des 100");
  });

  it("recycle les 10 % meilleures après 60 jours, jamais deux fois", () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ id: String(i), title: "", hook: null, family: null, publishOn: "2026-12-20", views: i * 100, recycled: i === 19 }));
    expect(recyclePicks(items, "2027-01-30")).toEqual([]);
    expect(recyclePicks(items, "2027-02-25").map((p) => p.id)).toEqual(["18"]);
    const bank = [
      { id: "C001", text: "Un", family: "avant-apres" },
      { id: "C002", text: "Deux", family: "educatif" }
    ] as any;
    expect(newHookFor("educatif" as any, new Set(), bank)?.id).toBe("C002");
    expect(newHookFor("educatif" as any, new Set(["Deux"]), bank)?.id).toBe("C001");
  });

  it("JP approuve chaque dollar ; plus de 20 $ par jour seulement sous 30 $ l'essai", () => {
    expect(adBlockers({ today: "2027-01-15", dailyCents: 2000, approvedCents: 10000, spentCents: 0, trials: 0 }).join()).toContain("1er février");
    expect(adBlockers({ today: "2027-02-02", dailyCents: 2000, approvedCents: 0, spentCents: 0, trials: 0 }).join()).toContain("aucun montant");
    expect(adBlockers({ today: "2027-02-02", dailyCents: 5000, approvedCents: 50000, spentCents: 10000, trials: 2 }).join()).toContain("moins de 30");
    expect(adBlockers({ today: "2027-02-02", dailyCents: 5000, approvedCents: 50000, spentCents: 10000, trials: 5 })).toEqual([]);
    expect(adBlockers({ today: "2027-02-02", dailyCents: 2000, approvedCents: 10000, spentCents: 10000, trials: 5 }).join()).toContain("dépensé");
    expect(costPerTrial(9000, 0)).toBeNull();
  });
});

describe("permission de publier demandée au branchement", () => {
  it("chaque branchement demande de quoi publier ; sans elle, on dit de rebrancher", () => {
    for (const id of ["meta", "youtube", "tiktok"] as const) {
      expect(publishScopesOf(id).length).toBeGreaterThan(0);
      expect(canPublishWith(id, publishScopesOf(id))).toBe(true);
      expect(canPublishWith(id, ["https://www.googleapis.com/auth/youtube.readonly", "video.list", "instagram_basic"])).toBe(false);
    }
    expect(canPublishWith("tiktok", ["video.upload"])).toBe(true);
  });
  it("la permission seule ne publie rien : interrupteur et clic de JP restent exigés", () => {
    const b = networkBlockers({ network: "youtube", now: new Date("2027-01-12T15:00:00Z"), enabled: false, connected: true, scopes: publishScopesOf("youtube"), planned: true, videoPath: "v.mp4", caption: "x", publishAt: "2027-01-12T14:00:00Z", approvedAt: null, consentCheckedAt: null, done: false });
    expect(b.join(" ")).toMatch(/activé.*approuvé.*autorisation/);
  });
});

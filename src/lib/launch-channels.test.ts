import { describe, expect, it } from "vitest";

import { ACQUISITION_SOURCE_IDS } from "@/lib/acquisition-core";
import { attentionMoney, attentionStatusFor, canSpend, readAttentionBudget, withAttentions } from "@/lib/attentions";
import { channelOf, channelRows, CHANNELS, commissionCents, DEFAULT_CHANNELS, normalizeChannels, programMargin } from "@/lib/launch-channels";

describe("canaux d'acquisition de la saison", () => {
  const plan = normalizeChannels({ goals: { academies: 10, employes: 4, pubs: 10, x: 5 }, referrals: [{ coach: "A", girl: "B", invoiceCents: 60_000 }] });
  it("chaque réponse du formulaire tombe dans un seul canal", () => {
    expect([...new Set(CHANNELS.flatMap((c) => c.sources))].sort()).toEqual([...ACQUISITION_SOURCE_IDS].sort());
    expect(ACQUISITION_SOURCE_IDS.every((id) => channelOf(id, null))).toBe(true);
    expect([channelOf("reseaux", "Instagram"), channelOf("reseaux", "Facebook"), channelOf("reseaux", "YouTube"), channelOf(null, null)]).toEqual(["instagram", "facebook", "tiktok", null]);
    expect(normalizeChannels({ goals: { contenu: 12 } }).goals.instagram).toBe(12);
  });
  it("commissions : 50 % aux académies (plafonné), 30 % aux employés, jamais moins que les vraies références", () => {
    expect(commissionCents(plan, 60_000)).toEqual({ academies: 300_000, employes: 72_000, total: 372_000 });
    expect(commissionCents(normalizeChannels({ referrals: plan.referrals }), 60_000).employes).toBe(18_000);
    expect(commissionCents(DEFAULT_CHANNELS, 60_000).total).toBe(0);
  });
  it("compte les vraies inscriptions, garde les réponses inconnues à part, et ne juge qu'à la fin", () => {
    const facts = [{ source: "publicite", detail: null, returning: false }, { source: null, detail: null, returning: false }, { source: "reseaux", detail: "Instagram", returning: true }];
    const i = { priceCents: 60_000, perSignupCents: 30_000, adsCents: 40_000, contentCents: 0, referralCents: 0, facts, ended: false };
    const r = channelRows(plan, i);
    const row = (id: string) => r.rows.find((x) => x.id === id)!;
    expect([r.actual, r.unknown, row("membres").actual, row("employes").actual, row("instagram").actual]).toEqual([3, 1, 1, 1, 0]);
    expect(row("pubs")).toMatchObject({ actual: 1, eachCents: 40_000, leavesCents: -10_000, verdict: "tot" });
    expect(channelRows(plan, { ...i, ended: true }).rows.find((x) => x.id === "pubs")!.verdict).toBe("non");
    expect(row("google").verdict).toBe("tot");
    expect(channelRows(DEFAULT_CHANNELS, { ...i, facts: [] }).rows.find((x) => x.id === "academies")).toMatchObject({ eachCents: 30_000, leavesCents: 0 });
    expect(programMargin(60_000, 10_000, 0.03)).toBe(48_200);
  });
});

describe("petites attentions", () => {
  const b = readAttentionBudget(JSON.stringify({ season: "Été 2027", totalCents: 10_000, maxCents: 2_000, coachIds: ["c1"], open: true }));
  it("sans budget choisi par JP, rien n'est ouvert aux coachs", () => {
    expect(readAttentionBudget({ open: true, coachIds: ["c1"] }).open).toBe(false);
    expect([canSpend(b, "c1"), canSpend(b, "c2")]).toEqual([true, false]);
  });
  it("sous le maximum : acceptée ; au-dessus ou sans argent : JP décide ; une demande ne prend rien", () => {
    const m = attentionMoney(b, [{ cents: 8_500, status: "remboursee" }, { cents: 500, status: "acceptee" }, { cents: 5_000, status: "demandee" }]);
    expect(m).toEqual({ spentCents: 9_000, leftCents: 1_000, toRepayCents: 500 });
    expect([attentionStatusFor(900, b, m.leftCents), attentionStatusFor(1_500, b, m.leftCents), attentionStatusFor(2_500, b, 9_000)]).toEqual(["acceptee", "demandee", "demandee"]);
  });
  it("entre une seule fois dans les dépenses de sa saison", () => {
    const once = withAttentions([], b, "Été 2027");
    expect(withAttentions(once, b, "Été 2027")).toHaveLength(1);
    expect(withAttentions(once, b, "Hiver 2027-2028")).toHaveLength(0);
  });
});

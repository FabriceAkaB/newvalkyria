import { describe, expect, it } from "vitest";

import { ACCOUNT_KITS } from "@/lib/brand-identity";
import { FOLLOWER_NETWORKS } from "@/lib/marketing-posts-core";
import { approvalKey, isApproved, normalizeProposal, profileGaps, stateOf, type ProfileProposal } from "@/lib/social-profiles";

const base = (): ProfileProposal => normalizeProposal({ name: "Coach Test", handle: "@coachtest", bios: { tiktok: "Bonjour" }, photo: "a.jpg", banners: { youtube: "b.png" } })!;
const live = { name: "Coach Test", handle: "coachtest", bio: "Bonjour", link: null, photo: null, banner: null };
const planned = { name: "Coach Test", handle: "coachtest", bio: "Bonjour", link: null, photo: null, banner: null };

describe("social-profiles", () => {
  it("une proposition sans nom n'existe pas", () => {
    expect(normalizeProposal({})).toBeNull();
    expect(base().handle).toBe("coachtest");
  });
  it("rien n'est approuvé d'avance, et un changement redemande l'accord", () => {
    const p = base();
    expect(isApproved(p, "tiktok")).toBe(false);
    p.approved.tiktok = { at: "2026-12-25", key: approvalKey(p, "tiktok") };
    expect(isApproved(p, "tiktok")).toBe(true);
    expect(isApproved(p, "youtube")).toBe(false);
    p.photo = "autre.jpg";
    expect(isApproved(p, "tiktok")).toBe(false);
  });
  it("les écarts ne portent que sur ce que le réseau dit", () => {
    expect(profileGaps({ live, planned })).toEqual([]);
    expect(profileGaps({ live: { ...live, bio: null }, planned: { ...planned, bio: "Autre" } })).toEqual([]);
    expect(profileGaps({ live: { ...live, handle: "ancien", bio: "" }, planned })).toHaveLength(2);
    expect(profileGaps({ live: null, planned })).toEqual([]);
  });
  it("en place seulement quand c'est approuvé et vérifié chez le réseau", () => {
    expect(stateOf("perso", false, { live, planned })).toBe("a-approuver");
    expect(stateOf("perso", true, { live, planned })).toBe("en-place");
    expect(stateOf("perso", true, { live: null, planned })).toBe("approuve");
    expect(stateOf("perso", true, { live: { ...live, bio: null }, planned })).toBe("approuve");
    expect(stateOf("academie", false, { live, planned })).toBe("charte");
  });
  it("la charte de l'académie couvre les 4 réseaux", () => {
    for (const n of FOLLOWER_NETWORKS) expect(ACCOUNT_KITS.some((k) => k.id === n)).toBe(true);
  });
});

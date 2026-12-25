import { describe, expect, it } from "vitest";

import { EMPTY_PROFILE, isTalent, normalizeLog, normalizeProfile, profileGaps, sortTalents, talentMessage, talentReasons, type TalentCard } from "@/lib/talents-core";

const p = (over: Partial<typeof EMPTY_PROFILE>) => ({ ...EMPTY_PROFILE, ...over });
const card = (over: Partial<TalentCard>): TalentCard => ({ kind: "talent", key: "k", id: "k", coachId: null, name: "Zoé Test", role: "", email: null, phone: null, notes: null, profile: EMPTY_PROFILE, photo: null, formToken: null, filledOn: null, stage: "potentiel", since: null, nextOn: null, nextStep: null, log: [], ...over });

describe("talents", () => {
  it("licence C et plus, pro avant ou maintenant, ou grande expérience : la règle de JP", () => {
    expect(talentReasons(p({ licence: "C" }))).toEqual(["Licence C"]);
    expect(isTalent(p({ licence: "enfant" }))).toBe(false);
    expect(isTalent(p({ played: "universite" }))).toBe(false);
    expect(talentReasons(p({ played: "pro-avant", expertise: "Timbits" }))).toEqual(["Ancienne professionnelle", "Grande expérience"]);
    expect(isTalent(p({ chosen: true }))).toBe(true);
    // Le mot de JP passe avant la règle.
    expect(isTalent(p({ licence: "C", chosen: false }))).toBe(false);
    // Potentiel étoile : jamais en même temps qu'un talent.
    expect([normalizeProfile({ chosen: false, rising: true }).rising, normalizeProfile({ chosen: true, rising: true }).rising]).toEqual([true, false]);
    expect(normalizeProfile({ corps: ["marketing", "pirate", "educateur", "marketing"] }).corps).toEqual(["marketing", "educateur"]);
  });
  it("nettoie ce qui vient d'un formulaire : liens sûrs, pseudo seul, choix connus", () => {
    const n = normalizeProfile({ licence: "Z", instagram: "https://www.instagram.com/zoe.t/?x=1", link: "javascript:alert(1)", photoUrl: "https://a.ca/x.png", roles: ["Assistante", "Pirate"], years: 900 });
    expect([n.licence, n.instagram, n.link, n.photoUrl, n.roles, n.years]).toEqual([null, "zoe.t", "", "https://a.ca/x.png", ["Assistante"], null]);
    expect(normalizeProfile(null)).toEqual(EMPTY_PROFILE);
    expect(normalizeLog([{ text: " " }, { text: "Appelée", on: "2026-12-23" }])).toHaveLength(1);
  });
  it("les relances en retard passent devant, puis les plus avancées", () => {
    const list = sortTalents([card({ key: "a" }), card({ key: "b", stage: "candidat" }), card({ key: "c", nextOn: "2026-12-20" }), card({ key: "d", stage: "refuse", nextOn: "2026-12-01" })], "2026-12-23");
    expect(list.map((c) => c.key)).toEqual(["c", "b", "a", "d"]);
    expect(sortTalents([card({ key: "a", name: "A" }), card({ key: "z", name: "Z", profile: p({ top: true }) })], "2026-12-23")[0].key).toBe("z");
    // On ne demande pas une licence à la gérante.
    expect(profileGaps(p({ corps: ["dirigeant", "administratif"] }))).toEqual(["études", "points forts"]);
  });
  it("le message porte le lien, jamais un montant", () => {
    for (const c of [card({}), card({ kind: "membre" }), card({ profile: p({ played: "pro" }) })]) {
      const m = talentMessage(c, "https://x.ca/talent/1");
      expect(m).toContain("https://x.ca/talent/1");
      expect(m).not.toMatch(/\$|salaire/i);
    }
    expect(profileGaps(EMPTY_PROFILE)).toHaveLength(4);
  });
});

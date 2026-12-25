import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { needsContact, personalize, proposedSendAt, thanksEmail, thanksState, uniqueRecipients, wishCampaign, wishDate, wishEmail, WISH_CARDS, WISH_GROUPS, WISH_KINDS, wishText, type VenueContract } from "@/lib/courtesy";

const v = (p: Partial<VenueContract>): VenueContract => ({ id: "1", venue: "Gymnase X", space: null, endsOn: "2027-01-01", contactName: "Marc Roy", contactEmail: "m@x.ca", thanksSentAt: null, ...p });

describe("courtoisie", () => {
  it("le merci part une seule fois, après la fin, seulement avec un courriel", () => {
    expect(thanksState(v({}), "2027-01-01")).toBe("a-venir");
    expect(thanksState(v({}), "2027-01-02")).toBe("a-envoyer");
    expect(thanksState(v({ contactEmail: null }), "2027-01-02")).toBe("sans-contact");
    expect(thanksState(v({ thanksSentAt: "2027-01-02T15:00:00Z" }), "2027-01-05")).toBe("envoye");
    expect(thanksState(v({ endsOn: null }), "2027-01-05")).toBe("sans-date");
  });
  it("un contrat fini avant la mise en place n'envoie rien", () => {
    expect(thanksState(v({ endsOn: "2026-09-18" }), "2026-12-22")).toBe("ancien");
    expect(needsContact(v({ endsOn: "2026-09-18", contactEmail: null }), "2026-12-22")).toBe(false);
  });
  it("demande le contact 14 jours avant la fin", () => {
    expect(needsContact(v({ contactEmail: null }), "2026-12-21")).toBe(true);
    expect(needsContact(v({ contactEmail: null }), "2026-12-10")).toBe(false);
  });
  it("ne parle de la photo que s'il y en a une", () => {
    expect(thanksEmail(v({}), false).text).not.toMatch(/photo/);
    expect(thanksEmail(v({}), true).text).toMatch(/Bonjour Marc,[\s\S]*photo du groupe/);
  });
  it("vœux : prochaine date, prénom, jamais d'offre ni de prix", () => {
    expect(wishDate("fetes", "2026-12-21")).toEqual({ date: "2026-12-24", year: 2026 });
    expect(wishDate("annee", "2026-12-21")).toEqual({ date: "2027-01-01", year: 2027 });
    expect(personalize("Bonjour {prénom},", "Marie Roy")).toBe("Bonjour Marie,");
    expect(personalize("Bonjour {prénom},", null)).toBe("Bonjour,");
    for (const k of WISH_KINDS) for (const g of WISH_GROUPS) expect(wishText(k.id, g.id, 2027).body).not.toMatch(/\$|inscri|offre|rabais/i);
    expect(wishCampaign("annee", "coachs", 2027)).toBe("Bonne année 2027 : coachs");
  });
  it("chaque vœu a sa carte, l'image existe, et une carte d'une autre année ne part pas", () => {
    const site = "https://www.newvalkyria.com/";
    expect(wishEmail("fetes", "Bonjour", site, 2026).html).toContain('src="https://www.newvalkyria.com/brand/reseaux/temps-des-fetes-2026.jpg"');
    expect(wishEmail("annee", "Bonjour", site, 2027).html).toContain("bonne-annee-2027.jpg");
    expect(wishEmail("annee", "Bonjour", site, 2028).html).not.toContain("<img");
    for (const k of WISH_KINDS) expect(existsSync(`public${WISH_CARDS[k.id].src}`)).toBe(true);
  });
  it("chaque groupe a sa variante, qui souhaite aussi la bonne année ; heure proposée jamais passée", () => {
    expect(new Set(WISH_GROUPS.map((g) => wishText("fetes", g.id, 2026).body)).size).toBe(WISH_GROUPS.length);
    for (const g of WISH_GROUPS) expect(wishText("fetes", g.id, 2026).body).toContain("bonne année 2027");
    expect(wishText("annee", "coachs", 2027).subject).toContain("2027");
    expect(proposedSendAt("2026-12-24", "2026-12-23T18:00")).toBe("2026-12-24T10:00");
    expect(proposedSendAt("2026-12-24", "2026-12-24T15:50")).toBe("2026-12-24T16:00");
    expect(proposedSendAt("2026-12-24", "2026-12-24T23:55")).toBe("2026-12-24T23:59");
  });
  it("une personne, un seul courriel", () => {
    expect(uniqueRecipients([{ email: "A@x.ca", name: "A", why: "" }, { email: "a@x.ca ", name: "B", why: "" }, { email: "pas-un-courriel", name: null, why: "" }])).toHaveLength(1);
  });
});

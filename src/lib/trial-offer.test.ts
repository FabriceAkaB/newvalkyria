import { describe, expect, it } from "vitest";

import { PROGRAMS } from "@/lib/season-2027";
import { offerablePrograms, offerPrice, practicesPassed, programPractices, trialOfferMessages } from "@/lib/trial-offer";

describe("offre d'après l'essai", () => {
  it("compte les pratiques du programme (technique + équipe)", () => {
    expect(programPractices(PROGRAMS.TV)).toBe(30);
    expect(programPractices(PROGRAMS.NV)).toBe(20);
  });

  it("estime les pratiques passées par la part de saison écoulée", () => {
    expect(practicesPassed(30, "2026-09-01", "2027-04-18", "2026-09-01")).toBe(0);
    expect(practicesPassed(30, "2026-09-01", "2027-04-18", "2027-05-01")).toBe(30);
    const mid = practicesPassed(30, "2026-09-01", "2027-04-18", "2026-12-10");
    expect(mid).toBeGreaterThan(10);
    expect(mid).toBeLessThan(16);
    expect(practicesPassed(30, null, "2027-04-18", "2026-12-10")).toBe(0);
  });

  it("déduit les pratiques passées, arrondi au dollar", () => {
    expect(offerPrice(87595, 30, 0)).toBe(87595);
    expect(offerPrice(87595, 30, 15)).toBe(43800);
    expect(offerPrice(87595, 30, 40)).toBe(0);
    expect(offerPrice(87595, 30, -3)).toBe(87595);
  });

  it("n'offre jamais un programme sur invitation", () => {
    expect(offerablePrograms("2016").some((p) => p.invitation)).toBe(false);
    expect(offerablePrograms("2014-2013").map((p) => p.code)).not.toContain("TV");
  });

  it("écrit le courriel et le texto avec le lien, la déduction et la date limite", () => {
    const m = trialOfferMessages({
      parentFirstName: "Marc",
      girlFirstName: "Léa",
      programName: "Team Valkyria",
      groupLabel: "groupe 2017, mercredi 18 h 00",
      regularCents: 87595,
      offerCents: 48200,
      passed: 13,
      total: 30,
      url: "https://www.newvalkyria.com/offre/abc",
      deadline: "2026-12-13",
      videos: ["https://exemple/v1"],
      coachNote: "Très bon premier contact avec le ballon."
    });
    expect(m.email).toContain("https://www.newvalkyria.com/offre/abc");
    expect(m.email).toContain("13 pratiques déjà passées sur 30");
    expect(m.email).toContain("dimanche 13 décembre");
    expect(m.email).toContain("https://exemple/v1");
    expect(m.email).toContain("pas cette fois");
    expect(m.sms).toContain("https://www.newvalkyria.com/offre/abc");
    expect(m.sms.length).toBeLessThan(400);
  });
});

describe("relances après l'offre", async () => {
  const { trialFollowUpMessages } = await import("@/lib/trial-offer");
  it("garde le lien et ferme la boucle au jour 14", () => {
    expect(trialFollowUpMessages({ parentFirstName: "Marc", girlFirstName: "Léa", url: "U", day: 3, expired: false }).sms).toContain("U");
    expect(trialFollowUpMessages({ parentFirstName: "Marc", girlFirstName: "Léa", url: "U", day: 14, expired: true }).email).not.toContain("U");
  });
});

describe("relance sans offre ouverte", async () => {
  const { trialFollowUpMessages } = await import("@/lib/trial-offer");
  it("n'écrit jamais un lien vide ni une note interne", () => {
    const m = trialFollowUpMessages({ parentFirstName: "Marc", girlFirstName: "Léa", url: "", day: 3, expired: true });
    expect(m.email).not.toContain("ici :");
    expect(m.sms).not.toContain("préparez");
  });
});

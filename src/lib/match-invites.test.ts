import { describe, expect, it } from "vitest";

import { expiryFor, inviteMessage, isDaytime, nextInQueue, nextRound, nextStep, type InviteContext } from "@/lib/match-invites";

const H = 3600 * 1000;
const sent = new Date("2026-12-09T14:00:00Z"); // mercredi 9 h, Montréal
const at = (h: number) => new Date(sent.getTime() + h * H);
const inv = (o: Partial<{ reminders_sent: number; expires_at: string | null }> = {}) => ({ status: "envoyee" as const, sent_at: sent.toISOString(), expires_at: expiryFor(sent, "2027-01-03").toISOString(), reminders_sent: 0, ...o });

describe("invitation directe d'un club pour une plage (JP, 8 déc. 2026)", () => {
  it("relance à 24 h, 2 jours et 4 jours, puis la plage passe au suivant au 5e jour", () => {
    expect(nextStep(inv(), at(23))).toBeNull();
    expect(nextStep(inv(), at(24))).toBe("relance-1");
    expect(nextStep(inv({ reminders_sent: 1 }), at(30))).toBeNull();
    expect(nextStep(inv({ reminders_sent: 1 }), at(48))).toBe("relance-2");
    expect(nextStep(inv({ reminders_sent: 2 }), at(96))).toBe("relance-3");
    expect(nextStep(inv({ reminders_sent: 3 }), at(119))).toBeNull();
    expect(nextStep(inv({ reminders_sent: 3 }), at(120))).toBe("expire");
  });
  it("match proche : la réservation finit 3 jours avant le match et les relances trop tardives sont sautées", () => {
    const close = expiryFor(sent, "2026-12-14");
    expect(close.toISOString()).toBe("2026-12-11T17:00:00.000Z");
    const i = inv({ expires_at: close.toISOString(), reminders_sent: 2 });
    expect(nextStep(i, at(50))).toBeNull();
    expect(nextStep(i, close)).toBe("expire");
  });
  it("le jour seulement, heure de Montréal", () => {
    expect(isDaytime(new Date("2026-12-09T14:00:00Z"))).toBe(true); // 9 h
    expect(isDaytime(new Date("2026-12-10T03:00:00Z"))).toBe(false); // 22 h
  });
  it("un club à la fois, dans l'ordre ; nouvelle ronde sans ceux qui ont refusé", () => {
    const rows = [
      { org_key: "a", status: "expiree" as const, position: 1, round: 1 },
      { org_key: "b", status: "refusee" as const, position: 2, round: 1 },
      { org_key: "c", status: "expiree" as const, position: 3, round: 1 }
    ];
    expect(nextInQueue(rows)).toBeNull();
    expect(nextRound(rows).map((r) => r.org_key)).toEqual(["a", "c"]);
    expect(nextInQueue([...rows, { org_key: "d", status: "en-attente" as const, position: 5, round: 1 }, { org_key: "e", status: "en-attente" as const, position: 4, round: 1 }])?.org_key).toBe("e");
  });
});

const ctx = (o: Partial<InviteContext> = {}): InviteContext => ({
  contactName: "Mathieu Ambroise",
  orgName: "Studio Soccer",
  teamLabel: "Studio soccer",
  slots: [
    { date: "2027-01-03", start: "16:30", end: "17:30", ourTeam: "New Valkyria — Équipe 2015 avancé (filles)", location: "Complexe sportif Terrebonne", format: "7 vs 7" },
    { date: "2027-01-03", start: "17:30", end: "18:30", ourTeam: "New Valkyria — Garçons 2015", location: "Complexe sportif Terrebonne", format: "7 vs 7" }
  ],
  totalCents: 24000,
  balanceCents: 0,
  payUrl: "https://www.newvalkyria.com/prive/matchs?plage=x",
  expiresAt: "2026-12-14T14:00:00Z",
  round: 1,
  played: 0,
  lastPlayed: null,
  ...o
});

describe("les messages, personnalisés", () => {
  it("invitation : prénom, date, nos équipes, prix, échéance, bouton et un non facile", () => {
    const m = inviteMessage("invitation", ctx());
    expect(m.subject).toBe("Mathieu, un match contre New Valkyria le dimanche 3 janvier ?");
    expect(m.text).toContain("Bonjour Mathieu,");
    expect(m.text).toContain("16 h 30 à 17 h 30 : contre notre Équipe 2015 avancé (filles)");
    expect(m.text).toContain("240 $ pour les 2 matchs");
    expect(m.text).toContain("réservée jusqu'au lundi 14 décembre");
    expect(m.text).toContain("Réserver mes 2 matchs : https://www.newvalkyria.com/prive/matchs?plage=x");
    expect(m.text).toContain("« pas cette fois »");
  });
  it("un club qui a déjà joué contre nous : on le remercie", () => {
    const m = inviteMessage("invitation", ctx({ played: 1, lastPlayed: "2026-11-29" }));
    expect(m.subject).toBe("Mathieu, on remet ça le dimanche 3 janvier ?");
    expect(m.text).toContain("Merci encore pour le match du dimanche 29 novembre");
  });
  it("relances dans le même fil ; la 3e annonce le passage au suivant ; le mot de fin reste courtois", () => {
    expect(inviteMessage("relance-1", ctx()).subject).toBe("Re: Mathieu, un match contre New Valkyria le dimanche 3 janvier ?");
    expect(inviteMessage("relance-2", ctx()).text).toContain("2 h de vrai match");
    expect(inviteMessage("relance-3", ctx()).text).toContain("Dernier rappel : le lundi 14 décembre");
    const fin = inviteMessage("liberee", ctx());
    expect(fin.text).toContain("Vous restez sur notre liste");
    expect(fin.text).not.toContain("https://");
  });
  it("nouvelle ronde : on le dit", () => {
    expect(inviteMessage("invitation", ctx({ round: 2 })).subject).toBe("Mathieu, la plage du dimanche 3 janvier est encore libre");
  });
});

describe("club noté au carnet sans fiche (Christine, 16 déc. 2026)", () => {
  it("l'invitation ne dit pas que son équipe est déjà enregistrée", () => {
    expect(inviteMessage("invitation", ctx({ registered: false })).text).toContain("décrivez votre équipe en une minute");
    expect(inviteMessage("invitation", ctx({ registered: false })).text).not.toContain("déjà enregistrée");
    expect(inviteMessage("invitation", ctx()).text).toContain("déjà enregistrée");
  });
});

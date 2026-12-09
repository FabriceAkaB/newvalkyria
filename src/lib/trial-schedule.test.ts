import { describe, expect, it } from "vitest";

import { dayFr, groupLabel, hourFr, noticeKind, notForGirlsTrial, suggestActivities, toNotice, trialEmail, trialState, whatToBring, type TrialActivity } from "@/lib/trial-schedule";

const wed: TrialActivity = { id: "a1", date: "2026-12-09", start: "18:00", end: "19:25", title: "Filles 2016-2017", type: "Pratique", location: "École de la Voltige (gym / futsal) – 191, rue Saint-Pierre, Sainte-Thérèse" };
const sun: TrialActivity = { id: "a2", date: "2026-12-13", start: "16:30", end: "17:30", title: "Équipe 2016-2017 AV et INT", type: "Pratique", location: "Complexe sportif Terrebonne, terrain #4" };
const old: TrialActivity = { id: "a3", date: "2026-12-10", start: "19:50", end: "21:05", title: "Filles 2014-2015", type: "Pratique", location: null };

describe("date d'essai (JP, 8 déc. 2026)", () => {
  it("écrit les dates et heures en français", () => {
    expect(dayFr("2026-12-09")).toBe("mercredi 9 décembre");
    expect(dayFr("2027-01-01")).toBe("vendredi 1er janvier");
    expect(hourFr("18:00")).toBe("18 h");
    expect(hourFr("19:25:00")).toBe("19 h 25");
    expect(groupLabel(wed)).toBe("groupe 2016-2017");
  });
  it("premier courriel = confirmation, autre activité = changement, même activité = rien", () => {
    expect(noticeKind(null, wed)).toBe("confirmation");
    expect(noticeKind(toNotice(wed), wed)).toBe("aucun");
    expect(noticeKind(toNotice(wed), sun)).toBe("changement");
  });
  it("le courriel de changement rappelle l'ancienne date et porte le lien de confirmation", () => {
    const m = trialEmail({ kind: "changement", playerFirstName: "aurélie ", parentName: "Marc-andré Beauregard", activity: sun, previous: toNotice(wed), confirmUrl: "https://www.newvalkyria.com/essai/abc" });
    expect(m.subject).toBe("Changement : nouvelle date pour l'essai d'Aurélie");
    expect(m.text).toContain("dimanche 13 décembre, de 16 h 30 à 17 h 30");
    expect(m.text).toContain("au lieu du mercredi 9 décembre, de 18 h à 19 h 25");
    expect(m.text).toContain("Bonjour Marc-andré,");
    expect(m.html).toContain("Je confirme sa présence");
    expect(m.html).toContain("https://www.newvalkyria.com/essai/abc");
  });
  it("gymnase = souliers d'intérieur ; terrain = souliers de soccer", () => {
    expect(whatToBring("Léa", wed.location)).toMatch(/pas de crampons/);
    expect(whatToBring("Léa", sun.location)).toMatch(/protège-tibias/);
  });
  it("propose d'abord le groupe de son année ; jamais les garçons ni le privé", () => {
    expect(suggestActivities([old, sun, wed], 2017).map((a) => [a.id, a.suggested])).toEqual([["a1", true], ["a2", true], ["a3", false]]);
    expect(notForGirlsTrial({ title: "Programme intensif garçons 2015", type: "Pratique" })).toBe(true);
    expect(notForGirlsTrial({ title: "Pratique solo (45 min)", type: "Activité privée" })).toBe(true);
    expect(notForGirlsTrial({ title: "FC Elevate", type: "Pratique", organization: "FC Elevate" })).toBe(true);
    expect(notForGirlsTrial(wed)).toBe(false);
  });
  it("état de l'essai pour l'admin", () => {
    expect(trialState({ trialDate: null, noticeAt: null, confirmedAt: null }).state).toBe("sans-date");
    expect(trialState({ trialDate: "2026-12-09", noticeAt: null, confirmedAt: null }).state).toBe("a-envoyer");
    expect(trialState({ trialDate: "2026-12-09", noticeAt: "x", confirmedAt: null }).state).toBe("envoye");
    expect(trialState({ trialDate: "2026-12-09", noticeAt: "x", confirmedAt: "y" }).state).toBe("confirme");
  });
});

describe("rappel de la veille de l'essai", async () => {
  const { eveReminderDue, trialEveEmail } = await import("@/lib/trial-schedule");
  const act = { id: "a", date: "2026-12-10", start: "18:00", end: "19:25", title: "Pratique 2016", type: "Pratique", location: "Gymnase de Sainte-Thérèse" };
  it("part la veille entre 16 h et 20 h, une seule fois", () => {
    expect(eveReminderDue({ trialDate: "2026-12-10", today: "2026-12-09", hour: 16, alreadyReminded: false, cancelled: false })).toBe(true);
    expect(eveReminderDue({ trialDate: "2026-12-10", today: "2026-12-09", hour: 15, alreadyReminded: false, cancelled: false })).toBe(false);
    expect(eveReminderDue({ trialDate: "2026-12-10", today: "2026-12-09", hour: 17, alreadyReminded: true, cancelled: false })).toBe(false);
    expect(eveReminderDue({ trialDate: "2026-12-11", today: "2026-12-09", hour: 17, alreadyReminded: false, cancelled: false })).toBe(false);
  });
  it("donne l'heure, le lieu et le bouton de confirmation s'il manque", () => {
    const m = trialEveEmail({ playerFirstName: "Léa", parentName: "Marc Test", activity: act, confirmUrl: "https://www.newvalkyria.com/essai/x", confirmed: false });
    expect(m.subject).toContain("Demain");
    expect(m.text).toContain("Gymnase de Sainte-Thérèse");
    expect(m.text).toContain("https://www.newvalkyria.com/essai/x");
    expect(trialEveEmail({ playerFirstName: "Léa", parentName: "", activity: act, confirmUrl: "u", confirmed: true }).html).not.toContain("Je confirme");
  });
});

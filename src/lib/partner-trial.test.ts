import { describe, expect, it } from "vitest";

import { DEFAULT_TERMS } from "@/lib/club-partners";
import { draftGaps, draftLine, EMPTY_DRAFT, normalizeDraft, partnerFunnel, partnerNoticeEmail, partnerSlots, placeName, todayMailDue, trialTodayEmail, unfinishedMessage, type PartnerLead } from "@/lib/partner-trial";

const act = (id: string, date: string, title: string, location: string, over = {}) => ({ id, date, start: "18:00", end: "19:25", title, type: "Pratique", location, ...over });
const G = "École Chambéry (gym / futsal) – 100, rue de Bellevue, Blainville";
const T = "Complexe sportif Terrebonne, terrain #4 – 2475, boul. des Entreprises, Terrebonne";
const acts = [
  act("lun-av", "2027-01-04", "Filles 2016-2017 avancé", G),
  act("lun", "2027-01-04", "Filles 2014-2015", G),
  act("mer", "2027-01-06", "Filles 2016-2017", G),
  act("mer-av", "2027-01-06", "Filles 2014-2015 avancé", G),
  act("jeu", "2027-01-07", "Filles 2016-2017", "École des Falaises, Prévost"),
  act("sam", "2027-01-09", "Privilège Valkyria", "99 Rue Émilien Marcoux #108, Blainville"),
  act("dim15", "2027-01-17", "Équipe 2015 AV et INT", T),
  act("dim-match", "2027-01-24", "Équipe 2016-2017 AV et INT", T, { type: "Match" }),
  act("dim16", "2027-01-31", "Équipe 2016-2017 AV et INT", T),
  act("gars", "2027-01-06", "Programme intensif garçons 2016", G)
];
const ids = (y: number) => partnerSlots(acts, y, "2026-12-24", "Joliette").map((s) => s.id);

describe("la date d'essai selon l'année (règles de JP)", () => {
  it("2016 à 2018 le mercredi, 2014-2015 le lundi, 2012-2013 au Club des Recrues, et Terrebonne quand c'est une pratique", () => {
    expect([ids(2018), ids(2016)]).toEqual([["mer", "dim16"], ["mer", "dim16"]]);
    expect([ids(2015), ids(2014)]).toEqual([["lun", "dim15"], ["lun", "dim15"]]);
    expect([ids(2013), ids(2012), ids(2010), ids(2020)]).toEqual([["sam"], ["sam"], [], []]);
  });
  it("jamais aujourd'hui ni demain, et dit laquelle est la plus proche de Joliette", () => {
    expect(partnerSlots(acts, 2016, "2027-01-05", "Joliette").map((s) => s.id)).toEqual(["dim16"]);
    expect(partnerSlots(acts, 2016, "2026-12-24", "Joliette").filter((s) => s.closest).map((s) => s.id)).toEqual(["dim16"]);
    expect(partnerSlots(acts, 2013, "2026-12-24", "Joliette").map(placeName)).toEqual(["Club des Recrues, Blainville"]);
    expect(partnerSlots(acts, 2016, "2026-12-24", null)[0]).toMatchObject({ km: null, closest: false });
    expect(placeName(partnerSlots(acts, 2016, "2026-12-24", "Joliette")[0])).toBe("École Chambéry, Blainville");
  });
});

describe("un formulaire à moitié rempli sert quand même", () => {
  it("garde ce qui est bon, jette le reste, et dit ce qui manque", () => {
    const d = normalizeDraft({ firstName: "  Léa ", dob: "2016-13-45", pains: ["confiance", "pirate"], size: "XXL", slotId: "x" });
    expect(d).toEqual({ ...EMPTY_DRAFT, firstName: "Léa", pains: ["confiance"] });
    expect(draftGaps(d)).toEqual(["son nom", "sa date de naissance", "son expérience", "la date de l'essai", "la taille de l'uniforme"]);
    expect(draftLine(d)).toBe("Léa · Elle manque de confiance");
    expect(unfinishedMessage("Marie Roy", d, "CDF SoccerPlus", "https://x.ca/avec/A")).toMatch(/^Bonjour Marie !.*de Léa/);
    expect(unfinishedMessage("", EMPTY_DRAFT, "CDF", "u")).not.toMatch(/\$/);
  });
  it("compte chaque famille une fois, depuis le début de la saison", () => {
    const lead = (id: string, email: string, done: boolean, createdAt = "2026-12-20"): PartnerLead => ({ id, parentName: "", email, phone: "", createdAt, at: createdAt, draft: EMPTY_DRAFT, done });
    const f = partnerFunnel({ "2026-01-01": 9, "2026-12-20": 3, x: "y" }, [lead("a", "a@a", false), lead("b", "a@a", true), lead("c", "c@c", false), lead("d", "d@d", false, "2026-02-01")], [{ since: "2026-12-21", firstPaidOn: "2027-01-10", knownBefore: false }, { since: "2026-12-21", firstPaidOn: "2027-01-10", knownBefore: true }], "2026-08-01");
    expect([f.visits, f.leads, f.trials, f.signed, f.unfinished.map((l) => l.id)]).toEqual([3, 2, 1, 1, ["c"]]);
  });
});

describe("les courriels", () => {
  const a = act("mer", "2027-01-06", "Filles 2016-2017", G);
  it("dit à l'académie qui vient et ce qui lui revient, sans le contact de la famille", () => {
    const m = partnerNoticeEmail({ club: "CDF SoccerPlus", contact: "Musa V.", parentName: "Marie <b>Roy", girl: "Léa Roy", birthYear: 2016, activity: a, terms: { ...DEFAULT_TERMS, rateNext: 0.5 }, reward: "argent", page: "https://x.ca/p" });
    expect(m.text).toContain("50 % de ses inscriptions pendant un an");
    expect(m.text).toContain("475 $");
    expect(m.text).toContain("mercredi 6 janvier");
    expect(m.text).toContain("Merci de faire grandir le soccer féminin");
    expect(m.html).toContain("Marie &lt;b&gt;Roy");
  });
  it("le matin même : 20 minutes avant, uniforme en cadeau, une seule fois", () => {
    expect(trialTodayEmail({ girl: "Léa Roy", parentName: "Marie", activity: a }).text).toMatch(/20 minutes avant[\s\S]*uniforme complet/);
    expect([todayMailDue(a, "2027-01-06", 8, false), todayMailDue(a, "2027-01-06", 8, true), todayMailDue(a, "2027-01-05", 8, false), todayMailDue(a, "2027-01-06", 14, false), todayMailDue({ ...a, start: "09:00" }, "2027-01-06", 8, false)]).toEqual([true, false, false, false, false]);
  });
});

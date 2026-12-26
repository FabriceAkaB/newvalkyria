import { describe, expect, it } from "vitest";

import { isLeadToken, leadContactError, leadDraftLine, parseSavedQuiz, placeCity, postalCode, quizActivities, quizLine, quizStats, readLeadContact, readLeadDraft, recommend, roadmap, welcomeLetter, type QuizAnswers, type SavedQuiz } from "@/lib/trial-quiz";

const act = (id: string, title: string, date: string, location: string, extra: object = {}) => ({ id, title, date, start: "18:00", end: "19:25", type: "Pratique", location, ...extra });
const CHAMBERY = "École Chambéry (gym / futsal) – 100, rue de Bellevue, Blainville";
const FALAISES = "École des Falaises (gym/futsal) - 977 rue Marchand, Prévost J0R1T0";
const acts = quizActivities([
  act("av", "Filles 2016-2017 avancé", "2027-01-04", CHAMBERY),
  act("bla", "Filles 2016-2017", "2027-01-06", CHAMBERY),
  act("pre", "Filles 2016-2017", "2027-01-07", FALAISES),
  act("grandes", "Filles 2014-2015", "2027-01-04", CHAMBERY),
  act("semi", "Privilège Valkyria", "2027-01-09", "99 Rue Émilien Marcoux, Blainville"),
  act("gars", "Programme intensif garçons 2015", "2027-01-09", CHAMBERY),
  act("equipe", "Équipe 2016-2017 AV et INT", "2027-01-31", "Complexe sportif Terrebonne"),
  act("nulle-part", "Filles 2016-2017", "2027-01-05", "Gymnase à confirmer")
]);
const q = (p: Partial<QuizAnswers> = {}): QuizAnswers => ({ birthYear: 2016, city: "Saint-Jérôme", level: "p3", goal: "confiance", days: [], ...p });
const T = "2026-12-22";

describe("trouver son groupe", () => {
  it("garde seulement les vraies pratiques de groupe des filles, avec une ville connue", () => {
    expect(acts.map((a) => a.id)).toEqual(["av", "bla", "pre", "grandes"]);
    expect(placeCity("99 Rue X, Ville Inconnue")).toBeNull();
  });
  it("P1 va au groupe élite, les autres au groupe régulier, jamais à un autre âge", () => {
    expect(recommend(q({ level: "p1" }), acts, T).best!.id).toBe("av");
    for (const level of ["debute", "p3", "p2"] as const) expect(recommend(q({ level }), acts, T).best!.elite).toBe(false);
    expect(recommend(q({ birthYear: 2015 }), acts, T).best!.id).toBe("grandes");
  });
  it("le centre le plus proche de la maison d'abord", () => {
    expect(recommend(q({ city: "Prevost" }), acts, T)).toMatchObject({ best: { id: "pre" }, km: 0 });
    expect(recommend(q({ city: "Laval" }), acts, T).best!.id).toBe("bla");
    expect(recommend(q({ city: "Ville inventée" }), acts, T)).toMatchObject({ best: { id: "bla" }, km: null });
  });
  it("mêmes catégories que l'inscription : 2018 avec 2017, 2013 avec 2014, jamais 2012", () => {
    expect(recommend(q({ birthYear: 2018 }), acts, T).best!.years).toContain(2017);
    expect(recommend(q({ birthYear: 2013 }), acts, T).best!.id).toBe("grandes");
    expect(recommend(q({ birthYear: 2012 }), acts, T).status).toBe("attente");
  });
  it("n'attend pas trois semaines pour sauver quelques kilomètres", () => {
    const more = [...acts, ...quizActivities([act("tard", "Filles 2016-2017", "2027-01-27", "Sainte-Thérèse")])];
    expect(recommend(q({ city: "Laval" }), more, T).best!.id).toBe("bla");
  });
  it("respecte ses jours, et le dit quand aucun ne marche", () => {
    expect(recommend(q({ city: "Laval", days: [4] }), acts, T)).toMatchObject({ best: { id: "pre" }, daysIgnored: false });
    expect(recommend(q({ days: [6] }), acts, T).daysIgnored).toBe(true);
  });
  it("aucun groupe pour son âge : on le dit, sans date inventée", () => {
    const r = recommend(q({ birthYear: 2020 }), acts, T);
    expect(r).toMatchObject({ status: "attente", best: null });
    expect(roadmap("Léa", q({ birthYear: 2020 }), r)[0].title).toMatch(/pas encore de groupe/);
  });
  it("P1 sans groupe élite à l'horaire : essai régulier, et la famille le sait", () => {
    const r = recommend(q({ level: "p1", birthYear: 2014 }), acts, T);
    expect(r).toMatchObject({ eliteLater: true, best: { id: "grandes" } });
    expect(roadmap("Léa", q({ level: "p1" }), r)[1].text).toMatch(/pas à l'horaire/);
  });
  it("jamais une date dans moins de deux jours", () => {
    expect(recommend(q({ level: "p1" }), acts, "2027-01-03").eliteLater).toBe(true);
  });
  const saved: SavedQuiz = { level: "p1", goal: "confiance", days: [], birthYear: 2016, status: "date", wishActivityId: "av", wish: "Groupe élite 2016-2017 · lundi 4 janvier" };
  it("la lettre nomme sa fille, son but et sa date, jamais un prix", () => {
    const l = welcomeLetter({ parentName: "Marie Roy", girl: "Léa", quiz: saved }).join(" ");
    expect(l).toContain("Bonjour Marie");
    expect(l).toContain("de Léa");
    expect(l).toContain("lundi 4 janvier");
    expect(l).not.toMatch(/\$|rabais|prix/i);
  });
  it("données reçues : nettoyées ; code postal vérifié ; portrait des familles", () => {
    expect(parseSavedQuiz({ level: "p9", goal: "confiance" })).toBeNull();
    expect(parseSavedQuiz({ ...saved, days: [1, 9, "x"] })!.days).toEqual([1]);
    expect(quizLine(saved)).toContain("P1 ou D1");
    expect([postalCode("j7z1a1"), postalCode("12345")]).toEqual(["J7Z 1A1", null]);
    expect(quizStats([{ quiz: saved, city: "Prevost" }, { quiz: saved, city: "Prévost" }]).cities).toEqual([{ label: "Prévost", count: 2 }]);
  });
});

describe("le tunnel de l'académie", () => {
  it("garde une famille dès un courriel ou un cellulaire, mais les demande tous les deux pour continuer", () => {
    expect(readLeadContact({ name: "Marie", email: "marie@exemple.ca" })).toEqual({ name: "Marie", email: "marie@exemple.ca", phone: null });
    expect(readLeadContact({ phone: "450 555-0123" })?.phone).toBe("450 555-0123");
    expect(readLeadContact({ name: "Marie", email: "marie@exemple", phone: "450" })).toBeNull();
    expect(leadContactError({ name: "Marie", email: "marie@exemple.ca", phone: "" })).toContain("cellulaire");
    expect(leadContactError({ name: "Marie", email: "", phone: "4505550123" })).toContain("courriel");
    expect(leadContactError({ name: "Marie", email: "marie@exemple.ca", phone: "4505550123" })).toBeNull();
  });
  it("lit seulement des réponses connues et les résume pour l'appel", () => {
    const d = readLeadDraft({ girl: " Léa ", birthYear: 2016, city: "Prévost", level: "p3", goal: "invente", autre: 1 });
    expect(d).toEqual({ girl: "Léa", birthYear: 2016, city: "Prévost", level: "p3", goal: null });
    expect(leadDraftLine(d)).toBe("Léa, née en 2016, Prévost, P3 ou D3");
    expect(readLeadDraft(null).birthYear).toBeNull();
    expect(isLeadToken("abc")).toBe(false);
    expect(isLeadToken("0b6f2c1e-1111-4222-8333-444455556666")).toBe(true);
  });
});

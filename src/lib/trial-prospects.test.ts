import { describe, expect, it } from "vitest";

import {
  addNote,
  DETACHED,
  matchProspect,
  normalizeProspect,
  prospectAlert,
  prospectEventsFromFiches,
  prospectName,
  prospectTask,
  resolveLinks,
  sortProspects,
  trialEventsFromFiches,
  type TrialCandidate,
  type TrialProspect
} from "@/lib/trial-prospects";

const fiche = (over: Partial<TrialProspect> = {}): TrialProspect => ({
  id: "p1",
  firstName: "Charlotte",
  lastName: null,
  birthYear: 2016,
  origin: null,
  via: "le père d'Olivia",
  parentName: null,
  parentEmail: null,
  parentPhone: null,
  owner: "JP",
  status: "a-contacter",
  nextStep: "Relancer le père d'Olivia",
  nextStepOn: "2026-12-08",
  trialOn: null,
  trialKind: null,
  trialDetail: null,
  trialBookedAt: null,
  source: "bouche_a_oreille",
  notes: [],
  linkedRef: null,
  createdAt: "2026-12-06T19:00:00.000Z",
  updatedAt: "2026-12-06T19:00:00.000Z",
  ...over
});
const form = (over: Partial<TrialCandidate> = {}): TrialCandidate => ({
  ref: "registrations:r1",
  playerName: "Charlotte Roy",
  parentEmail: "parent@exemple.ca",
  createdAt: "2026-12-07T15:00:00.000Z",
  cancelled: false,
  ...over
});

describe("normalizeProspect", () => {
  it("une fiche sans prénom mais avec son école est acceptée et nommée par l'école", () => {
    const f = normalizeProspect({ origin: " Boréal ", birthYear: "2016", owner: "Christine Durand", nextStep: "Christine parle à sa maman" });
    expect(f).toMatchObject({ firstName: "", origin: "Boréal", birthYear: 2016, owner: "Christine Durand", status: "a-contacter", nextStepOn: null, source: "bouche_a_oreille" });
    expect(prospectName(f)).toBe("Nouvelle fille de Boréal");
  });
  it("une fiche vide est refusée", () => {
    expect(() => normalizeProspect({ firstName: "  " })).toThrow(/prénom/);
  });
  it("une date d'essai fait passer à « Essai prévu », pas en arrière", () => {
    expect(normalizeProspect({ firstName: "Léa", trialOn: "2026-12-13", trialKind: "match", trialDetail: "Stanley" }).status).toBe("essai-prevu");
    expect(normalizeProspect({ firstName: "Léa", status: "inscrite", trialOn: "2026-12-13" }).status).toBe("inscrite");
  });
  it("garde l'étape précédente si rien n'est envoyé, refuse un courriel ou une année invalides", () => {
    const f = normalizeProspect({ firstName: "Léa", parentEmail: "pas un courriel", birthYear: "1990", trialKind: "match" }, { status: "en-discussion" });
    expect(f).toMatchObject({ status: "en-discussion", parentEmail: null, birthYear: null, trialKind: null });
  });
  it("une date de prochaine étape sans étape est ignorée", () => {
    expect(normalizeProspect({ firstName: "Léa", nextStepOn: "2026-12-08" }).nextStepOn).toBeNull();
  });
});

describe("addNote", () => {
  it("ajoute l'impression à la fin, refuse le vide", () => {
    const n = addNote([], "  Le père va lui parler  ", "JP", "2026-12-06T20:00:00.000Z");
    expect(n).toEqual([{ at: "2026-12-06T20:00:00.000Z", by: "JP", text: "Le père va lui parler" }]);
    expect(() => addNote(n, " ", "JP", "x")).toThrow();
  });
});

describe("prospectTask", () => {
  it("la prochaine étape datée devient une tâche de la personne qui suit", () => {
    const t = prospectTask(fiche({ owner: "Christine Durand" }));
    expect(t).toMatchObject({ ref: "prospect:p1", done: false, due: "2026-12-08", assignee: "Christine Durand", title: "Charlotte : relancer le père d'Olivia" });
    expect(t.details).toContain("Par : le père d'Olivia");
  });
  it("sans date ou fiche fermée : la tâche se ferme", () => {
    expect(prospectTask(fiche({ nextStepOn: null })).done).toBe(true);
    expect(prospectTask(fiche({ status: "pas-interessee" })).done).toBe(true);
  });
});

describe("matchProspect", () => {
  it("même courriel de parent et même prénom", () => {
    expect(matchProspect(fiche({ parentEmail: "parent@exemple.ca" }), [form()])).toBe("registrations:r1");
  });
  it("même courriel mais autre prénom (une sœur) : pas reliée", () => {
    expect(matchProspect(fiche({ parentEmail: "parent@exemple.ca" }), [form({ playerName: "Rose Roy" })])).toBeNull();
  });
  it("prénom et nom identiques (accents et majuscules ignorés), le plus récent l'emporte ; un prénom seul ne suffit pas", () => {
    const forms = [form({ ref: "a", parentEmail: "x@y.ca", playerName: "CHARLOTTE  Roy", createdAt: "2026-12-01T00:00:00Z" }), form({ ref: "b", parentEmail: "z@y.ca", playerName: "Charlotte Roy", createdAt: "2026-12-05T00:00:00Z" })];
    expect(matchProspect(fiche({ lastName: "Roy" }), forms)).toBe("b");
    expect(matchProspect(fiche(), forms)).toBeNull();
  });
  it("un formulaire annulé ne compte pas", () => {
    expect(matchProspect(fiche({ parentEmail: "parent@exemple.ca" }), [form({ cancelled: true })])).toBeNull();
  });
});

describe("resolveLinks et objectifs d'acquisition", () => {
  it("une fiche reliée ne compte pas comme prospect à la main (jamais deux fois)", () => {
    const list = [fiche(), fiche({ id: "p2", firstName: "Jana", linkedRef: "registrations:jana" }), fiche({ id: "p3", parentEmail: "parent@exemple.ca" })];
    const links = resolveLinks(list, [form()]);
    expect(links.get("p1")).toBeNull();
    expect(links.get("p2")).toBe("registrations:jana");
    expect(links.get("p3")).toBe("registrations:r1");
    expect(prospectEventsFromFiches(list, links)).toEqual([{ day: "2026-12-06", source: "bouche_a_oreille", count: 1 }]);
  });
  it("un même formulaire n'est relié qu'à une fiche", () => {
    const list = [fiche({ parentEmail: "parent@exemple.ca" }), fiche({ id: "p2", parentEmail: "parent@exemple.ca" })];
    const links = resolveLinks(list, [form()]);
    expect([links.get("p1"), links.get("p2")].filter(Boolean)).toHaveLength(1);
  });
  it("une fiche détachée à la main ne se relie plus toute seule", () => {
    expect(resolveLinks([fiche({ linkedRef: DETACHED, parentEmail: "parent@exemple.ca" })], [form()]).get("p1")).toBeNull();
  });
  it("une fiche fermée n'est pas reliée automatiquement", () => {
    expect(resolveLinks([fiche({ status: "pas-interessee", parentEmail: "parent@exemple.ca" })], [form()]).get("p1")).toBeNull();
  });
  it("l'essai d'une fiche compte le jour où la date est fixée", () => {
    const list = [fiche({ trialOn: "2026-12-13", status: "essai-prevu", trialBookedAt: "2026-12-07T14:00:00Z" })];
    expect(trialEventsFromFiches(list, new Map([["p1", null]]))).toEqual([{ day: "2026-12-07", trialDate: "2026-12-13", cancelled: false, absent: false, source: "bouche_a_oreille" }]);
  });
});

describe("prospectAlert et tri", () => {
  it("retard, essai passé, sans date", () => {
    expect(prospectAlert(fiche(), "2026-12-09")?.tone).toBe("bad");
    expect(prospectAlert(fiche(), "2026-12-08")?.text).toBe("Aujourd'hui");
    expect(prospectAlert(fiche({ status: "essai-prevu", trialOn: "2026-12-05" }), "2026-12-06")?.text).toMatch(/Essai passé/);
    expect(prospectAlert(fiche({ nextStepOn: null }), "2026-12-06")?.text).toMatch(/Pas de prochaine/);
    expect(prospectAlert(fiche({ status: "inscrite" }), "2026-12-09")).toBeNull();
  });
  it("ouvertes d'abord, la date la plus proche en tête", () => {
    const list = [fiche({ id: "a", status: "inscrite" }), fiche({ id: "b", nextStepOn: null }), fiche({ id: "c", nextStepOn: "2026-12-07" })];
    expect(sortProspects(list).map((p) => p.id)).toEqual(["c", "b", "a"]);
  });
});

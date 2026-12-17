import { describe, expect, it } from "vitest";

import { GATE_IDS, GATE_QUESTIONS, gateKey, hasEarlyAccess, meetingDue, meetingTask, needsGate, referralTask, reviewDraft, showGoogleButton, gateAllowsPath, shareChoice, SHARE_OPTIONS, firstNameOnly } from "@/lib/bulletin-gate";

describe("sondage avant le bulletin", () => {
  it("bloque le bulletin remis tant que le parent n'a pas répondu", () => {
    expect(needsGate({ released: true, surveyStatus: "envoye", respondedAt: null })).toBe(true);
    expect(needsGate({ released: true, surveyStatus: "brouillon", respondedAt: null })).toBe(true);
  });

  it("ouvre le bulletin directement à qui a déjà répondu", () => {
    expect(needsGate({ released: true, surveyStatus: "envoye", respondedAt: "2026-12-15T12:00:00Z" })).toBe(false);
  });

  it("ne bloque jamais un bulletin pas encore remis, ni un sondage fermé ou introuvable", () => {
    expect(needsGate({ released: false, surveyStatus: "envoye", respondedAt: null })).toBe(false);
    expect(needsGate({ released: true, surveyStatus: "ferme", respondedAt: null })).toBe(false);
    expect(needsGate({ released: true, surveyStatus: null, respondedAt: null })).toBe(false);
  });

  it("une clé par saison et par bulletin", () => {
    expect(gateKey("automne-hiver-2026", "mi-saison")).toBe("automne-hiver-2026:mi-saison");
  });

  it("la note de recommandation est obligatoire et nourrit l'indicateur", () => {
    const q = GATE_QUESTIONS.find((x) => x.id === GATE_IDS.recommend);
    expect(q).toMatchObject({ type: "note10", role: "recommandation", required: true });
    expect(new Set(GATE_QUESTIONS.map((x) => x.id)).size).toBe(GATE_QUESTIONS.length);
    for (const x of GATE_QUESTIONS) expect(x.id).toMatch(/^[a-z0-9_-]{1,40}$/);
  });
});

describe("bouton d'avis Google", () => {
  const url = "https://search.google.com/local/writereview?placeid=abc";
  it("seulement à 9 ou 10 sur 10", () => {
    expect(showGoogleButton(9, url)).toBe(true);
    expect(showGoogleButton(10, url)).toBe(true);
    expect(showGoogleButton(3, url)).toBe(true); // bons comme mauvais avis
    expect(showGoogleButton(null, url)).toBe(true);
  });
  it("caché tant que le lien de la fiche n'est pas enregistré", () => {
    expect(showGoogleButton(10, null)).toBe(false);
    expect(showGoogleButton(10, "")).toBe(false);
    expect(showGoogleButton(10, "http://exemple.com")).toBe(false);
  });
  it("copie la phrase pour un parent qui hésite, sinon ce que sa fille aime", () => {
    expect(reviewDraft({ phrase: "  Foncez,  elle adore. ", aime: "Les matchs" })).toBe("Foncez, elle adore.");
    expect(reviewDraft({ aime: "Les matchs" })).toBe("Les matchs");
    expect(reviewDraft({ changement: "Elle a confiance", aime: "Les matchs" })).toBe("Elle a confiance");
    expect(reviewDraft(null)).toBe("");
  });
});

describe("aperçu avant la date de remise", () => {
  it("seulement les courriels de la liste", () => {
    expect(hasEarlyAccess("Test@NewValkyria.com", ["test@newvalkyria.com"])).toBe(true);
    expect(hasEarlyAccess("parent@exemple.com", ["test@newvalkyria.com"])).toBe(false);
    expect(hasEarlyAccess("x@y.com", null)).toBe(false);
    expect(hasEarlyAccess(null, ["x@y.com"])).toBe(false);
  });
});

describe("demande de rencontre après le sondage", () => {
  it("tâche au retour des Fêtes, une par parent et par bulletin", () => {
    expect(meetingDue("2026-12-16")).toBe("2027-01-05");
    expect(meetingDue("2027-04-20")).toBe("2027-04-22");
    const t = meetingTask({ period: "mi-saison", girls: ["Héloïse Fournier"], parentName: "Marie", email: "Marie@X.ca ", note: "Sa confiance", today: "2026-12-16" });
    expect(t.ref).toBe("rencontre:mi-saison:marie@x.ca");
    expect(t.title).toContain("Héloïse Fournier");
    expect(t.details).toContain("« Sa confiance »");
  });
});

describe("sondage du bulletin, version du 16 déc. 2026", () => {
  it("satisfaction obligatoire, été, parrainage, sans rencontre dans le sondage", () => {
    const ids = GATE_QUESTIONS.map((q) => q.id);
    for (const id of ["sat_terrain", "sat_organisation", "sat_admin", "retour", "recommandation"]) expect(GATE_QUESTIONS.find((q) => q.id === id)?.required).toBe(true);
    for (const id of ["changement", "ameliorer", "ete_plage", "parrainage_ete", "famille_enfants", "famille_soccer", "phrase"]) expect(ids).toContain(id);
    expect(GATE_QUESTIONS.length).toBe(13);
    expect(GATE_QUESTIONS.find((q) => q.id === "phrase")?.required).toBe(true);
    expect(GATE_QUESTIONS.find((q) => q.id === "avis_partage")?.required).toBe(true);
    expect(ids.some((id) => /rencontre/.test(id))).toBe(false);
  });
  it("lit le choix du parent pour son avis", () => {
    expect(shareChoice({ avis_partage: SHARE_OPTIONS.equipe })).toBe("equipe");
    expect(shareChoice({ avis_partage: SHARE_OPTIONS.reseaux })).toBe("reseaux");
    expect(shareChoice({})).toBeNull();
    expect(firstNameOnly("mylène Labelle")).toBe("Mylène");
    expect(firstNameOnly("")).toBeNull();
  });
  it("un oui au parrainage d'été donne une tâche par parent", () => {
    const t = referralTask({ girls: ["Léa Roy"], parentName: "Anne", email: "Anne@X.ca ", today: "2026-12-16" });
    expect(t.ref).toBe("parrainage-ete:anne@x.ca");
    expect(t.due).toBe("2027-02-01"); // pas avant l'ouverture des inscriptions de l'été
    expect(referralTask({ girls: [], parentName: null, email: "a@b.ca", today: "2027-03-10" }).due > "2027-03-10").toBe(true);
    expect(t.details).toMatch(/150 \$/);
  });
});

describe("espace famille fermé tant que le sondage n'est pas répondu", () => {
  it("laisse seulement le sondage, l'aide et le compte", () => {
    for (const p of ["/compte", "/compte/progression", "/compte/progression?bulletin=mi-saison", "/compte/aide", "/compte/reglages", "/compte/mot-de-passe-oublie"]) expect(gateAllowsPath(p)).toBe(true);
    for (const p of ["/compte/matchs", "/compte/espace", "/compte/horaire", "/compte/points", "/compte/lab", "/compte/factures", "/compte/bulletin/mi-saison", "/compte/tournois"]) expect(gateAllowsPath(p)).toBe(false);
  });
});

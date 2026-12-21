import { describe, expect, it } from "vitest";

import { decisionFromReply, decisionsForWriter, isReserved, keywords, maskPersonal, readDecisions, similarDecisions, type JpDecision } from "@/lib/jp-decisions";

const d = (p: Partial<JpDecision>): JpDecision => ({ id: "1", at: "2026-12-21", category: "autre", situation: "s", decision: "d", why: "", reply: "", source: "conversation", ...p });
const launch = d({ id: "prix", category: "argent", situation: "La famille s'est inscrite quelques heures après la fin du prix de lancement et demande le tarif réduit.", decision: "Accorder le prix de lancement et rembourser la différence." });
const bag = d({ id: "sac", situation: "Le sac à dos commandé doit être gardé : la famille est en voyage jusqu'en janvier.", decision: "On le garde." });

describe("décisions de JP", () => {
  it("retrouve la situation semblable, pas les autres", () => {
    const mail = { subject: "Suivi inscription", body: "Mon conjoint a fait l'inscription samedi, est-ce possible d'avoir le tarif de lancement quand même ?", category: "argent" as const };
    expect(similarDecisions([bag, launch], mail, { money: true }).map((x) => x.id)).toEqual(["prix"]);
    expect(similarDecisions([bag, launch], { subject: "Question", body: "À quelle heure commence le match ?" }, { money: true })).toEqual([]);
  });
  it("une décision d'argent ne sort jamais pour une réponse qui part seule", () => {
    const mail = { subject: "Tarif de lancement", body: "La famille demande le tarif réduit de lancement", category: "argent" as const };
    expect(similarDecisions([launch], mail, { money: false })).toEqual([]);
    expect([isReserved(launch), isReserved(bag), isReserved(d({ reply: "Voici 50 $" }))]).toEqual([true, false, true]);
  });
  it("retire tout renseignement personnel", () => {
    const out = maskPersonal("Bonjour Julie Tremblay-Roy, votre lien https://www.newvalkyria.com/offre/abcdefgh12345678xyz, a@b.ca, 514 555-1234, 141 rue Jacques, J7P 4V5. Voir https://www.newvalkyria.com/compte", new Set(["julie", "tremblay", "roy"]));
    expect(out).not.toMatch(/Julie|Tremblay|Roy|abcdefgh|a@b|555|Jacques|J7P/);
    expect(out).toContain("https://www.newvalkyria.com/compte");
  });
  it("garde le mot courant écrit en minuscules même s'il est aussi un prénom", () => {
    expect(maskPersonal("Une rose pour Rose", new Set(["rose"]))).toBe("Une rose pour [nom]");
  });
  it("transforme une réponse en décision, sans salutation ni signature, et n'invente pas le pourquoi", () => {
    const r = decisionFromReply({ subject: "Re: Pratique", received: "Est-ce la dernière pratique ?\nEnvoyé de mon iPhone", reply: "Bonjour Karine,\n\nOui, il s'agit de la dernière.\n\nL'équipe New Valkyria\n--\nAnnie Tremblay", category: null, source: "gmail", names: new Set() })!;
    expect([r.situation, r.reply, r.why]).toEqual(["Pratique : Est-ce la dernière pratique ?", "Oui, il s'agit de la dernière.", ""]);
    expect(decisionFromReply({ subject: "x", received: "Merci", reply: "ok", category: null, source: "clic", names: new Set() })).toBeNull();
    expect(decisionFromReply({ subject: "x", received: "Pub", reply: null, category: null, source: "clic", names: new Set() })!.decision).toBe("Ne pas répondre.");
  });
  it("le rédacteur sait que JP confirme les sujets réservés", () => {
    expect(decisionsForWriter([launch], true)).toMatch(/JP confirme avant tout envoi/);
    expect(decisionsForWriter([bag], false)).not.toMatch(/JP confirme/);
    expect(decisionsForWriter([bag], false)).toMatch(/Ne dis jamais qu'une chose est faite/);
    expect(decisionsForWriter([], true)).toBe("");
  });
  it("mots et lecture robuste", () => {
    expect(keywords("remboursements")).toEqual(keywords("remboursement"));
    expect(readDecisions("pas du json")).toEqual([]);
    expect(readDecisions(JSON.stringify([{ situation: "a" }, { situation: "a", decision: "b", category: "zzz" }]))).toHaveLength(1);
  });
});

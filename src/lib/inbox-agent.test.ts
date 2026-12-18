import { describe, expect, it } from "vitest";

import { longDate, practicesSection, staticSections } from "@/lib/academy-knowledge";
import {
  addressingOf,
  automatedReason,
  factTokens,
  finalStatus,
  guardDraft,
  isPlainThanks,
  readSettings,
  readWriter,
  referencesFor,
  replySubject,
  scopeOf,
  sendWindowOpen,
  sensitiveTopic,
  splitQuoted,
  type DraftCheck
} from "@/lib/inbox-agent";

const okCheck: DraftCheck = { answersQuestion: true, allFactsSupported: true, unsupported: [], verdict: "ok", notes: "", guard: [], by: "test" };

describe("courriels gardés", () => {
  it("ignore nos envois, les infolettres et les avis automatiques", () => {
    expect(automatedReason("info@newvalkyria.com", "Re: x")).toMatch(/propre/);
    expect(automatedReason("noreply@dmarc.yahoo.com", "Report Domain")).not.toBeNull();
    expect(automatedReason("notifications@stripe.com", "Versement")).not.toBeNull();
    expect(automatedReason("value@acquisition.com", "Talent")).not.toBeNull();
    expect(automatedReason("parent@gmail.com", "Bonjour", { listUnsubscribe: "<mailto:x>" })).toMatch(/Infolettre/);
    expect(automatedReason("parent@gmail.com", "Réponse automatique : absent")).not.toBeNull();
    expect(automatedReason("mavith.hurtado@gmail.com", "Re: Match de demain")).toBeNull();
  });
});

describe("texte nouveau et texte cité", () => {
  it("coupe au « Le … a écrit : » sur deux lignes et enlève « Envoyé de mon iPhone »", () => {
    const t = "Bonjour, à quelle heure est la pratique jeudi?\n\nEnvoyé de mon iPhone\n\nLe mer. 16 déc. 2026 à 14 h 05, New Valkyria <info@newvalkyria.com>\na écrit :\n> Bonjour !";
    const s = splitQuoted(t);
    expect(s.fresh).toBe("Bonjour, à quelle heure est la pratique jeudi?");
    expect(s.quoted).toContain("Bonjour !");
  });
  it("coupe au bloc Outlook « De : »", () => {
    expect(splitQuoted("Merci beaucoup\n\nDe : New Valkyria <info@newvalkyria.com>\nEnvoyé : mardi").fresh).toBe("Merci beaucoup");
  });
});

describe("sujets réservés à JP", () => {
  it("argent, santé, plainte, annulation", () => {
    expect(sensitiveTopic("Facturation", "")?.category).toBe("argent");
    expect(sensitiveTopic(null, "Est-ce que je peux avoir un remboursement?")?.category).toBe("argent");
    expect(sensitiveTopic("Re: Le sac à dos à 45 $", "Oui je le veux")?.category).toBe("argent");
    expect(sensitiveTopic(null, "Ma fille s'est blessée à la cheville")?.category).toBe("sante");
    expect(sensitiveTopic(null, "Je suis très déçue de la pratique")?.category).toBe("plainte");
    expect(sensitiveTopic("Annulation de l’inscription", "")?.category).toBe("annulation");
  });
  it("une pratique annulée n'est pas une annulation d'inscription", () => {
    expect(sensitiveTopic("Re: Pratique annulée ce soir", "Merci de nous avoir avisés, à lundi!")).toBeNull();
  });
});

describe("simple merci", () => {
  it("reconnaît un merci, pas une question", () => {
    expect(isPlainThanks("Merci beaucoup !")).toBe(true);
    expect(isPlainThanks("Parfait, merci et bonne soirée")).toBe(true);
    expect(isPlainThanks("Merci, à quelle heure finit la pratique?")).toBe(false);
    expect(isPlainThanks("Bonjour, Olivia sera absente lundi pour un tournoi de hockey à Laval avec son équipe")).toBe(false);
  });
});

describe("garde finale d'un brouillon", () => {
  const base = "Pratiques : jeudi 7 janvier 2027, 18 h 30 à 19 h 45, École des Falaises. Espace famille : https://www.newvalkyria.com/compte";
  it("accepte une réponse dont chaque fait vient de la base", () => {
    const body = "Bonjour Julie,\n\nLa prochaine pratique est le jeudi 7 janvier, de 18h30 à 19 h 45, à l'École des Falaises. L'horaire est aussi dans https://www.newvalkyria.com/compte\n\nL'équipe New Valkyria";
    expect(guardDraft({ body, route: "information", sources: [base] })).toEqual([]);
  });
  it("refuse une heure, un lien ou un montant qui ne viennent pas de la base", () => {
    const body = "Bonjour,\n\nLa pratique est le 8 janvier à 17 h, voir https://exemple.com. Ça coûte 20 $.\n\nL'équipe New Valkyria";
    const p = guardDraft({ body, route: "information", sources: [base] }).join(" ");
    expect(p).toMatch(/20 \$/);
    expect(p).toMatch(/Fait absent/);
    expect(p).toMatch(/Lien/);
  });
  it("exige la formule de fin et refuse une signature écrite", () => {
    const p = guardDraft({ body: "Bonjour, voici l'information demandée pour la pratique.\nAnnie Tremblay", route: "information", sources: [base] }).join(" ");
    expect(p).toMatch(/Signature/);
    expect(p).toMatch(/L'équipe New Valkyria/);
  });
  it("lit les heures et les dates de plusieurs façons", () => {
    expect(factTokens("le 1er janvier à 19:30 et 20 h")).toEqual(expect.arrayContaining(["1 jan", "19h30", "20h00"]));
  });
});

describe("statut final", () => {
  it("mode assistant : brouillon à approuver ; envoi automatique : prêt", () => {
    expect(finalStatus({ route: "information", certain: true, check: okCheck, autoSend: false }).status).toBe("a_approuver");
    expect(finalStatus({ route: "information", certain: true, check: okCheck, autoSend: true }).status).toBe("pret");
  });
  it("pas certain, relecture négative ou garde : attend JP", () => {
    expect(finalStatus({ route: "information", certain: false, check: okCheck, autoSend: true }).status).toBe("attend_jp");
    expect(finalStatus({ route: "information", certain: true, check: { ...okCheck, answersQuestion: false }, autoSend: true }).status).toBe("attend_jp");
    expect(finalStatus({ route: "information", certain: true, check: { ...okCheck, guard: ["Fait absent"] }, autoSend: true }).status).toBe("attend_jp");
    expect(finalStatus({ route: "jp", certain: true, check: okCheck, autoSend: true }).status).toBe("attend_jp");
    expect(finalStatus({ route: "sans_reponse", certain: true, check: null, autoSend: true }).status).toBe("sans_reponse");
  });
  it("un mot-clé sensible force JP même si l'IA dit « information »", () => {
    const w = readWriter({ route: "information", category: "information", certain: true, reason: "", body: "x", facts: [] }, { category: "argent", reason: "Argent" });
    expect(w.route).toBe("jp");
    expect(w.certain).toBe(false);
  });
});

describe("envoi", () => {
  it("de 8 h à 20 h à Montréal seulement", () => {
    expect(sendWindowOpen(new Date("2026-12-16T13:00:00Z"))).toBe(true); // 8 h
    expect(sendWindowOpen(new Date("2026-12-17T01:30:00Z"))).toBe(false); // 20 h 30
    expect(sendWindowOpen(new Date("2026-12-16T12:59:00Z"))).toBe(false); // 7 h 59
  });
  it("répond dans le même fil", () => {
    expect(replySubject("Pratique de 19 décembre")).toBe("Re: Pratique de 19 décembre");
    expect(replySubject("RE: Pratique annulée")).toBe("RE: Pratique annulée");
    expect(referencesFor("<b@x>", "<a@x>")).toBe("<a@x> <b@x>");
  });
  it("mode assistant par défaut", () => {
    expect(readSettings(null).autoSend).toBe(false);
    expect(readSettings("{bad").autoSend).toBe(false);
  });
});

describe("base de connaissances", () => {
  it("sections tirées du site", () => {
    const keys = staticSections().map((s) => s.key);
    expect(keys).toEqual(expect.arrayContaining(["academie", "faq", "lieux", "espace-famille", "bulletin"]));
  });
  it("trouve une période sans pratique (les Fêtes)", () => {
    const s = practicesSection(
      [
        { date: "2026-12-17", start: "18:30:00", end: "19:45:00", title: "Filles 2016-2017", location: "Prévost", cancelled: false },
        { date: "2027-01-04", start: "18:00:00", end: "19:25:00", title: "Filles 2016-2017 avancé", location: "Blainville", cancelled: false }
      ],
      "2026-12-16",
      28
    );
    expect(s.text).toContain("Aucune pratique de l'Académie du vendredi 18 décembre 2026 au dimanche 3 janvier 2027");
    expect(longDate("2027-01-01")).toBe("vendredi 1er janvier 2027");
  });
});

describe("portée d'un courriel", () => {
  const base = { weWrote: false, internal: false, subject: "Rappel important", fresh: "Chers clients, voici les règlements de la pratique de soccer" };
  it("un envoi groupé d'un inconnu est hors clientèle, même s'il parle de soccer", () => {
    expect(scopeOf({ ...base, kind: "inconnu", addressing: "cachee" }).status).toBe("ignore");
  });
  it("un parent inconnu qui demande pour sa fille est un prospect", () => {
    expect(scopeOf({ ...base, kind: "inconnu", addressing: "direct", fresh: "Bonjour, ma fille de 9 ans aimerait faire un essai" }).kind).toBe("prospect");
  });
  it("info@ en copie seulement, ou un message de l'équipe : rien à répondre", () => {
    expect(scopeOf({ ...base, kind: "famille", addressing: "copie" }).status).toBe("sans_reponse");
    expect(scopeOf({ ...base, kind: "educateur", addressing: "direct", internal: true }).status).toBe("sans_reponse");
  });
  it("un inconnu qui répond à notre courriel est gardé", () => {
    expect(scopeOf({ ...base, kind: "inconnu", addressing: "direct", weWrote: true }).status).toBe("nouveau");
    expect(addressingOf(["a@x.com"], ["INFO@newvalkyria.com"], ["info@newvalkyria.com"])).toBe("copie");
  });
  it("une réaction Gmail est un simple merci", () => {
    expect(isPlainThanks("👍 Mav O reacted via Gmail <https://www.google.com/gmail/about/>")).toBe(true);
    expect(isPlainThanks("☺️👍")).toBe(true);
  });
});

describe("dates à l'heure de Montréal", () => {
  it("un envoi à 3 h 30 UTC le 17 reste le 16 décembre au soir", async () => {
    const { localDay, localClock } = await import("@/lib/academy-knowledge");
    expect(localDay("2026-12-17T03:30:04Z")).toBe("2026-12-16");
    expect(localClock("2026-12-17T03:30:04Z")).toBe("22:30");
  });
});

describe("adresses de l'équipe", () => {
  it("la gérante, de ses deux adresses", async () => {
    const { isTeamAddress } = await import("@/lib/inbox-agent");
    expect(isTeamAddress("christinedurand.2@hotmail.com")).toBe(true);
    expect(isTeamAddress(" Cricri_5000@hotmail.com ")).toBe(true);
    expect(isTeamAddress("parent@gmail.com")).toBe(false);
  });
});

describe("marquer lu après une réponse", () => {
  it("Message-ID sans chevrons pour la recherche Gmail", async () => {
    const { bareMessageId } = await import("@/lib/inbox-mark-read");
    expect(bareMessageId(" <CAE_jh1+x@mail.gmail.com> ")).toBe("CAE_jh1+x@mail.gmail.com");
    expect(bareMessageId("abc@x")).toBe("abc@x");
    expect(bareMessageId(null)).toBe("");
  });
});

describe("thèmes, délai et qui répond seul (JP, 18 déc. 2026)", () => {
  it("range par type", async () => {
    const { themeOf } = await import("@/lib/inbox-agent");
    expect(themeOf({ kind: "famille", subject: "Accès vidéos", fresh: "Je ne vois pas les matchs de ma fille dans mon compte" })).toBe("technique");
    expect(themeOf({ kind: "famille", subject: "Absence", fresh: "Léa est malade, elle ne sera pas là jeudi" })).toBe("absences");
    expect(themeOf({ kind: "famille", subject: "Reçu", fresh: "Où trouver le reçu fiscal ?" })).toBe("paiement");
    expect(themeOf({ kind: "educateur", subject: "Paie", fresh: "Mes heures" })).toBe("educateurs");
    expect(themeOf({ kind: "partenaire", subject: "Match", fresh: "Bonjour", partnerKind: "club" })).toBe("matchs");
    expect(themeOf({ kind: "inconnu", status: "ignore", subject: "Offre", fresh: "Nos services" })).toBe("fournisseurs");
  });
  it("répond 2 minutes après, tout de suite si la conversation est en cours", async () => {
    const { replyDueAt } = await import("@/lib/inbox-agent");
    const at = "2026-12-18T15:00:00Z";
    expect(replyDueAt(at, null)).toBe(Date.parse(at) + 120_000);
    expect(replyDueAt(at, "2026-12-18T14:50:00Z")).toBe(Date.parse(at));
    expect(replyDueAt(at, "2026-12-18T12:00:00Z")).toBe(Date.parse(at) + 120_000);
  });
  it("seuls la sécurité, l'annulation et une décision d'argent restent à JP", async () => {
    const { jpOnlyTopic } = await import("@/lib/inbox-agent");
    expect(jpOnlyTopic("Plainte", "Je suis déçue de la pratique")).toBeNull();
    expect(jpOnlyTopic("Reçu", "Où est mon reçu de paiement ?")).toBeNull();
    expect(jpOnlyTopic("Malade", "Elle a de la fièvre")).toBeNull();
    expect(jpOnlyTopic("Remboursement", "Je voudrais être remboursée")?.category).toBe("argent");
    expect(jpOnlyTopic("Paiement", "J'ai été prélevé deux fois")?.category).toBe("argent");
    expect(jpOnlyTopic(null, "On veut retirer notre fille de l'académie")?.category).toBe("annulation");
    expect(jpOnlyTopic(null, "Ma fille se fait intimider")?.category).toBe("securite");
  });
  it("un partenaire n'est jamais envoyé seul", async () => {
    const { finalStatus } = await import("@/lib/inbox-agent");
    const check = { answersQuestion: true, allFactsSupported: true, unsupported: [], verdict: "ok" as const, notes: "", guard: [], by: "t" };
    expect(finalStatus({ route: "information", certain: true, check, autoSend: true, senderKind: "partenaire" }).status).toBe("a_approuver");
    expect(finalStatus({ route: "information", certain: true, check, autoSend: true, senderKind: "famille" }).status).toBe("pret");
  });
  it("un montant inventé est refusé", async () => {
    const { guardDraft } = await import("@/lib/inbox-agent");
    const body = "Bonjour,\n\nLe prochain versement de 120 $ sera prélevé le 1er janvier.\n\nL'équipe New Valkyria";
    expect(guardDraft({ body, route: "information", sources: ["versement le 1er janvier"] }).join(" ")).toMatch(/120 \$/);
    expect(guardDraft({ body, route: "information", sources: ["versement de 120,00 $ le 1er janvier"] })).toEqual([]);
  });
});

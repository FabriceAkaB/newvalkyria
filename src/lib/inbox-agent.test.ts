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
  it("de 5 h à minuit à Montréal", () => {
    expect(sendWindowOpen(new Date("2026-12-16T10:00:00Z"))).toBe(true); // 5 h
    expect(sendWindowOpen(new Date("2026-12-17T04:59:00Z"))).toBe(true); // 23 h 59
    expect(sendWindowOpen(new Date("2026-12-17T05:00:00Z"))).toBe(false); // minuit
    expect(sendWindowOpen(new Date("2026-12-16T09:59:00Z"))).toBe(false); // 4 h 59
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
  it("5 minutes, puis 3, puis tout de suite ; 2 à 3 minutes si la réponse est longue", async () => {
    const { replyDueAt, replyRound } = await import("@/lib/inbox-agent");
    const at = "2026-12-18T15:00:00Z";
    const after = (round: number, words: number) => (replyDueAt({ receivedAt: at, round, words }) - Date.parse(at)) / 60_000;
    expect([after(0, 20), after(1, 20), after(2, 20), after(7, 20)]).toEqual([5, 3, 0, 0]);
    expect([after(2, 60), after(2, 150), after(0, 150)]).toEqual([2, 3, 5]);
    const min = 60_000;
    expect(replyRound(100 * min, [100 * min], [10 * min])).toBe(0); // notre annonce ne compte pas
    expect(replyRound(100 * min, [10 * min, 100 * min], [15 * min])).toBe(1);
    expect(replyRound(100 * min, [10 * min, 50 * min, 100 * min], [15 * min, 55 * min])).toBe(2);
    expect(replyRound(500 * min, [10 * min, 500 * min], [15 * min])).toBe(0); // conversation refroidie
  });
  it("un courriel de la nuit part tôt le matin, jamais avant 5 h", async () => {
    const { replyDueAt } = await import("@/lib/inbox-agent");
    for (const at of ["2026-12-18T07:30:00Z", "2026-12-18T04:58:00Z"]) {
      const due = replyDueAt({ receivedAt: at, round: 0, words: 20, seed: at });
      expect(due).toBeGreaterThanOrEqual(Date.parse("2026-12-18T10:05:00Z"));
      expect(due).toBeLessThanOrEqual(Date.parse("2026-12-18T10:26:00Z"));
    }
  });
  it("argent, confidentiel, annulation et sécurité : toujours les urgences de JP", async () => {
    const { jpOnlyTopic } = await import("@/lib/inbox-agent");
    const cat = (t: string) => jpOnlyTopic(null, t)?.category ?? null;
    for (const t of ["Je voudrais être remboursée", "J'ai été prélevé deux fois", "Où est mon reçu de paiement ?", "C'est combien, le prix pour l'été ?", "Quel est le salaire de l'entraîneur ?", "Elle est malade, est-ce que je peux avoir un crédit ?"]) expect(cat(t), t).toBe("argent");
    for (const t of ["Combien vous gagnez par année ?", "Quel est votre chiffre d'affaires ?", "Combien de familles avez-vous ?", "Quels sont vos projets pour 2028 ?", "Pouvez-vous me donner le numéro de la maman de Léa ?", "Je veux la liste des parents", "Comment entrer dans l'espace administrateur ?", "Est-ce que c'est un robot qui me répond ?"]) expect(cat(t), t).toBe("confidentiel");
    expect(cat("On veut retirer notre fille de l'académie")).toBe("annulation");
    expect(cat("Ma fille se fait intimider")).toBe("securite");
  });
  it("les petits problèmes de tous les jours passent", async () => {
    const { jpOnlyTopic } = await import("@/lib/inbox-agent");
    for (const t of ["J'ai oublié mon mot de passe", "Je ne vois pas les vidéos dans mon compte", "À quelle heure est la pratique lundi ?", "Elle a de la fièvre, elle sera absente", "Est-ce que l'essai est gratuit ?", "Quelle est l'adresse du gymnase ?", "Je suis déçue de la pratique", "Le questionnaire ne s'ouvre pas", "Où est le bulletin de ma fille ?", "Un imprévu a modifié nos plans, elle ne sera pas là samedi"]) expect(jpOnlyTopic(null, t), t).toBeNull();
  });
  it("aucun montant, coordonnée, lien admin ni autre enfant dans une réponse qui part seule", async () => {
    const { guardDraft, otherChildrenIn } = await import("@/lib/inbox-agent");
    const g = (x: string) => guardDraft({ body: `Bonjour,\n\n${x}\n\nL'équipe New Valkyria`, route: "information", sources: [x], from: "moi@x.com" }).join(" ");
    expect(g("Le prochain versement de 120 $ est prévu bientôt pour vous.")).toMatch(/Réservé à JP/);
    expect(g("Vous pouvez écrire à sa mère à autre@x.com sans problème.")).toMatch(/adresse courriel/);
    expect(g("Vous pouvez la joindre au 450 555-1234 en tout temps.")).toMatch(/téléphone/);
    expect(g("Tout est ici : https://www.newvalkyria.com/admin/revenus")).toMatch(/administrateur/);
    expect(g("Le lien a été envoyé à moi@x.com, regardez vos courriels.")).toBe("");
    expect(otherChildrenIn("Léa Roy joue lundi avec Mia Côté.", ["Inscription de Léa Roy"], ["Léa Roy", "Mia Côté"])).toEqual(["Mia Côté"]);
  });
  it("la boîte de contexte ne laisse jamais passer l'argent ni l'interne", async () => {
    const { jpSection, shareableSections, knowledgeText, staticSections } = await import("@/lib/academy-knowledge");
    const { readKnowledgeEntries, reusableAnswer } = await import("@/lib/inbox-agent");
    const e = readKnowledgeEntries(JSON.stringify([{ id: "1", title: "Quoi apporter", answer: "Une bouteille d'eau." }, { id: "2", title: "Prix", answer: "La saison coûte 900 $.", state: "actif" }, { id: "3", title: "Note", answer: "Pour nous.", state: "interne" }, { id: "4", title: "Hôtel", answer: "À venir.", state: "propose" }]));
    expect(e.map((x) => x.state)).toEqual(["actif", "interne", "interne", "propose"]);
    expect(jpSection(e)?.text).toBe("Quoi apporter\nUne bouteille d'eau.");
    const text = knowledgeText(shareableSections(staticSections()));
    expect(text).not.toMatch(/rembours|\d ?\$/i);
    expect(text).toContain("/compte/mot-de-passe-oublie");
    expect(text).toContain("essai gratuit");
    expect(text).toContain("Aucune fille dans le compte");
    expect(reusableAnswer("Bonjour Julie,\n\nOui, au gymnase.\n\nL'équipe New Valkyria")).toBe("Oui, au gymnase.");
  });
  it("un partenaire n'est jamais envoyé seul", async () => {
    const { finalStatus } = await import("@/lib/inbox-agent");
    const check = { answersQuestion: true, allFactsSupported: true, unsupported: [], verdict: "ok" as const, notes: "", guard: [], by: "t" };
    expect(finalStatus({ route: "information", certain: true, check, autoSend: true, senderKind: "partenaire" }).status).toBe("a_approuver");
    expect(finalStatus({ route: "information", certain: true, check, autoSend: true, senderKind: "famille" }).status).toBe("pret");
  });
});

/** Le bulletin s'ouvre après le sondage de satisfaction (Mandalart P4.8.18 et P3.8.19, JP 25 nov. 2026 ;
 *  docs/strategie/machine-acquisition-90-jours.md, sections 5 et 7). Le parent clique sur le bulletin de sa fille,
 *  répond d'abord à un sondage de 2 minutes, puis le bulletin s'ouvre. À 9 ou 10 sur 10, un bouton « Laisser cet avis
 *  sur Google » copie son texte et ouvre la fenêtre d'avis de la fiche : c'est le parent qui publie (règle de Google),
 *  et aucune récompense n'est jamais liée à un avis Google.
 *
 *  Les réponses vont dans Voix des familles : un vrai sondage (`surveys`, type « bulletin ») par saison et par bulletin,
 *  une invitation par parent (`survey_invites`), ses réponses dans `survey_responses` (note de recommandation, familles
 *  à rappeler sous 7, courriel d'avis Google programmé, comme tous les sondages).
 *
 *  LES QUESTIONS : `GATE_QUESTIONS` ci-dessous sert seulement à créer le sondage la première fois. Ensuite JP les modifie
 *  dans l'admin (Voix des familles → le sondage du bulletin → Modifier le sondage), tant qu'aucun parent n'a répondu.
 *  Règles pures, testées (bulletin-gate.test.ts) ; base : bulletin-gate-repo.ts. */

import type { BulletinPeriod } from "@/lib/bulletin-report";
import type { SurveyQuestion } from "@/lib/surveys-repo";

/** Les repères des questions dont le site se sert (garder ces id si JP réécrit le texte). */
export const GATE_IDS = { recommend: "recommandation", loves: "changement", sentence: "phrase", sentenceOk: "phrase_accord", referral: "parrainage_ete" } as const;

export const GATE_PROJECTS = ["Camp de jour d'été", "Valkyria Été", "Tournois", "Valkyria Lab", "Voyage 2028"];

/** Le sondage avant le bulletin (JP, 16 déc. 2026) : la satisfaction (terrain, organisation des ateliers, administratif),
 *  les vraies douleurs des familles dans leurs mots (pour le marketing et les pubs, à la manière d'Alex Hormozi : le
 *  problème de départ, ce qui a fait hésiter, ce qui a changé, le résultat rêvé, ce qui déçoit), l'été 2027 (une pratique
 *  par semaine : lundi Rosemère, mardi Saint-Jérôme ou dimanche matin Rosemère), le parrainage d'été (`docs/strategie/offre-parrainage-ete-2027.md`) et le portrait de la
 *  famille. Aucune question pour se faire mousser. La demande de rencontre n'est plus ici : elle est en haut et en bas
 *  du bulletin (`BulletinMeetingCard`). */
export const GATE_QUESTIONS: SurveyQuestion[] = [
  { id: GATE_IDS.recommend, type: "note10", role: "recommandation", required: true, label: "Sur 10, recommanderiez-vous New Valkyria à une autre famille ?", help: "0 = pas du tout, 10 = sans hésiter" },
  { id: "sat_terrain", type: "echelle5", required: true, label: "Votre satisfaction sur le terrain : la qualité de l'entraînement (exercices, technique, encadrement des éducateurs)." },
  { id: "sat_organisation", type: "echelle5", required: true, label: "Votre satisfaction sur l'organisation des ateliers : horaires, début et fin à l'heure, déroulement, communication avant les pratiques." },
  { id: "sat_admin", type: "echelle5", required: true, label: "Votre satisfaction sur l'administratif : inscription, paiements, courriels, rapidité de nos réponses." },
  { id: "decu", type: "texte", label: "Soyez franc : qu'est-ce qui vous a déçu ou agacé jusqu'ici, même un petit détail ?", help: "C'est la réponse qui nous aide le plus à nous améliorer." },
  { id: "sans_nous", type: "choix", label: "Si votre fille ne pouvait plus venir à New Valkyria, comment vous sentiriez-vous ?", options: ["Très déçu", "Un peu déçu", "Pas vraiment déçu"] },
  { id: "probleme", type: "texte", label: "Avant de l'inscrire chez nous, qu'est-ce qui n'allait pas ou vous inquiétait pour elle (au soccer ou ailleurs) ?", help: "Avec vos mots, comme vous l'expliqueriez à une amie." },
  {
    id: "hesitation",
    type: "choix_multiple",
    label: "Qu'est-ce qui vous a fait hésiter avant de l'inscrire ?",
    options: ["Le prix", "La distance ou le trajet", "L'horaire", "Pas sûr que ce soit son niveau", "Elle ne connaissait personne", "On ne connaissait pas l'académie", "Rien, c'était une évidence"]
  },
  { id: GATE_IDS.loves, type: "texte", label: "Qu'est-ce qui a changé chez votre fille depuis qu'elle est avec nous, sur le terrain ou en dehors ?", help: "Si rien n'a encore changé, dites-le-nous aussi." },
  { id: "reve", type: "texte", label: "Dans un an, qu'aimeriez-vous voir chez votre fille ?" },
  { id: "ameliorer", type: "texte", label: "À notre place, quelle est la première chose que vous changeriez ?" },
  { id: "retour", type: "choix", required: true, label: "Comptez-vous la réinscrire à la prochaine saison ?", help: "Votre réponse nous aide à garder sa place et à préparer les groupes.", options: ["Oui", "Peut-être", "Non"] },
  { id: "retour_pourquoi", type: "texte", label: "Pourquoi ? (facultatif)" },
  {
    id: "ete_plage",
    type: "choix_multiple",
    label: "Cet été, nous offrirons une pratique par semaine. Laquelle conviendrait à votre fille ?",
    help: "Plusieurs choix possibles.",
    options: ["Le lundi à Rosemère", "Le mardi à Saint-Jérôme", "Le dimanche matin à Rosemère (comme l'été passé)", "Aucune de ces options"]
  },
  {
    id: "ete_frein",
    type: "choix_multiple",
    label: "Qu'est-ce qui pourrait l'empêcher de venir cet été ?",
    options: ["Les vacances ou le chalet", "Un camp de jour ailleurs", "Elle joue dans un club l'été", "Le prix", "Le trajet", "Rien, elle sera là"]
  },
  { id: "projets", type: "choix_multiple", label: "Quels autres projets l'intéressent ?", options: GATE_PROJECTS },
  // Portrait de la famille (JP, 10 déc. 2026) : demandé ici, aux familles membres, jamais dans les formulaires d'inscription.
  { id: "famille_enfants", type: "choix", label: "Combien d'enfants avez-vous ?", help: "Pour préparer des activités pour toute la famille.", options: ["1", "2", "3", "4", "5 et plus"] },
  { id: "famille_soccer", type: "choix", label: "Combien jouent au soccer (chez nous ou ailleurs) ?", options: ["1", "2", "3", "4", "5 et plus"] },
  {
    id: GATE_IDS.referral,
    type: "oui_non",
    label:
      "Cet été, invitez une amie : si elle s'inscrit, elle a 25 % de rabais sur sa saison, et vous aussi sur la vôtre. Une 2e amie s'inscrit ? Elle a aussi 25 %, et vous recevez 25 % sur votre prochaine inscription. Quelqu'un vous vient-il en tête ?",
    help: "Une amie, un frère, une sœur, une connaissance, à n'importe lequel de nos programmes. Maximum 2 personnes. Si oui, nous vous enverrons votre lien de parrainage."
  },
  { id: GATE_IDS.sentence, type: "texte", label: "En une phrase, que diriez-vous à un parent qui hésite ?", help: "Votre phrase devient votre avis Facebook ou Google en un clic : elle est copiée et la page s'ouvre, c'est vous qui publiez." },
  { id: GATE_IDS.sentenceOk, type: "oui_non", label: "Pouvons-nous citer cette phrase (avec votre prénom seulement) ?" }
];

export const gateTitle = (period: BulletinPeriod, seasonLabel: string) =>
  `Avant le bulletin ${period === "mi-saison" ? "de mi-saison" : "de fin de saison"} (${seasonLabel})`;

export const GATE_INTRO =
  "Avant d'ouvrir le bulletin de votre fille, 4 minutes pour nous dire franchement comment ça se passe, le bon comme le moins bon. Chaque réponse est lue par l'équipe et sert à améliorer la suite.";

/** La clé du sondage d'une saison et d'un bulletin (app_settings « sondage_bulletin »). */
export const gateKey = (seasonId: string, period: BulletinPeriod) => `${seasonId}:${period}`;

/** Le parent doit-il d'abord répondre ? Seulement pour un bulletin remis, tant que le sondage n'est pas fermé par JP
 *  et que ce parent n'a pas répondu. Un sondage fermé ou introuvable n'empêche jamais de voir le bulletin. */
export function needsGate(input: { released: boolean; surveyStatus: string | null; respondedAt: string | null }): boolean {
  return input.released && !!input.surveyStatus && input.surveyStatus !== "ferme" && !input.respondedAt;
}

export const isGoogleReviewUrl = (url: string | null | undefined): url is string => !!url && /^https:\/\/\S+$/.test(url.trim());

/** Le bouton d'avis (Google ou Facebook) : à chaque parent qui a répondu, quelle que soit sa note (JP, 15 déc. 2026 :
 *  « beaucoup d'avis, bons comme mauvais » ; Google interdit de ne le demander qu'aux familles contentes), seulement quand
 *  le lien est enregistré. `_score` est gardé pour les appels existants. */
export function showGoogleButton(_score: number | null | undefined, url: string | null | undefined): boolean {
  return isGoogleReviewUrl(url);
}

/** Le texte copié pour Google : la phrase pour un parent qui hésite, sinon ce qui a changé chez sa fille (ou, dans les
 *  premières réponses, ce qu'elle aime le plus). */
export function reviewDraft(answers: Record<string, unknown> | null | undefined): string {
  const pick = (id: string) => (typeof answers?.[id] === "string" ? String(answers[id]).trim().replace(/\s+/g, " ") : "");
  return (pick(GATE_IDS.sentence) || pick(GATE_IDS.loves) || pick("aime")).slice(0, 3000);
}

/** Comptes qui voient les bulletins avant leur date de remise (tests, démonstration) : app_settings
 *  « bulletin_apercu_courriels », une liste de courriels. Les familles, elles, attendent la date de remise. */
export function hasEarlyAccess(email: string | null | undefined, list: unknown): boolean {
  const e = String(email ?? "").trim().toLowerCase();
  if (!e || !Array.isArray(list)) return false;
  return list.some((x) => typeof x === "string" && x.trim().toLowerCase() === e);
}

/** Demande de rencontre, en haut et en bas du bulletin (JP, 16 déc. 2026 ; d'abord à la fin du sondage, 15 déc.) (JP, 15 déc. 2026 : « au retour on callera un rendez-vous
 *  avec les parents pour en discuter ») : une tâche de JP par parent et par bulletin, à faire au retour des Fêtes. */
export const meetingRef = (period: string, email: string) => `rencontre:${period}:${email.trim().toLowerCase()}`;
export function meetingDue(today: string): string {
  const back = "2027-01-05";
  if (today < back) return back;
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 2);
  return d.toISOString().slice(0, 10);
}
export function meetingTask(input: { period: string; girls: string[]; parentName: string | null; email: string; note: string | null; today: string }) {
  const girls = input.girls.length ? input.girls.join(" et ") : "sa fille";
  const label = input.period === "fin-saison" ? "bulletin de fin de saison" : "bulletin de mi-saison";
  return {
    ref: meetingRef(input.period, input.email),
    title: `Rencontre demandée par la famille de ${girls} (${label})`,
    details: [
      `Parent : ${input.parentName || "—"} · ${input.email}`,
      input.note ? `Ce dont le parent veut parler : « ${input.note} »` : "Le parent n'a pas précisé le sujet.",
      "À faire : appeler la famille pour lui donner une date (au retour des Fêtes, ou pendant une pratique où on la rencontre)."
    ].join("\n"),
    due: meetingDue(input.today)
  };
}

/** Parrainage d'été (JP, 16 déc. 2026) : un « Oui » au sondage = une tâche de JP pour envoyer le lien de parrainage. */
export const referralRef = (email: string) => `parrainage-ete:${email.trim().toLowerCase()}`;
export function referralTask(input: { girls: string[]; parentName: string | null; email: string; today: string }) {
  const girls = input.girls.length ? input.girls.join(" et ") : "sa fille";
  return {
    ref: referralRef(input.email),
    title: `Parrainage d'été : la famille de ${girls} a quelqu'un en tête`,
    details: [
      `Parent : ${input.parentName || "—"} · ${input.email}`,
      "Au sondage du bulletin, ce parent a répondu « Oui » : il pense à quelqu'un (amie, frère, sœur, connaissance) pour l'été.",
      "Offre (docs/strategie/offre-parrainage-ete-2027.md) : 1re personne inscrite = 25 % pour elle et 25 % sur la saison d'été de cette famille ; 2e personne = 25 % pour elle et 25 % sur la prochaine inscription de cette famille (crédit plafonné à 150 $). Maximum 2.",
      "À faire : lui envoyer son lien de parrainage et noter le contact dans Relances."
    ].join("\n"),
    due: meetingDue(input.today)
  };
}

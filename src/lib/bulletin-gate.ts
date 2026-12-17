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
export const GATE_IDS = { recommend: "recommandation", loves: "changement", sentence: "phrase", sentenceOk: "phrase_accord", referral: "parrainage_ete", share: "avis_partage" } as const;

/** Qui peut lire l'avis du parent (JP, 16 déc. 2026, Facebook seulement, pas Google : l'avis en quelques mots est obligatoire, le parent choisit librement
 *  où il peut paraître). */
export const SHARE_OPTIONS = {
  equipe: "Seulement l'équipe New Valkyria",
  site: "Aussi sur le site de New Valkyria, avec mon prénom seulement",
  reseaux: "Sur le site, et je le publierai moi-même sur Facebook"
} as const;
export type ShareChoice = keyof typeof SHARE_OPTIONS;

/** Le choix du parent ; null pour une réponse d'avant la question (on garde alors l'ancien bouton d'avis). */
export function shareChoice(answers: Record<string, unknown> | null | undefined): ShareChoice | null {
  const v = answers?.[GATE_IDS.share];
  const hit = (Object.keys(SHARE_OPTIONS) as ShareChoice[]).find((k) => SHARE_OPTIONS[k] === v);
  return hit ?? null;
}

/** Le prénom seul (« Mylène Labelle » → « Mylène ») : jamais le nom de famille ni celui de l'enfant sur le site. */
export function firstNameOnly(fullName: string | null | undefined): string | null {
  const f = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : null;
}

export const GATE_PROJECTS = ["Camp de jour d'été", "Valkyria Été", "Tournois", "Valkyria Lab", "Voyage 2028"];

/** Le sondage avant le bulletin (JP, 16 déc. 2026, 12 questions comme l'ancien : « pas autant de questions », + qui peut lire l'avis) : la
 *  satisfaction (terrain, organisation des ateliers, administratif), les vraies douleurs des familles dans leurs mots
 *  (pour le marketing et les pubs, à la manière d'Alex Hormozi : avant / après, ce qui déçoit), l'été 2027 (une pratique
 *  par semaine : lundi Rosemère, mardi Saint-Jérôme ou dimanche matin Rosemère), le parrainage d'été (`docs/strategie/offre-parrainage-ete-2027.md`) et le portrait de la
 *  famille. Aucune question pour se faire mousser. La demande de rencontre n'est plus ici : elle est en haut et en bas
 *  du bulletin (`BulletinMeetingCard`). */
/** Les plages de l'été 2027 proposées dans le sondage (JP, 16 déc. 2026). */
export const ETE_PLAGES = {
  lundi: "Le lundi à Rosemère, de 18 h à 20 h 55",
  mardi: "Le mardi à Saint-Jérôme, de 18 h à 20 h 55",
  dimanche: "Le dimanche matin à Rosemère, de 9 h à 12 h (comme l'été passé)"
} as const;

export const GATE_QUESTIONS: SurveyQuestion[] = [
  { id: GATE_IDS.recommend, type: "note10", role: "recommandation", required: true, label: "Sur 10, recommanderiez-vous New Valkyria à une autre famille ?", help: "0 = pas du tout, 10 = sans hésiter" },
  { id: "sat_terrain", type: "echelle5", required: true, label: "Votre satisfaction sur le terrain : la qualité de l'entraînement (exercices, technique, encadrement des éducateurs)." },
  { id: "sat_organisation", type: "echelle5", required: true, label: "Votre satisfaction sur l'organisation des ateliers : horaires, début et fin à l'heure, déroulement, communication avant les pratiques." },
  { id: "sat_admin", type: "echelle5", required: true, label: "Votre satisfaction sur l'administratif : inscription, paiements, courriels, rapidité de nos réponses." },
  { id: GATE_IDS.loves, type: "texte", label: "Avant de l'inscrire chez nous, qu'est-ce qui n'allait pas ou vous inquiétait pour elle ? Et qu'est-ce qui a changé depuis ?", help: "Avec vos mots, comme vous l'expliqueriez à une amie. Si rien n'a encore changé, dites-le-nous aussi." },
  { id: "ameliorer", type: "texte", label: "Soyez franc : qu'est-ce qui vous a déçu, ou que changeriez-vous en premier à notre place ?", help: "C'est la réponse qui nous aide le plus à nous améliorer." },
  { id: "retour", type: "choix", required: true, label: "Comptez-vous la réinscrire à la prochaine saison ?", help: "Votre réponse nous aide à garder sa place et à préparer les groupes.", options: ["Oui", "Peut-être", "Non"] },
  {
    id: "ete_plage",
    type: "choix_multiple",
    label: "Cet été, nous offrirons une pratique par semaine. Laquelle conviendrait à votre fille ?",
    help: "Plusieurs choix possibles.",
    options: [ETE_PLAGES.lundi, ETE_PLAGES.mardi, ETE_PLAGES.dimanche, "Aucune de ces options"]
  },
  // Portrait de la famille (JP, 10 déc. 2026) : demandé ici, aux familles membres, jamais dans les formulaires d'inscription.
  { id: "famille_enfants", type: "choix", label: "Combien d'enfants avez-vous ?", options: ["1", "2", "3", "4", "5 et plus"] },
  { id: "famille_soccer", type: "choix", label: "Combien jouent au soccer (chez nous ou ailleurs) ?", options: ["1", "2", "3", "4", "5 et plus"] },
  {
    id: GATE_IDS.referral,
    type: "oui_non",
    label:
      "Cet été, invitez une amie : si elle s'inscrit, elle a 25 % de rabais sur sa saison, et vous aussi sur la vôtre. Une 2e amie s'inscrit ? Elle a aussi 25 %, et vous recevez 25 % sur votre prochaine inscription. Quelqu'un vous vient-il en tête ?",
    help: "Une amie, un frère, une sœur, une connaissance, à n'importe lequel de nos programmes. Maximum 2 personnes. Si oui, nous vous enverrons votre lien de parrainage."
  },
  { id: GATE_IDS.sentence, type: "texte", required: true, label: "En quelques mots, votre avis sur New Valkyria.", help: "Comme vous le diriez à un parent qui hésite. À la question suivante, vous choisissez qui peut le lire." },
  {
    id: GATE_IDS.share,
    type: "choix",
    required: true,
    label: "Qui peut lire votre avis ?",
    help: "Vous êtes libre : l'équipe le lit dans tous les cas. Sur le site, nous le relisons d'abord et n'affichons que votre prénom, jamais celui de votre enfant.",
    options: [SHARE_OPTIONS.equipe, SHARE_OPTIONS.site, SHARE_OPTIONS.reseaux]
  }
];

export const gateTitle = (period: BulletinPeriod, seasonLabel: string) =>
  `Avant le bulletin ${period === "mi-saison" ? "de mi-saison" : "de fin de saison"} (${seasonLabel})`;

export const GATE_INTRO =
  "Avant d'ouvrir le bulletin de votre fille, 3 minutes pour nous dire franchement comment ça se passe, le bon comme le moins bon. Chaque réponse est lue par l'équipe et sert à améliorer la suite.";

/** La clé du sondage d'une saison et d'un bulletin (app_settings « sondage_bulletin »). */
export const gateKey = (seasonId: string, period: BulletinPeriod) => `${seasonId}:${period}`;

/** Le parent doit-il d'abord répondre ? Seulement pour un bulletin remis, tant que le sondage n'est pas fermé par JP
 *  et que ce parent n'a pas répondu. Un sondage fermé ou introuvable n'empêche jamais de voir le bulletin. */
export function needsGate(input: { released: boolean; surveyStatus: string | null; respondedAt: string | null }): boolean {
  return input.released && !!input.surveyStatus && input.surveyStatus !== "ferme" && !input.respondedAt;
}

/** Tant que le sondage n'est pas répondu, tout l'espace famille est fermé (JP, 16 déc. 2026 : « personne ne voit les
 *  matchs ni le reste de son espace ») : seules la page du sondage (Progression), l'aide, le compte et la connexion restent. */
export const GATE_OPEN_PATHS = ["/compte", "/compte/progression", "/compte/aide", "/compte/reglages", "/compte/mot-de-passe", "/compte/mot-de-passe-oublie"];
export function gateAllowsPath(path: string | null | undefined): boolean {
  const p = (path ?? "").split("?")[0].replace(/\/+$/, "") || "/";
  if (!p.startsWith("/compte")) return true;
  return GATE_OPEN_PATHS.some((o) => p === o || (o !== "/compte" && p.startsWith(`${o}/`)));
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

/** Parrainage d'été (JP, 16 déc. 2026) : un « Oui » au sondage = une tâche de JP pour envoyer le lien de parrainage.
 *  Pas avant l'ouverture des inscriptions de l'été (février 2027) : avant, la famille ne peut rien acheter. */
export const SUMMER_SALES_OPEN = "2027-02-01";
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
    due: [meetingDue(input.today), SUMMER_SALES_OPEN].sort()[1]
  };
}

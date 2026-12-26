/** Les pages cachées du site (JP, 21 déc. 2026 : « une section qui me montre le design de mes pages cachées ») : celles
 *  qu'aucun menu ne montre et que Google ne lit pas. On y arrive seulement par un lien reçu.
 *  Une nouvelle page cachée s'ajoute ici : le test vérifie que chaque page de (contrat) et de (prive) y est.
 *  Règles pures ; les liens d'exemple sont trouvés par hidden-pages-repo.ts. */

export type HiddenGroup = "vendre" | "famille" | "clubs" | "equipe";
export const HIDDEN_GROUPS: { key: HiddenGroup; title: string; hint: string }[] = [
  { key: "vendre", title: "Programmes et offres", hint: "Ce qu'une famille voit avant de payer." },
  { key: "famille", title: "Liens personnels des familles", hint: "Une seule famille reçoit chaque lien." },
  { key: "clubs", title: "Clubs et partenaires", hint: "Pour les autres académies et les commanditaires." },
  { key: "equipe", title: "Équipe et arbitres", hint: "Contrats, tâches, arbitres et borne." }
];

export interface HiddenPageDef {
  key: string;
  group: HiddenGroup;
  title: string;
  /** Qui reçoit ce lien, en une phrase. */
  who: string;
  /** Fichier de la page, relatif à src/app (pour le test qui garde la liste complète). */
  file: string;
  /** Adresse toujours pareille. Sinon, un vrai exemple est cherché en base. */
  path?: string;
  /** Pourquoi il n'y a pas d'image quand aucun exemple n'existe. */
  empty?: string;
}

const C = "(contrat)";
const P = "(prive)";
export const HIDDEN_PAGES: HiddenPageDef[] = [
  { key: "programme-prive", group: "vendre", title: "Programme privé", who: "Les familles à qui on envoie un programme de garçons ou un solo.", file: `${P}/prive/[slug]`, empty: "Aucun programme privé publié." },
  { key: "sac-noel", group: "vendre", title: "Offre du sac de Noël", who: "Les familles qui ont reçu l'offre de Noël.", file: `${P}/prive/sac-noel`, path: "/prive/sac-noel" },
  { key: "offre", group: "vendre", title: "Offre personnelle", who: "Une famille après un essai ou une liste d'attente.", file: `${C}/offre/[token]`, empty: "Aucune offre créée." },
  { key: "completer", group: "vendre", title: "Compléter une inscription", who: "Une famille qui a payé mais dont la fiche manque.", file: `${P}/prive/completer/[token]`, empty: "Aucune fiche à compléter." },
  { key: "versement", group: "vendre", title: "Payer un versement", who: "Une famille dont la carte a été refusée.", file: `${C}/paiement/versement/[source]/[id]`, empty: "Aucun versement refusé en ce moment." },
  { key: "essai", group: "famille", title: "Confirmer un essai", who: "Le parent d'une fille à l'essai.", file: `${C}/essai/[token]`, empty: "Aucun essai avec un lien." },
  { key: "sondage", group: "famille", title: "Sondage", who: "Chaque famille, avec son propre lien.", file: `${C}/sondage/[token]`, empty: "Aucun sondage déjà ouvert." },
  { key: "invitation", group: "famille", title: "Invitation à l'avancé", who: "Une famille de l'intermédiaire quand une place se libère.", file: `${C}/invitation/[token]`, empty: "Aucune invitation envoyée." },
  { key: "remise", group: "famille", title: "Récupérer une commande", who: "Une famille qui a acheté à la boutique.", file: `${C}/remise/[token]`, empty: "Aucune commande avec un lien." },
  { key: "fete", group: "famille", title: "Choisir le jour de sa fête", who: "Le parent dont la fille a bientôt sa fête : avant, le jour même ou après.", file: `${C}/fete/[token]`, empty: "Aucun avis d'anniversaire envoyé." },
  { key: "photo", group: "famille", title: "Envoyer une photo", who: "Une famille dont la fille n'a pas de photo.", file: `${C}/photo/[token]`, empty: "Aucun lien photo créé." },
  { key: "lab", group: "famille", title: "Valkyria Lab", who: "Les familles abonnées aux routines à la maison.", file: `${C}/lab/[token]`, path: "/lab/apercu" },
  { key: "entrevue", group: "famille", title: "Choisir l'heure d'une entrevue", who: "Une famille invitée à une entrevue filmée.", file: `${C}/entrevue/[token]`, empty: "Aucune invitation à une entrevue." },
  { key: "matchs", group: "clubs", title: "Réserver un match", who: "Les clubs qu'on invite à jouer contre nous.", file: `${P}/prive/matchs`, path: "/prive/matchs" },
  { key: "partenaire-club", group: "clubs", title: "Programme filles clé en main", who: "Une académie voisine à qui on propose un partenariat.", file: `${C}/partenaire-club/[token]`, empty: "Aucune académie proposée." },
  { key: "jp", group: "vendre", title: "Ta page de liens (JP Coach)", who: "Les gens qui cliquent sur le lien de tes bios : un plan gratuit, puis le bon canal.", file: `(perso)/jp`, path: "/jp" },
  { key: "avec", group: "clubs", title: "Page d'une académie partenaire", who: "Les familles envoyées par une académie partenaire : coordonnées, puis essai gratuit.", file: `(partenaire)/avec/[code]`, empty: "Aucune académie n'a encore accepté : la page s'ouvre à ce moment-là." },
  { key: "tournoi", group: "clubs", title: "Suivre un tournoi", who: "Les parents et les équipes d'un tournoi qu'on organise. Fermée tant que tu ne l'ouvres pas.", file: `${C}/tournoi/[token]`, empty: "Aucun tournoi ouvert aux parents." },
  { key: "pointage", group: "clubs", title: "Pointage d'un tournoi", who: "Les parents bénévoles qui entrent les scores, la veille, le jour même et le lendemain.", file: `${C}/pointage/[token]`, empty: "Aucun tournoi créé." },
  { key: "partenariat", group: "clubs", title: "Offre de commandite", who: "Une entreprise à qui on propose un partenariat.", file: `${P}/partenariat/[token]`, empty: "Aucune offre de partenariat." },
  { key: "contrat", group: "equipe", title: "Contrat d'embauche", who: "Un éducateur qui signe son contrat.", file: `${C}/contrat/[token]`, empty: "Aucun contrat envoyé." },
  { key: "talent", group: "equipe", title: "Fiche d'un talent", who: "Une personne qui veut travailler avec nous, ou un membre de l'équipe.", file: `${C}/talent/[token]`, path: "/talent/nouveau" },
  { key: "tache", group: "equipe", title: "Tâche confiée", who: "La personne à qui tu confies une tâche.", file: `${C}/tache/[token]`, empty: "Aucune tâche confiée déjà ouverte." },
  { key: "borne", group: "equipe", title: "Borne de la pratique", who: "Les filles et les coachs, sur la tablette.", file: `${C}/borne/[activityId]`, empty: "Aucune pratique à montrer." },
  { key: "arbitres-inscription", group: "equipe", title: "Devenir arbitre", who: "Une personne qui veut arbitrer nos matchs.", file: `${C}/arbitres/inscription`, path: "/arbitres/inscription" },
  { key: "arbitres-matchs", group: "equipe", title: "Matchs à arbitrer", who: "Les arbitres qui cherchent un match.", file: `${C}/arbitres/matchs`, path: "/arbitres/matchs" },
  { key: "arbitre", group: "equipe", title: "Espace d'un arbitre", who: "Chaque arbitre, avec son propre lien.", file: `${C}/arbitres/[token]`, empty: "Aucun arbitre inscrit." },
  { key: "arbitre-match", group: "equipe", title: "Un match à arbitrer", who: "Un arbitre à qui on envoie un match précis.", file: `${C}/arbitres/match/[slotId]`, empty: "Aucun match à venir." },
  { key: "acces", group: "equipe", title: "Choisir son mot de passe", who: "Christine, quand tu lui envoies un lien.", file: `${C}/acces/[token]`, empty: "Le lien est secret et ne sert qu'une fois : pas d'aperçu." }
];

/** Pages de remerciement après un paiement : pas dans la galerie, elles n'existent qu'avec une vraie commande. */
export const HIDDEN_WITHOUT_PREVIEW = [`${P}/prive/[slug]/confirmation`, `${P}/prive/matchs/confirmation`];

export interface HiddenPage extends HiddenPageDef {
  /** Adresse relative au site, ou null quand il n'y a rien à montrer. */
  url: string | null;
}

/** Une adresse d'aperçu reste toujours sur notre site. */
export const safePreviewPath = (path: string | null | undefined): string | null => (path && /^\/(?![/\\])[\w\-./?=&%~]*$/.test(path) ? path : null);

/** Les problèmes nommés par les parents et les solutions possibles (JP, 18 déc. 2026). Tiré de la fiche permanente
 *  docs/strategie/voix-des-parents-irritants-et-solutions.md et du cahier de l'été 2027. JP coche, pour chaque idée,
 *  ce qu'on est prêts à faire : « On le fait » (et pour quand), « Plus tard » ou « Non ». Pur, sans base. */

export type SolutionAxis = "chose" | "perception" | "attente" | "avantage" | "controle" | "million";

export const AXIS_LABEL: Record<SolutionAxis, string> = {
  chose: "Changer la chose",
  perception: "Changer la perception",
  attente: "Changer l'attente",
  avantage: "En faire un avantage",
  controle: "Donner le contrôle au parent",
  million: "Si on était payés 1 M$"
};

export const AXIS_HELP: Record<SolutionAxis, string> = {
  chose: "La solution logique : on règle le problème lui-même.",
  perception: "Le problème pèse moins, comme l'horaire des trains affiché sur le quai.",
  attente: "On le dit avant, par écrit : ce n'est plus une surprise.",
  avantage: "La contrainte devient quelque chose qui se vend.",
  controle: "Le parent a un choix, une information ou un bouton.",
  million: "Ce qu'on ferait pour une famille qui paierait le prix fort. On garde surtout ce qui coûte peu à livrer : c'est ce qui rend l'offre irrésistible."
};

/** Ce que coûte une solution à l'académie, et si on le paie une fois (puis ça sert à l'infini) ou à chaque séance. */
export type Cost = "faible" | "moyen" | "eleve";
export type CostKind = "unique" | "recurrent";
export const COST_LABEL: Record<Cost, string> = { faible: "Coût faible", moyen: "Coût moyen", eleve: "Coût élevé" };
export const COST_KIND_LABEL: Record<CostKind, string> = { unique: "payé une fois, sert ensuite à l'infini", recurrent: "à payer chaque séance ou chaque saison" };

export interface CostInfo {
  cost: Cost;
  kind: CostKind;
  /** Valeur pour les parents, de 1 (un plus) à 3 (règle vraiment le problème). */
  value: 1 | 2 | 3;
  note?: string;
}

export interface Solution {
  id: string;
  axis: SolutionAxis;
  text: string;
  /** Déjà en place ou décidé par JP avant cette page. */
  already?: string;
  /** Pour une idée ajoutée par JP : son coût, s'il l'a donné. */
  costInfo?: CostInfo;
}

export interface Irritant {
  id: string;
  title: string;
  parents: number;
  words: string[];
  solutions: Solution[];
}

export const PARENT_IRRITANTS: Irritant[] = [
  {
    id: "groupes",
    title: "Le groupe avancé est trop gros, et le niveau y est inégal",
    parents: 5,
    words: ["le talent est dilué", "ça n'aide pas la chimie en match", "il faut être plus sélectif"],
    solutions: [
      { id: "groupes-12", axis: "chose", text: "12 filles au plus par groupe ; au-delà, on ouvre une 2e plage plutôt que de surcharger.", already: "Décidé le 16 déc. pour 2027-2028" },
      { id: "groupes-mauve-noir", axis: "chose", text: "L'avancé s'entraîne ensemble et se divise en deux groupes de 10 pour les matchs : Mauve et Noir, à tour de rôle.", already: "Décidé le 16 déc." },
      { id: "groupes-selection", axis: "chose", text: "Une sélection claire pour entrer en avancé : test de ball mastery filmé et évaluation ; montées et descentes à la mi-saison seulement." },
      { id: "groupes-eval-ete", axis: "chose", text: "Une évaluation filmée à la première séance de l'été pour placer chaque fille dans le bon groupe." },
      { id: "groupes-criteres", axis: "perception", text: "Montrer dans l'espace famille les critères du niveau suivant et où en est sa fille (« 3 critères sur 5 pour l'avancé »)." },
      { id: "groupes-ecrit", axis: "attente", text: "Écrire à l'inscription : « 12 filles au plus par plage ; au-delà, on ouvre une 2e plage »." },
      { id: "groupes-promesse", axis: "avantage", text: "« Groupes de 12 au maximum » comme promesse de vente, comme le ratio d'une école privée." },
      { id: "groupes-attente", axis: "avantage", text: "Une liste d'attente visible : un programme plein se vend mieux qu'un programme à moitié vide." },
      { id: "groupes-ball-mastery", axis: "chose", text: "Un ball mastery amélioré : chaque routine en 3 niveaux de difficulté, chaque fille travaille à son niveau dans le même exercice." },
      { id: "groupes-rencontre", axis: "controle", text: "Une rencontre de 10 minutes fille-parent-coach pour expliquer le niveau de sa fille.", already: "Déjà offerte sous le bulletin" },
      { id: "groupes-million", axis: "million", text: "Un plan de progression écrit pour chaque fille, revu avec la famille à chaque mi-saison." },
      { id: "groupes-mot", axis: "controle", text: "Jamais de changement de groupe sans un mot à la famille." }
    ]
  },
  {
    id: "tard",
    title: "Les pratiques finissent trop tard (jeudi à Prévost)",
    parents: 7,
    words: ["un peu tard pour une fille de 11 ans", "l'idéal serait 18 h"],
    solutions: [
      { id: "tard-vagues", axis: "chose", text: "L'été : deux vagues par soir, les plus jeunes de 18 h à 19 h 25, les plus vieilles de 19 h 30 à 20 h 55." },
      { id: "tard-falaises", axis: "chose", text: "Demander à l'École des Falaises une plage plus tôt (17 h 30 ou 18 h) pour 2027-2028 ; les plus jeunes dans la première." },
      { id: "tard-dimanche", axis: "chose", text: "Le dimanche matin comme plage des plus jeunes." },
      { id: "tard-pile", axis: "perception", text: "Finir à l'heure pile, et le dire (« fin à 20 h 30, garanti ») : une fin prévisible pèse moins qu'une fin tardive." },
      { id: "tard-fin-ecrite", axis: "attente", text: "Écrire l'heure de fin partout (page, offre, confirmation), pas seulement l'heure de début." },
      { id: "tard-vieilles", axis: "avantage", text: "Le soir tard devient la plage des plus vieilles (2013-2015), pour qui 20 h 30 n'est pas tard." },
      { id: "tard-choix", axis: "controle", text: "Demander l'heure préférée dans le formulaire ou le sondage, avant de louer les terrains et gymnases." },
      { id: "tard-million", axis: "million", text: "Chaque famille choisit son soir parmi plusieurs plages, et peut changer de soir en cours de saison." }
    ]
  },
  {
    id: "horaire",
    title: "Les changements d'horaire sont mal annoncés",
    parents: 5,
    words: ["difficile d'avoir les informations sur les changements", "le lieu et l'heure n'étaient pas les bons au début"],
    solutions: [
      { id: "horaire-fige", axis: "chose", text: "Lieu, heure de début et heure de fin de chaque groupe confirmés avant l'ouverture des inscriptions." },
      { id: "horaire-48h", axis: "chose", text: "Un seul canal officiel (courriel + MonClubSportif) et au moins 48 h d'avance, sauf urgence." },
      { id: "horaire-orage", axis: "chose", text: "L'été : une date de reprise déjà réservée en cas d'orage, annoncée dès le départ." },
      { id: "horaire-tableau", axis: "perception", text: "Le « tableau des départs » : l'horaire de la semaine en haut de l'espace famille, chaque changement en couleur." },
      { id: "horaire-normal", axis: "attente", text: "Dire en début de saison : « 2 ou 3 changements par saison sont normaux (gymnases des écoles), voici comment vous serez prévenus »." },
      { id: "horaire-raison", axis: "avantage", text: "Toujours donner la vraie raison d'un changement, en une phrase : la franchise devient une force." },
      { id: "horaire-texto", axis: "controle", text: "Un bouton « M'avertir par texto des changements »." },
      { id: "horaire-million", axis: "million", text: "Une réponse aux parents en moins d'une heure, 7 jours sur 7 (l'agent des courriels le fait déjà en partie)." }
    ]
  },
  {
    id: "matchs",
    title: "Pas assez de matchs pour l'intermédiaire",
    parents: 2,
    words: ["elles adorent jouer des matchs et se mesurer à d'autres équipes"],
    solutions: [
      { id: "matchs-futsal", axis: "chose", text: "Des matchs de futsal organisés par nous dans nos gymnases, contre nos autres villes puis les clubs du carnet." },
      { id: "matchs-mois", axis: "chose", text: "Au moins un match par mois réservé à chaque groupe intermédiaire." },
      { id: "matchs-ligue", axis: "chose", text: "La Ligue Valkyria : nos centres (Rosemère, Saint-Jérôme, Prévost, Blainville, Sainte-Thérèse) jouent entre eux, puis avec les académies partenaires. On contrôle le calendrier : plus jamais de manque de matchs." },
      { id: "matchs-tournoi", axis: "perception", text: "Présenter le tournoi de fin de pratique aux parents comme « un match chaque semaine »." },
      { id: "matchs-calendrier", axis: "attente", text: "Annoncer le calendrier des matchs de l'intermédiaire dès l'inscription, même s'il est court." },
      { id: "matchs-defis", axis: "avantage", text: "Les « Défis Valkyria » entre villes, filmés pieds et ballon : du contenu et une porte d'entrée." },
      { id: "matchs-million", axis: "million", text: "Chaque match filmé, et chaque fille reçoit ses meilleurs moments montés une fois par mois." }
    ]
  },
  {
    id: "distance",
    title: "La distance et les lieux loin",
    parents: 2,
    words: ["objection n° 1 de l'avatar"],
    solutions: [
      { id: "distance-villes", axis: "chose", text: "Des plages près de chez elles : Rosemère, Saint-Jérôme, Prévost, Blainville." },
      { id: "distance-minutes", axis: "perception", text: "Afficher le temps de route réel depuis chaque ville (« 18 min depuis Saint-Colomban »)." },
      { id: "distance-proche", axis: "perception", text: "Montrer d'abord la plage la plus proche selon la ville du parent." },
      { id: "distance-covoit", axis: "controle", text: "Un groupe de covoiturage par plage, lancé par l'académie dans l'espace famille." },
      { id: "distance-million", axis: "million", text: "Une navette de l'académie depuis 2 ou 3 points de rendez-vous." }
    ]
  },
  {
    id: "espace",
    title: "Des gymnases trop petits pour le nombre de filles",
    parents: 1,
    words: [],
    solutions: [
      { id: "espace-demi", axis: "chose", text: "L'été : une moitié de grand synthétique par groupe de 12 au plus." },
      { id: "espace-jours", axis: "chose", text: "L'hiver : les deux groupes à des soirs différents plutôt que dans le même petit gymnase." },
      { id: "espace-touches", axis: "perception", text: "Montrer les stations et les rotations (« chaque fille touche le ballon X fois par pratique »)." },
      { id: "espace-drone", axis: "perception", text: "Filmer une vue de haut d'une séance pour montrer l'espace de chaque groupe." },
      { id: "espace-million", axis: "million", text: "Notre propre terrain ou gymnase, réservé à l'année (le centre sportif du cahier des charges)." }
    ]
  },
  {
    id: "blessures",
    title: "Le suivi des blessures",
    parents: 1,
    words: [],
    solutions: [
      { id: "blessures-24h", axis: "chose", text: "Fiche de blessure du portail à chaque séance et appel à la famille dans les 24 h (tâche)." },
      { id: "blessures-trousse", axis: "chose", text: "Trousse de premiers soins et glace sur chaque terrain ; un éducateur formé aux premiers soins par soir." },
      { id: "blessures-soir", axis: "perception", text: "Un message du coach le soir même : « comment va-t-elle ? »." },
      { id: "blessures-million", axis: "million", text: "Une physiothérapeute partenaire : bilan offert après chaque blessure." }
    ]
  },
  {
    id: "prix",
    title: "Le prix jugé un peu cher",
    parents: 1,
    words: [],
    solutions: [
      { id: "prix-membre", axis: "chose", text: "Prix membre avant le 31 mars, plan de paiement février, mars, avril." },
      { id: "prix-fratrie", axis: "chose", text: "Une offre fratrie claire (29 familles ont 2 enfants ou plus au soccer)." },
      { id: "prix-seance", axis: "perception", text: "Ramener le prix à la séance (« moins de 40 $ la séance de 2 h »)." },
      { id: "prix-comprend", axis: "perception", text: "Une page « Ce que comprend votre saison » : bulletin, vidéos, maillot, imperméable, matchs, espace famille." },
      { id: "prix-parrainage", axis: "avantage", text: "Le parrainage paie une partie de la saison (25 % pour l'amie, 25 % pour la famille)." },
      { id: "prix-million", axis: "million", text: "Une garantie : pas de progrès visible sur la vidéo avant-après à la mi-saison, un mois est offert." }
    ]
  },
  {
    id: "coachs",
    title: "L'implication des autres coachs quand JP n'est pas là",
    parents: 2,
    words: ["j'adore les séances quand JP est là"],
    solutions: [
      { id: "coachs-attitre", axis: "chose", text: "Un éducateur attitré par groupe, le même toute la saison." },
      { id: "coachs-formation", axis: "chose", text: "Formation des éducateurs et une semaine sur deux sans JP dès janvier." },
      { id: "coachs-passage", axis: "chose", text: "JP passe dans chaque groupe une fois par semaine." },
      { id: "coachs-fiche", axis: "perception", text: "Présenter chaque coach aux familles avant la première séance : photo, parcours, spécialité." },
      { id: "coachs-force", axis: "avantage", text: "« Plusieurs coachs, plusieurs conseils » présenté comme une force." },
      { id: "coachs-million", axis: "million", text: "Un coach référent par fille, qui la suit d'une saison à l'autre et écrit à la famille chaque mois." }
    ]
  },
  {
    id: "maison",
    title: "Rien à faire entre les pratiques",
    parents: 1,
    words: [],
    solutions: [
      { id: "maison-lab", axis: "chose", text: "Rouvrir le Valkyria Lab (routines à la maison) aux familles." },
      { id: "maison-devoir", axis: "perception", text: "Un « devoir de la semaine » d'une ligne dans l'avis du soir aux parents." },
      { id: "maison-defi", axis: "avantage", text: "Un défi ball mastery du mois avec un classement." },
      { id: "maison-million", axis: "million", text: "Un plan maison propre à chaque fille, avec une vidéo de correction de son geste chaque mois." }
    ]
  },
  {
    id: "notes",
    title: "La crédibilité des notes du bulletin",
    parents: 1,
    words: ["toutes les notes sont des 7 ?"],
    solutions: [
      { id: "notes-criteres", axis: "chose", text: "Des critères plus précis et une observation écrite pour chaque note." },
      { id: "notes-jonglerie", axis: "chose", text: "Un test de jonglerie à chaque mois : le record de chaque fille, noté et montré à la famille. Un vrai chiffre, facile à comprendre." },
      { id: "notes-ete", axis: "chose", text: "L'été : pas de note chiffrée, une vidéo avant-après de chaque fille à la fin." },
      { id: "notes-progression", axis: "perception", text: "Montrer la progression depuis le portrait de départ plutôt qu'un chiffre seul.", already: "Prévu au bulletin de fin de saison" },
      { id: "notes-million", axis: "million", text: "Un bulletin en vidéo : le coach explique en 60 secondes la progression de chaque fille." }
    ]
  },
  {
    id: "tournois",
    title: "Les tournois : qui joue, et le 9 contre 9",
    parents: 2,
    words: ["équilibrées ou les meilleures ensemble ?"],
    solutions: [
      { id: "tournois-regle", axis: "attente", text: "Écrire la règle du temps de jeu et de la sélection avant chaque tournoi." },
      { id: "tournois-9c9", axis: "chose", text: "Dès février, des matchs et une forme jouée à 9 contre 9 pour les groupes de l'Easter Cup." },
      { id: "tournois-dire", axis: "attente", text: "Dire aux familles quand et comment l'équipe se prépare au 9 contre 9." },
      { id: "tournois-option", axis: "controle", text: "Les tournois d'été en option payée à part, avec leur propre règle écrite d'avance." },
      { id: "tournois-million", axis: "million", text: "Un tournoi par saison payé par l'académie pour chaque groupe, pas seulement l'avancé." }
    ]
  },
  {
    id: "serieux",
    title: "Le manque de sérieux de certaines filles",
    parents: 2,
    words: ["la discipline n'est pas suffisamment appliquée"],
    solutions: [
      { id: "serieux-regle", axis: "chose", text: "Une règle connue de toutes : deux avertissements, puis une pause hors du jeu, appliquée par chaque éducateur." },
      { id: "serieux-psychomotricite", axis: "chose", text: "Des variantes de psychomotricité dans chaque pratique (coordination, appuis, équilibre, réaction) : toutes actives, moins de temps morts." },
      { id: "serieux-groupes", axis: "chose", text: "Les groupes de travail formés par engagement, pas par amitié." },
      { id: "serieux-reps", axis: "perception", text: "Compter les répétitions et le dire aux filles (« aujourd'hui, 25 touches chacune »)." },
      { id: "serieux-critere", axis: "avantage", text: "Le sérieux devient un critère écrit pour l'avancé et les invitations." },
      { id: "serieux-million", axis: "million", text: "Un engagement signé par la fille au début de la saison, avec ses propres objectifs." }
    ]
  },
  {
    id: "mental",
    title: "Le mental : la confiance quand on n'est plus la meilleure",
    parents: 1,
    words: ["syndrome de l'imposteur"],
    solutions: [
      { id: "mental-capsule", axis: "chose", text: "Une capsule « mental » de 5 minutes à la causerie : se comparer à soi-même, oser rater." },
      { id: "mental-neurocognitif", axis: "chose", text: "Du travail neurocognitif à chaque pratique : prise d'information, signaux de couleurs ou de chiffres, décisions rapides sous pression." },
      { id: "mental-invitee", axis: "chose", text: "Une invitée (joueuse plus âgée, athlète) une fois par saison." },
      { id: "mental-leaders", axis: "avantage", text: "Les plus grandes comme leaders : elles animent l'échauffement des plus jeunes et présentent le voyage 2028." },
      { id: "mental-bulletin", axis: "perception", text: "Le bulletin compare la fille à son portrait de départ, jamais aux autres.", already: "Déjà la règle" },
      { id: "mental-million", axis: "million", text: "Un atelier de préparation mentale par saison avec une spécialiste, parents invités." }
    ]
  },
  {
    id: "communication",
    title: "Les informations éparpillées (WhatsApp, courriels, historique introuvable)",
    parents: 3,
    words: ["centraliser les communications dans une plateforme comme Spond", "j'oublie souvent d'aller lire les infos sur WhatsApp", "l'accès rapide à l'historique des communications"],
    solutions: [
      { id: "communication-espace", axis: "chose", text: "L'espace famille comme seul endroit : horaire, présences, matchs, bulletin, factures et messages.", already: "L'espace famille existe, à ouvrir à toutes les familles" },
      { id: "communication-historique", axis: "chose", text: "Chaque message envoyé à la famille gardé dans son espace, avec la date : l'historique toujours à portée de main." },
      { id: "communication-resume", axis: "perception", text: "Un seul résumé de la semaine, le même jour et à la même heure, plutôt que des messages à toute heure." },
      { id: "communication-guide", axis: "attente", text: "Un guide d'une page à l'inscription : « où trouver quoi », avec le seul canal officiel." },
      { id: "communication-app", axis: "avantage", text: "« Votre fille dans votre poche » : l'application famille installée sur le téléphone, présentée comme un service de club professionnel." },
      { id: "communication-million", axis: "million", text: "Une personne de l'académie joignable par texto pour chaque famille, avec une réponse le jour même." }
    ]
  },
  {
    id: "annulations",
    title: "Les pratiques annulées",
    parents: 1,
    words: ["les annulations de pratique, même si je sais que c'est hors de votre contrôle"],
    solutions: [
      { id: "annulations-reprise", axis: "chose", text: "Chaque pratique annulée est reprise, avec la date donnée dans le même message que l'annulation." },
      { id: "annulations-plan-b", axis: "chose", text: "Un lieu de secours connu d'avance pour chaque plage (Club des Recrues, autre gymnase)." },
      { id: "annulations-compteur", axis: "perception", text: "Un compteur dans l'espace famille : « 24 séances promises, 18 données, 6 à venir, 0 perdue »." },
      { id: "annulations-promesse", axis: "attente", text: "Écrire la règle dès l'inscription : « toute séance annulée par nous est reprise ou remboursée »." },
      { id: "annulations-million", axis: "million", text: "Une séance bonus offerte pour chaque annulation de notre côté, en plus de la reprise." }
    ]
  },
  {
    id: "club",
    title: "Les conflits avec le club de la fille (match ou pratique du club en même temps)",
    parents: 6,
    words: ["déjà un match de club à la même heure", "elle a déjà une pratique avec son club dimanche"],
    solutions: [
      { id: "club-calendrier", axis: "chose", text: "Demander le calendrier du club de chaque fille à l'inscription, et placer nos matchs en dehors." },
      { id: "club-tot", axis: "attente", text: "Annoncer nos matchs et tournois au moins 3 semaines d'avance, pour que la famille s'organise avec son club." },
      { id: "club-complement", axis: "avantage", text: "Se présenter comme le complément du club (la technique qu'il n'a pas le temps de faire), jamais comme un rival : les clubs nous envoient leurs filles." },
      { id: "club-choix", axis: "controle", text: "Le parent indique ses dates de club dans l'espace famille ; on ne la convoque jamais ces jours-là." },
      { id: "club-million", axis: "million", text: "Une entente avec les clubs de la région : calendrier commun, et nos filles restent dans leur club." }
    ]
  },
  {
    id: "duree",
    title: "Pendant l'école : des soirées trop chargées",
    parents: 2,
    words: ["s'en tenir à des pratiques de 1 h 30 maximum pendant l'école", "horaire très serré pendant la période scolaire"],
    solutions: [
      { id: "duree-90", axis: "chose", text: "Pendant l'école, des pratiques de 1 h 30 au plus, avec la fin écrite." },
      { id: "duree-intense", axis: "perception", text: "« 90 minutes, le ballon toujours dans les pieds » : moins long, plus intense, et on le dit." },
      { id: "duree-devoirs", axis: "avantage", text: "Une plage tôt (fin d'après-midi) pour les familles qui veulent finir avant le souper et les devoirs." }
    ]
  },
  {
    id: "constance",
    title: "Le groupe change souvent, et des cliques par club",
    parents: 2,
    words: ["plusieurs filles se rajoutent ou changent", "il y a plein de petites cliques par club"],
    solutions: [
      { id: "constance-fixe", axis: "chose", text: "Des groupes fixes pour la saison ; les filles invitées sont annoncées au groupe." },
      { id: "constance-melange", axis: "chose", text: "Les équipes de chaque pratique mélangent les filles de clubs différents (le site se souvient déjà de qui était ensemble)." },
      { id: "constance-integration", axis: "chose", text: "Une marraine pour chaque nouvelle fille : une joueuse du groupe qui l'accueille à ses 3 premières pratiques." },
      { id: "constance-equipe", axis: "avantage", text: "« Ici, on joue pour Valkyria » : un rituel d'équipe (cri, capitaine du jour) qui passe avant le club d'origine." }
    ]
  },
  {
    id: "postes",
    title: "Voir sa fille à d'autres postes",
    parents: 1,
    words: ["je ne l'ai pas encore vue en pur avant-centre, poste où elle brillait plus jeune"],
    solutions: [
      { id: "postes-rotation", axis: "chose", text: "Chaque fille essaie au moins 2 postes par saison en match, noté dans son dossier." },
      { id: "postes-bulletin", axis: "perception", text: "Le bulletin montre les postes joués et les minutes à chacun (déjà lu par la borne de match)." },
      { id: "postes-choix", axis: "controle", text: "La fille dit son poste préféré dans son passeport ; le coach explique pourquoi il la place ailleurs." }
    ]
  },
  {
    id: "voyages",
    title: "Tournois loin et voyage 2028 : le coût, la route, l'école",
    parents: 5,
    words: ["une journée à 6 h de route ne vaut pas la peine", "sans manquer de l'école", "tout dépendra du prix"],
    solutions: [
      { id: "voyages-prix-tot", axis: "attente", text: "Le prix total et les dates donnés tôt, avec un plan de paiement mensuel." },
      { id: "voyages-ecole", axis: "chose", text: "Les voyages pendant l'été ou la relâche, jamais sur des jours d'école." },
      { id: "voyages-autobus", axis: "chose", text: "Un autobus partagé pour les tournois loin : moins cher par famille, et les filles voyagent ensemble." },
      { id: "voyages-local", axis: "chose", text: "Plus de tournois proches (Québec, Montréal) avant ceux de l'Ontario." },
      { id: "voyages-financement", axis: "avantage", text: "Le financement du voyage par les filles (ventes, commanditaires) : moins cher pour les familles, et une aventure d'équipe." },
      { id: "voyages-million", axis: "million", text: "Les parents qui le veulent voyagent avec l'équipe, dans un forfait famille organisé par l'académie." }
    ]
  },
  {
    id: "conges",
    title: "Rien pendant les congés (Noël, relâche, Pâques)",
    parents: 1,
    words: ["camps d'entraînement à offrir pour les vacances de Noël, de Pâques"],
    solutions: [
      { id: "conges-camp", axis: "chose", text: "Un camp de la relâche et un camp de Pâques, ouverts d'abord aux filles de l'académie." },
      { id: "conges-maison", axis: "perception", text: "Un défi à la maison pendant chaque congé, avec un classement au retour." },
      { id: "conges-membre", axis: "avantage", text: "Les filles de l'académie ont la priorité et un prix membre sur chaque camp." }
    ]
  }
];

const C = (cost: Cost, kind: CostKind, value: 1 | 2 | 3, note?: string): CostInfo => ({ cost, kind, value, note });

/** Coût et valeur de chaque solution de la fiche (estimation de départ, JP, 18 déc. 2026). */
export const SOLUTION_COSTS: Record<string, CostInfo> = {
  "groupes-12": C("eleve", "recurrent", 3, "Une 2e plage = un gymnase et un éducateur de plus. Deux groupes de 10 sur la même plage coûtent bien moins que deux plages de 12."),
  "groupes-mauve-noir": C("faible", "recurrent", 3, "Même entraînement : seules les convocations aux matchs changent."),
  "groupes-ball-mastery": C("faible", "unique", 3, "Routines écrites une fois, réutilisées toute la saison."),
  "groupes-selection": C("moyen", "unique", 2),
  "groupes-eval-ete": C("faible", "recurrent", 2),
  "groupes-criteres": C("moyen", "unique", 3, "Construit une fois dans l'espace famille, sert à toutes les familles."),
  "groupes-ecrit": C("faible", "unique", 2),
  "groupes-promesse": C("faible", "unique", 3),
  "groupes-attente": C("faible", "unique", 2),
  "groupes-rencontre": C("moyen", "recurrent", 2, "10 minutes de coach par famille."),
  "groupes-million": C("moyen", "recurrent", 3),
  "groupes-mot": C("faible", "recurrent", 2),
  "tard-vagues": C("faible", "recurrent", 3, "Même terrain, même soirée : les deux vagues remplissent la location."),
  "tard-falaises": C("faible", "unique", 3),
  "tard-dimanche": C("moyen", "recurrent", 2),
  "tard-pile": C("faible", "recurrent", 2),
  "tard-fin-ecrite": C("faible", "unique", 2),
  "tard-vieilles": C("faible", "unique", 2),
  "tard-choix": C("faible", "unique", 2),
  "tard-million": C("moyen", "recurrent", 3),
  "horaire-fige": C("faible", "unique", 3),
  "horaire-48h": C("faible", "recurrent", 3),
  "horaire-orage": C("moyen", "unique", 2, "Une date de terrain réservée d'avance."),
  "horaire-tableau": C("moyen", "unique", 3, "Construit une fois, sert à toutes les familles."),
  "horaire-normal": C("faible", "unique", 2),
  "horaire-raison": C("faible", "recurrent", 2),
  "horaire-texto": C("moyen", "recurrent", 2, "Le prix de chaque texto."),
  "horaire-million": C("faible", "recurrent", 3, "L'agent des courriels existe déjà."),
  "matchs-futsal": C("moyen", "recurrent", 3, "Gymnase et arbitre."),
  "matchs-mois": C("moyen", "recurrent", 3),
  "matchs-ligue": C("eleve", "unique", 3, "Beaucoup de travail au départ, puis les équipes inscrites paient."),
  "matchs-tournoi": C("faible", "unique", 2),
  "matchs-calendrier": C("faible", "unique", 2),
  "matchs-defis": C("moyen", "recurrent", 2),
  "matchs-million": C("moyen", "recurrent", 3, "La caméra Veo filme déjà."),
  "distance-villes": C("eleve", "recurrent", 3),
  "distance-minutes": C("faible", "unique", 2),
  "distance-proche": C("faible", "unique", 2),
  "distance-covoit": C("faible", "unique", 2),
  "distance-million": C("eleve", "recurrent", 2),
  "espace-demi": C("moyen", "recurrent", 3),
  "espace-jours": C("eleve", "recurrent", 2),
  "espace-touches": C("faible", "unique", 2),
  "espace-drone": C("faible", "unique", 1),
  "espace-million": C("eleve", "recurrent", 2),
  "blessures-24h": C("faible", "recurrent", 3),
  "blessures-trousse": C("moyen", "unique", 2),
  "blessures-soir": C("faible", "recurrent", 3),
  "blessures-million": C("moyen", "recurrent", 2, "Une entente de partenaire peut le rendre presque gratuit."),
  "prix-membre": C("faible", "unique", 3),
  "prix-fratrie": C("moyen", "recurrent", 3, "Un rabais sur chaque 2e enfant."),
  "prix-seance": C("faible", "unique", 2),
  "prix-comprend": C("faible", "unique", 3),
  "prix-parrainage": C("moyen", "recurrent", 3, "Le rabais n'est donné que si une nouvelle famille paie."),
  "prix-million": C("moyen", "unique", 3, "Une garantie coûte peu quand les filles progressent vraiment."),
  "coachs-attitre": C("faible", "recurrent", 3),
  "coachs-formation": C("moyen", "unique", 3),
  "coachs-passage": C("moyen", "recurrent", 3, "Du temps de JP."),
  "coachs-fiche": C("faible", "unique", 2),
  "coachs-force": C("faible", "unique", 2),
  "coachs-million": C("moyen", "recurrent", 3),
  "maison-lab": C("moyen", "unique", 3, "Vidéos tournées une fois, utilisées à l'infini."),
  "maison-devoir": C("faible", "recurrent", 2),
  "maison-defi": C("faible", "recurrent", 2),
  "maison-million": C("moyen", "recurrent", 3),
  "notes-criteres": C("moyen", "unique", 2),
  "notes-jonglerie": C("faible", "recurrent", 3),
  "notes-ete": C("moyen", "recurrent", 3, "Une vidéo par fille."),
  "notes-progression": C("faible", "unique", 2),
  "notes-million": C("moyen", "recurrent", 3),
  "tournois-regle": C("faible", "unique", 3),
  "tournois-9c9": C("faible", "recurrent", 2),
  "tournois-dire": C("faible", "unique", 2),
  "tournois-option": C("faible", "unique", 2),
  "tournois-million": C("eleve", "recurrent", 2),
  "serieux-regle": C("faible", "unique", 3),
  "serieux-psychomotricite": C("faible", "unique", 2),
  "serieux-groupes": C("faible", "recurrent", 2),
  "serieux-reps": C("faible", "recurrent", 2),
  "serieux-critere": C("faible", "unique", 2),
  "serieux-million": C("faible", "unique", 2),
  "mental-capsule": C("faible", "recurrent", 2),
  "mental-neurocognitif": C("faible", "unique", 2),
  "mental-invitee": C("moyen", "recurrent", 2),
  "mental-leaders": C("faible", "recurrent", 3),
  "mental-bulletin": C("faible", "unique", 2),
  "mental-million": C("moyen", "recurrent", 2),
  "communication-espace": C("faible", "unique", 3, "Déjà construit : il reste à l'ouvrir aux familles."),
  "communication-historique": C("moyen", "unique", 3),
  "communication-resume": C("faible", "recurrent", 2),
  "communication-guide": C("faible", "unique", 2),
  "communication-app": C("faible", "unique", 3),
  "communication-million": C("moyen", "recurrent", 2),
  "annulations-reprise": C("moyen", "recurrent", 3, "La location d'une reprise."),
  "annulations-plan-b": C("faible", "unique", 2),
  "annulations-compteur": C("moyen", "unique", 3, "Construit une fois dans l'espace famille."),
  "annulations-promesse": C("faible", "unique", 3),
  "annulations-million": C("moyen", "recurrent", 2),
  "club-calendrier": C("faible", "recurrent", 3),
  "club-tot": C("faible", "unique", 3),
  "club-complement": C("faible", "unique", 3),
  "club-choix": C("moyen", "unique", 2),
  "club-million": C("moyen", "unique", 3),
  "duree-90": C("faible", "unique", 2, "Moins d'heures de location et de paie par séance."),
  "duree-intense": C("faible", "unique", 2),
  "duree-devoirs": C("moyen", "recurrent", 2),
  "constance-fixe": C("faible", "unique", 2),
  "constance-melange": C("faible", "unique", 2, "Déjà dans le site (équipes du jour)."),
  "constance-integration": C("faible", "recurrent", 3),
  "constance-equipe": C("faible", "unique", 2),
  "postes-rotation": C("faible", "recurrent", 2),
  "postes-bulletin": C("faible", "unique", 2),
  "postes-choix": C("faible", "unique", 2),
  "voyages-prix-tot": C("faible", "unique", 3),
  "voyages-ecole": C("faible", "unique", 3),
  "voyages-autobus": C("moyen", "recurrent", 2, "Payé par les familles, mais à organiser."),
  "voyages-local": C("faible", "recurrent", 3),
  "voyages-financement": C("moyen", "unique", 3),
  "voyages-million": C("moyen", "recurrent", 2),
  "conges-camp": C("moyen", "recurrent", 2, "Un camp payant : il rapporte."),
  "conges-maison": C("faible", "unique", 2),
  "conges-membre": C("faible", "unique", 2)
};

export function costOf(sol: Solution): CostInfo | null {
  return sol.costInfo ?? SOLUTION_COSTS[sol.id] ?? null;
}

const COST_RANK: Record<Cost, number> = { faible: 0, moyen: 1, eleve: 2 };

/** Le rapport valeur / coût (Hormozi) : beaucoup de valeur, peu de coût, payé une fois = en premier. */
export function bangForBuck(sol: Solution): number {
  const c = costOf(sol);
  if (!c) return 0;
  return c.value * 3 - COST_RANK[c.cost] * 2 - (c.kind === "recurrent" ? 1 : 0);
}

/** « Grand impact, petit coût » : ce qui rend l'offre irrésistible sans gruger la marge. */
export const isGrandSlam = (sol: Solution): boolean => {
  const c = costOf(sol);
  return !!c && c.value === 3 && c.cost === "faible";
};

export type Choice = "oui" | "plus-tard" | "non";
export type When = "maintenant" | "pratiques" | "ete-2027" | "hiver-2027-2028";

export const CHOICE_LABEL: Record<Choice, string> = { oui: "On le fait", "plus-tard": "Plus tard", non: "Non" };
export const WHEN_LABEL: Record<When, string> = { maintenant: "Dès maintenant", pratiques: "Pratiques du reste de la saison (refaites aux Fêtes)", "ete-2027": "Été 2027", "hiver-2027-2028": "Hiver 2027-2028" };

/** Tâche unique des Fêtes : refaire les pratiques de janvier à la fin de la saison avec tout ce qui est coché « pratiques ». */
export const PRACTICES_TASK_REF = "pratiques:refaire-reste-saison-2027";
export const PRACTICES_TASK_DUE = "2027-01-02";

export interface Pick {
  choice: Choice;
  when?: When;
  at: string;
  by: string;
}

export interface CustomSolution extends Solution {
  irritantId: string;
}

export interface IrritantState {
  picks: Record<string, Pick>;
  custom: CustomSolution[];
}

export const IRRITANTS_KEY = "voix_parents_solutions";

const CHOICES: Choice[] = ["oui", "plus-tard", "non"];
const WHENS: When[] = ["maintenant", "pratiques", "ete-2027", "hiver-2027-2028"];
const AXES = Object.keys(AXIS_LABEL) as SolutionAxis[];

export const isChoice = (v: unknown): v is Choice => CHOICES.includes(v as Choice);
export const isWhen = (v: unknown): v is When => WHENS.includes(v as When);
export const isAxis = (v: unknown): v is SolutionAxis => AXES.includes(v as SolutionAxis);

/** Lit le réglage en texte JSON ; tout ce qui est mal formé est ignoré. */
export function readIrritantState(raw: unknown): IrritantState {
  let v: any = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  const picks: Record<string, Pick> = {};
  for (const [id, p] of Object.entries((v?.picks ?? {}) as Record<string, any>)) {
    if (!p || !isChoice(p.choice)) continue;
    picks[id] = { choice: p.choice, when: isWhen(p.when) ? p.when : undefined, at: String(p.at ?? ""), by: String(p.by ?? "") };
  }
  const custom: CustomSolution[] = ((v?.custom ?? []) as any[])
    .filter((c) => c && typeof c.id === "string" && typeof c.text === "string" && c.text.trim() && isAxis(c.axis) && PARENT_IRRITANTS.some((i) => i.id === c.irritantId))
    .map((c) => ({
      id: c.id,
      irritantId: c.irritantId,
      axis: c.axis,
      text: String(c.text).trim().slice(0, 400),
      costInfo: c.costInfo && ["faible", "moyen", "eleve"].includes(c.costInfo.cost) ? { cost: c.costInfo.cost, kind: c.costInfo.kind === "unique" ? "unique" : "recurrent", value: ([1, 2, 3].includes(c.costInfo.value) ? c.costInfo.value : 2) as 1 | 2 | 3 } : undefined
    }));
  return { picks, custom };
}

/** Les solutions d'un problème : celles de la fiche, puis celles ajoutées par JP. */
export function solutionsOf(irritant: Irritant, state: IrritantState): Solution[] {
  return [...irritant.solutions, ...state.custom.filter((c) => c.irritantId === irritant.id)];
}

export function findSolution(id: string, state: IrritantState): { irritant: Irritant; solution: Solution } | null {
  for (const irritant of PARENT_IRRITANTS) {
    const solution = solutionsOf(irritant, state).find((s) => s.id === id);
    if (solution) return { irritant, solution };
  }
  return null;
}

/** Ce qu'on s'engage à faire, rangé par moment. */
export function commitments(state: IrritantState): { when: When; items: { irritant: Irritant; solution: Solution }[] }[] {
  const out = WHENS.map((when) => ({ when, items: [] as { irritant: Irritant; solution: Solution }[] }));
  for (const irritant of PARENT_IRRITANTS) {
    for (const solution of solutionsOf(irritant, state)) {
      const p = state.picks[solution.id];
      if (p?.choice !== "oui") continue;
      out.find((o) => o.when === (p.when ?? "ete-2027"))!.items.push({ irritant, solution });
    }
  }
  return out;
}

/** Date de la tâche d'une solution retenue : avant l'ouverture des inscriptions de la période choisie. */
export function taskDueFor(when: When | undefined, today: string): string {
  if (when === "maintenant") return today;
  if (when === "pratiques") return PRACTICES_TASK_DUE;
  if (when === "hiver-2027-2028") return "2027-05-01";
  return "2027-01-15";
}

export function stats(state: IrritantState): { total: number; oui: number; plusTard: number; non: number; open: number } {
  const all = PARENT_IRRITANTS.flatMap((i) => solutionsOf(i, state));
  const count = (c: Choice) => all.filter((s) => state.picks[s.id]?.choice === c).length;
  const oui = count("oui");
  const plusTard = count("plus-tard");
  const non = count("non");
  return { total: all.length, oui, plusTard, non, open: all.length - oui - plusTard - non };
}

/** Le texte de la tâche des Fêtes : chaque idée à mettre dans les pratiques, avec le problème qu'elle règle. */
export function practicesTaskDetails(state: IrritantState): string {
  const items = commitments(state).find((c) => c.when === "pratiques")?.items ?? [];
  const lines = items.map(({ irritant, solution }) => `- ${solution.text} (règle : ${irritant.title.toLowerCase()})`);
  return [
    "Pendant les vacances des Fêtes, refaire les pratiques de janvier jusqu'à la fin de la saison (Bible, planification, diapos) en y mettant chaque élément ci-dessous, à chaque pratique ou selon le rythme indiqué.",
    "",
    ...lines,
    "",
    "Liste tenue à jour par Voix des familles › Problèmes des parents (/admin/avis/solutions), choix « Pratiques du reste de la saison »."
  ].join("\n");
}

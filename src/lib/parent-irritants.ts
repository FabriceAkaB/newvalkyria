/** Les problèmes nommés par les parents et les solutions possibles (JP, 18 déc. 2026). Tiré de la fiche permanente
 *  docs/strategie/voix-des-parents-irritants-et-solutions.md et du cahier de l'été 2027. JP coche, pour chaque idée,
 *  ce qu'on est prêts à faire : « On le fait » (et pour quand), « Plus tard » ou « Non ». Pur, sans base. */

export type SolutionAxis = "chose" | "perception" | "attente" | "avantage" | "controle";

export const AXIS_LABEL: Record<SolutionAxis, string> = {
  chose: "Changer la chose",
  perception: "Changer la perception",
  attente: "Changer l'attente",
  avantage: "En faire un avantage",
  controle: "Donner le contrôle au parent"
};

export const AXIS_HELP: Record<SolutionAxis, string> = {
  chose: "La solution logique : on règle le problème lui-même.",
  perception: "Le problème pèse moins, comme l'horaire des trains affiché sur le quai.",
  attente: "On le dit avant, par écrit : ce n'est plus une surprise.",
  avantage: "La contrainte devient quelque chose qui se vend.",
  controle: "Le parent a un choix, une information ou un bouton."
};

export interface Solution {
  id: string;
  axis: SolutionAxis;
  text: string;
  /** Déjà en place ou décidé par JP avant cette page. */
  already?: string;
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
      { id: "tard-choix", axis: "controle", text: "Demander l'heure préférée dans le formulaire ou le sondage, avant de louer les terrains et gymnases." }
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
      { id: "horaire-texto", axis: "controle", text: "Un bouton « M'avertir par texto des changements »." }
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
      { id: "matchs-ligue", axis: "chose", text: "Notre propre ligue ou tournoi d'hiver avec les académies partenaires." },
      { id: "matchs-tournoi", axis: "perception", text: "Présenter le tournoi de fin de pratique aux parents comme « un match chaque semaine »." },
      { id: "matchs-calendrier", axis: "attente", text: "Annoncer le calendrier des matchs de l'intermédiaire dès l'inscription, même s'il est court." },
      { id: "matchs-defis", axis: "avantage", text: "Les « Défis Valkyria » entre villes, filmés pieds et ballon : du contenu et une porte d'entrée." }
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
      { id: "distance-covoit", axis: "controle", text: "Un groupe de covoiturage par plage, lancé par l'académie dans l'espace famille." }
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
      { id: "espace-drone", axis: "perception", text: "Filmer une vue de haut d'une séance pour montrer l'espace de chaque groupe." }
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
      { id: "blessures-soir", axis: "perception", text: "Un message du coach le soir même : « comment va-t-elle ? »." }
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
      { id: "prix-parrainage", axis: "avantage", text: "Le parrainage paie une partie de la saison (25 % pour l'amie, 25 % pour la famille)." }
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
      { id: "coachs-force", axis: "avantage", text: "« Plusieurs coachs, plusieurs conseils » présenté comme une force." }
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
      { id: "maison-defi", axis: "avantage", text: "Un défi ball mastery du mois avec un classement." }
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
      { id: "notes-progression", axis: "perception", text: "Montrer la progression depuis le portrait de départ plutôt qu'un chiffre seul.", already: "Prévu au bulletin de fin de saison" }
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
      { id: "tournois-option", axis: "controle", text: "Les tournois d'été en option payée à part, avec leur propre règle écrite d'avance." }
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
      { id: "serieux-critere", axis: "avantage", text: "Le sérieux devient un critère écrit pour l'avancé et les invitations." }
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
      { id: "mental-bulletin", axis: "perception", text: "Le bulletin compare la fille à son portrait de départ, jamais aux autres.", already: "Déjà la règle" }
    ]
  }
];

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
    .map((c) => ({ id: c.id, irritantId: c.irritantId, axis: c.axis, text: String(c.text).trim().slice(0, 400) }));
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

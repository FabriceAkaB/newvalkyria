/** Banque d'idées de financement (JP, 22 déc. 2026 : « des idées de toi, les meilleures levées de fonds, celles qui marchent
 *  le mieux ou les originales »). Règles pures. « On la garde » met l'idée dans la boîte à idées de la campagne.
 *  Les montants sont une hypothèse écrite (`math`), jamais une promesse ; ce que d'autres ont ramassé garde sa source. */
import { TRIP_PROJECT, type FundIdea } from "./fundraising";

export interface CatalogIdea {
  key: string;
  title: string;
  kind: "prouvee" | "originale";
  /** Une des trois à lancer en premier. */
  pick?: boolean;
  /** Ce que c'est, en une phrase. */
  pitch: string;
  steps: string[];
  /** Pourquoi les gens donnent. */
  why: string;
  /** Hypothèse : ramassé par participante × participantes (`girls` null = les joueuses du voyage). */
  perGirlCents: number | null;
  girls: number | null;
  math: string;
  effort: "Facile" | "Moyen" | "Gros";
  before: string;
  proof?: { text: string; url: string; site: string };
}

const RALLY = { url: "https://rallyup.com/blog/sports-team-fundraising-ideas/", site: "RallyUp" };

export const FUND_CATALOG: CatalogIdea[] = [
  {
    key: "calendrier",
    title: "Le calendrier « Choisis ta date »",
    kind: "prouvee",
    pick: true,
    pitch: "Chaque fille a un mois à remplir : le 1er coûte 1 $, le 15 coûte 15 $, le 31 coûte 31 $.",
    steps: ["Chaque famille reçoit son calendrier du mois en image.", "Elle l'envoie à ses proches : chacun choisit sa date et paie ce montant.", "La date prise est barrée, et le calendrier est repartagé jusqu'à ce qu'il soit plein."],
    why: "Le montant est petit et déjà choisi, et tout le monde veut remplir les dernières cases.",
    perGirlCents: 24_800,
    girls: null,
    math: "Un calendrier plein vaut 496 $. Ici, on compte la moitié : 248 $ par fille.",
    effort: "Facile",
    before: "Choisir comment les proches paient, et qui note chaque montant. Des dons seulement, sans prix à gagner : un tirage demanderait une licence.",
    proof: { text: "Jusqu'à 496 $ US par personne pour un mois plein.", url: "https://www.cheddarup.com/blog/calendar-fundraiser/", site: "Cheddar Up" }
  },
  {
    key: "jonglerie",
    title: "Le défi des 30 jours de jonglerie",
    kind: "prouvee",
    pick: true,
    pitch: "Chaque fille s'entraîne 30 jours, puis jongle devant tout le monde. Ses proches commanditent son effort.",
    steps: ["Chaque fille trouve 10 personnes qui donnent un montant fixe, ou un montant par touche avec un maximum.", "Elle s'entraîne à la maison et compte ses touches chaque semaine.", "Grand défi final au terrain, avec un prix pour celle qui a le plus progressé."],
    why: "Les gens commanditent l'effort d'une fille qu'ils connaissent, et elle devient meilleure en même temps.",
    perGirlCents: 15_000,
    girls: null,
    math: "10 proches à 15 $ : 150 $ par fille.",
    effort: "Moyen",
    before: "Fixer un montant maximum par personne, pour qu'aucun proche n'ait de surprise. Réserver le terrain du défi final.",
    proof: { ...RALLY, text: "Défi de longueurs à la nage : 150 à 200 $ US par athlète (objectif courant). Défi de buts : 3 000 à 8 000 $ US par équipe." }
  },
  {
    key: "clinique",
    title: "La clinique « Une journée avec les Valkyries »",
    kind: "prouvee",
    pitch: "Une demi-journée de foot ouverte aux filles de la région, avec nos joueuses comme aides.",
    steps: ["Ouvrir 40 places à 40 $.", "Nos éducateurs dirigent, les filles du voyage accueillent et aident aux ateliers.", "À la fin, chaque nouvelle famille peut demander un essai."],
    why: "Les parents achètent une vraie activité, et l'académie rencontre 40 nouvelles familles.",
    perGirlCents: 4_000,
    girls: 40,
    math: "40 inscriptions à 40 $, avant le terrain et les éducateurs.",
    effort: "Gros",
    before: "Trouver le coût du terrain et des éducateurs. Décider d'avance si tout le profit va au voyage, et l'écrire sur l'invitation.",
    proof: { ...RALLY, text: "75 jeunes à 40 $ : environ 2 600 $ US nets après les coûts." }
  },
  {
    key: "souper",
    title: "Le souper France avec encan silencieux",
    kind: "prouvee",
    pitch: "Une soirée aux couleurs de la France : repas, présentation des filles et encan d'objets offerts.",
    steps: ["Chaque famille vend 5 billets à 25 $ et trouve un objet ou un service pour l'encan.", "Les filles servent et présentent le voyage.", "Les mises se font sur papier pendant la soirée."],
    why: "Les gens paient une belle soirée, puis misent sur des choses utiles.",
    perGirlCents: 12_500,
    girls: null,
    math: "5 billets à 25 $ par fille, avant le repas et la salle. L'encan s'ajoute.",
    effort: "Gros",
    before: "Trouver la salle et le coût du repas. S'il y a de l'alcool, vérifier le permis de réunion. Un encan n'est pas un tirage.",
    proof: { ...RALLY, text: "Souper avec encan silencieux : 1 000 à 5 000 $ US." }
  },
  {
    key: "entreprises",
    title: "Une entreprise par famille",
    kind: "prouvee",
    pitch: "Chaque famille demande à une seule entreprise qu'elle connaît : 100 $, 250 $ ou 500 $.",
    steps: ["Donner à chaque famille une page simple avec les 3 montants et ce que l'entreprise reçoit.", "Le nom de l'entreprise va sur l'affiche et le t-shirt du voyage.", "Au retour, chaque entreprise reçoit une photo de groupe et un mot de remerciement."],
    why: "Demander à quelqu'un qu'on connaît marche mieux qu'un courriel à un inconnu.",
    perGirlCents: 10_000,
    girls: null,
    math: "Le plus petit montant, 100 $, par fille.",
    effort: "Moyen",
    before: "Rien sur le chandail de la saison : ses places sont déjà données. Vérifier avec les commanditaires actuels avant d'approcher un concurrent. Photo de groupe seulement avec les autorisations.",
    proof: { ...RALLY, text: "Trois niveaux conseillés aux équipes : 100, 250 et 500 $ US." }
  },
  {
    key: "restaurant",
    title: "La soirée au resto du coin",
    kind: "prouvee",
    pitch: "Un restaurant donne une part de ses ventes un soir tranquille, et nos familles remplissent la salle.",
    steps: ["Choisir un mardi ou un mercredi avec un restaurant près du terrain.", "S'entendre par écrit sur le pourcentage.", "Inviter toutes les familles de l'académie, pas seulement celles du voyage."],
    why: "Les familles soupent de toute façon, et le restaurant gagne une soirée pleine.",
    perGirlCents: 1_200,
    girls: null,
    math: "60 $ par famille, 20 % remis : 12 $ par famille. Petit montant, presque aucun travail.",
    effort: "Facile",
    before: "Obtenir le pourcentage par écrit, et savoir s'il compte avant ou après les taxes.",
    proof: { ...RALLY, text: "10 à 25 % des ventes de la soirée." }
  },
  {
    key: "marraines",
    title: "Les 100 marraines",
    kind: "originale",
    pick: true,
    pitch: "100 femmes de la région donnent 100 $ chacune pour envoyer des filles jouer en France.",
    steps: ["Chaque famille propose 3 femmes : patronne, médecin, enseignante, athlète, grand-maman.", "Un tableau montre les 100 cases qui se remplissent.", "Les marraines sont invitées à un match d'honneur et reçoivent des nouvelles pendant le voyage."],
    why: "Elles ne donnent pas à une équipe, elles entrent dans un groupe limité qui pousse des filles.",
    perGirlCents: 30_000,
    girls: null,
    math: "3 marraines à 100 $ par fille.",
    effort: "Moyen",
    before: "Préparer le match d'honneur et décider où les 100 noms seront affichés, avec leur accord."
  },
  {
    key: "carte-postale",
    title: "Une vraie carte postale de France",
    kind: "originale",
    pitch: "Pour 20 $, on reçoit chez soi une carte écrite à la main par une joueuse, postée de France.",
    steps: ["Chaque fille vend 10 cartes avant le départ.", "Elle les écrit pendant une soirée calme du voyage.", "Tout le groupe les poste ensemble."],
    why: "On reçoit quelque chose d'unique, et les filles gardent un souvenir du moment.",
    perGirlCents: 20_000,
    girls: null,
    math: "10 cartes à 20 $ par fille, avant les cartes et les timbres.",
    effort: "Facile",
    before: "Trouver le prix des cartes et des timbres. Signer avec le prénom seulement. Garder les adresses juste le temps de l'envoi."
  },
  {
    key: "kilometres",
    title: "Un dollar, un kilomètre",
    kind: "originale",
    pitch: "Il y a environ 5 500 km entre Montréal et Paris. Chaque dollar fait avancer le groupe d'un kilomètre.",
    steps: ["Une carte du trajet montre où le groupe est rendu.", "Chaque fille a 172 km à faire vendre.", "À chaque étape (Québec, Terre-Neuve, milieu de l'océan, côte française), on publie un mot de l'équipe."],
    why: "On voit son don avancer sur la carte, et on veut voir le groupe arriver.",
    perGirlCents: 17_200,
    girls: null,
    math: "172 km à 1 $ par fille : environ 5 500 $ avec 32 filles.",
    effort: "Facile",
    before: "Dessiner la carte. Choisir qui la met à jour chaque semaine."
  },
  {
    key: "parents-filles",
    title: "Les parents contre leurs filles",
    kind: "originale",
    pitch: "Un vrai match : les filles d'un côté, les parents de l'autre, avec un arbitre et un public.",
    steps: ["Entrée à 10 $, cantine tenue par les familles.", "Pour 5 $, on achète un avantage : un joueur de plus, un penalty, un gardien les yeux bandés.", "Trophée remis à l'équipe gagnante, à défendre l'année suivante."],
    why: "Tout le monde veut voir les parents perdre, et ça crée une tradition.",
    perGirlCents: 4_000,
    girls: null,
    math: "4 entrées à 10 $ par fille, avant le terrain. La cantine et les avantages s'ajoutent.",
    effort: "Moyen",
    before: "Réserver le terrain et vérifier que l'assurance couvre des adultes qui jouent.",
    proof: { ...RALLY, text: "Match parents contre jeunes : 500 à 1 500 $ US." }
  },
  {
    key: "defi-coachs",
    title: "Les coachs paient le prix",
    kind: "originale",
    pitch: "À chaque palier de la cagnotte, un coach relève un défi choisi par les filles.",
    steps: ["Les filles votent pour les défis : tarte au visage, pratique en costume, bain glacé.", "On annonce les paliers dès le premier jour.", "Le défi se fait devant le groupe dès que le palier est atteint."],
    why: "Les filles relancent leurs proches d'elles-mêmes pour voir le prochain défi.",
    perGirlCents: null,
    girls: null,
    math: "Ne rapporte rien seule : elle fait monter les autres idées.",
    effort: "Facile",
    before: "Avoir l'accord de chaque coach, et garder des défis sans danger."
  }
];

export const catalogId = (key: string) => `cat-${key}`;

/** L'idée telle qu'elle entre dans la boîte de la campagne, à chiffrer et à dater ensuite. */
export function toFundIdea(c: CatalogIdea, tripGirls: number): Omit<FundIdea, "gifts"> {
  return {
    id: catalogId(c.key),
    title: c.title,
    detail: [c.pitch, ...c.steps.map((x, i) => `${i + 1}. ${x}`), `Hypothèse : ${c.math}`].join("\n"),
    project: TRIP_PROJECT,
    by: "Claude",
    perGirlCents: c.perGirlCents,
    girls: c.perGirlCents === null ? null : c.girls ?? (tripGirls || null),
    costCents: null,
    before: c.before,
    status: "idee",
    on: null,
    when: ""
  };
}

/** Montant possible avant les coûts ; null = pas chiffré. */
export const catalogCents = (c: CatalogIdea, tripGirls: number) => (c.perGirlCents === null ? null : c.perGirlCents * (c.girls ?? tripGirls));
/** Les idées pas encore gardées : les trois premières à lancer, puis du plus gros montant au plus petit. */
export function catalogLeft(ideas: Pick<FundIdea, "id">[], tripGirls: number): CatalogIdea[] {
  const kept = new Set(ideas.map((x) => x.id));
  return FUND_CATALOG.filter((c) => !kept.has(catalogId(c.key))).sort((a, b) => Number(!!b.pick) - Number(!!a.pick) || (catalogCents(b, tripGirls) ?? -1) - (catalogCents(a, tripGirls) ?? -1));
}

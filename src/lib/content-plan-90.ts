/** Calendrier de contenu de l'académie, 90 jours du lundi 30 nov. 2026 (jour 1, JP 28 nov. 2026) au samedi 27 févr. 2027
 *  (Mandalart P3.2.25,
 *  plan « machine d'acquisition 90 jours », section 6). Règles pures, testées.
 *  Volume Hormozi (JP, 26 nov. 2026, $100M Leads : « plus, mieux, nouveau », d'abord plus de volume) :
 *  - 3 publications par jour, 21 par semaine : 9 du haut, 9 du milieu, 3 du bas de l'entonnoir ;
 *  - un tournage par jour, décliné : la même vidéo sort en 3 versions avec 3 crochets différents (le test de crochet),
 *    plus le carrousel du dimanche et une story chaque jour tirés du même tournage ;
 *  - au moins 15 tests de crochets par semaine ; banque de 150 crochets, chacun testé une fois ;
 *  - règle du gagnant : le crochet qui retient le mieux une semaine revient 3 fois la semaine suivante ;
 *  - 5 familles de contenu ; chaque publication a son crochet et l'appel à l'action « Réserve l'essai gratuit ».
 *  Seulement le compte New Valkyria : les vidéos JP Coach (marque personnelle de JP) restent à part.
 *  Les publications vont dans jp_video_shoots (série « plan-90 », seedPlan90 dans content-repo.ts). */

import { CTA, formatOf, type FormatId } from "@/lib/shooting-guide-core";
import { laboTrialsOn, MAX_TRIAL_REELS_PER_DAY } from "@/lib/labo-formats";

export const PLAN90_START = "2026-11-30";
export const PLAN90_END = "2027-02-27";
export const PLAN90_SERIES = "plan-90";
export const PLAN90_CODE = "P3.2.25";
/** Jours du plan préparés à part : le jour 1 (lundi 30 nov.) se publie avec la matière tournée le 27 nov.
 *  (série « tournage-27-nov ») ; il n'est pas ajouté par seedPlan90. */
export const PLAN90_SEPARATE_DAYS = ["2026-11-30"];

/** Deux jours de tournage par semaine (agenda de JP, 28 nov. 2026) : le lundi, 4 vidéos (publiées du mardi au
 *  vendredi) ; le jeudi, 3 vidéos (publiées le samedi, le dimanche et le lundi). Chaque vidéo sort en 3 versions avec
 *  3 crochets : 7 vidéos = 21 publications par semaine. */
export const SHOOT_DAYS: { day: number; label: string; videos: number }[] = [
  { day: 1, label: "Lundi", videos: 4 },
  { day: 4, label: "Jeudi", videos: 3 }
];

/** Le jour 1 se publie avec la matière tournée le vendredi 27 nov. (série « tournage-27-nov »). */
export const DAY1_SHOOT = "2026-11-27";

/** Le jour de tournage d'une publication : le lundi de la semaine pour mardi à vendredi, sinon le jeudi d'avant. */
export function shootDayFor(date: string): string {
  if (date === PLAN90_START) return DAY1_SHOOT;
  const d = new Date(`${date}T12:00:00Z`);
  const day = d.getUTCDay();
  const back = day >= 2 && day <= 5 ? day - 1 : (day - 4 + 7) % 7;
  return new Date(d.getTime() - back * 86_400_000).toISOString().slice(0, 10);
}

export type Funnel = "haut" | "milieu" | "bas";
export const FUNNELS: { id: Funnel; label: string; goal: string; perWeek: number }[] = [
  { id: "haut", label: "Haut", goal: "Attirer des familles qui ne nous connaissent pas", perWeek: 9 },
  { id: "milieu", label: "Milieu", goal: "Convaincre celles qui nous suivent", perWeek: 9 },
  { id: "bas", label: "Bas", goal: "Faire réserver l'essai", perWeek: 3 }
];
export const funnelLabel = (f: string | null | undefined) => FUNNELS.find((x) => x.id === f)?.label ?? "";

export type Family = "educatif" | "demonstratif" | "coulisses" | "histoires" | "preuve";
export const FAMILIES: { id: Family; label: string; funnels: Funnel[]; angle: string; examples: string }[] = [
  { id: "educatif", label: "Éducatif", funnels: ["haut", "milieu"], angle: "Éducatif (un geste expliqué)", examples: "Un geste expliqué en 30 s, l'erreur que font 90 % des filles, un exercice à la maison (Valkyria Lab)" },
  { id: "demonstratif", label: "Démonstratif", funnels: ["haut", "milieu"], angle: "Preuve (avant/après, résultat)", examples: "Ball mastery en musique, défis, avant/après d'une fille" },
  { id: "coulisses", label: "Coulisses et éducateurs", funnels: ["haut", "milieu"], angle: "Coulisses d'une pratique", examples: "Une coach qui explique son exercice, la préparation d'une pratique" },
  { id: "histoires", label: "Histoires de joueuses", funnels: ["milieu", "bas"], angle: "Appartenance (Valkyria Family)", examples: "L'entrevue de la semaine, la championne du jour" },
  { id: "preuve", label: "Preuve et offre", funnels: ["bas"], angle: "Offre (évaluation gratuite, essai)", examples: "Témoignages de parents, progrès filmés, « Réserve l'essai », camps d'été" }
];
export const familyOf = (f: string | null | undefined) => FAMILIES.find((x) => x.id === f);

/* ── La banque de 150 crochets (les 3 premières secondes) ─────────────── */

export interface Hook {
  id: string;
  family: Family;
  text: string;
}

const HOOKS_BY_FAMILY: Record<Family, string[]> = {
  educatif: [
    "90 % des filles font cette erreur avec le ballon.",
    "Arrête de dire à ta fille de « frapper plus fort ».",
    "Le geste que les coachs regardent en premier chez une joueuse.",
    "Si ta fille fait ça, elle va perdre le ballon.",
    "3 touches par jour qui changent tout.",
    "Personne n'enseigne ça aux filles de 8 ans. Nous, oui.",
    "Ce que les meilleures font avant de recevoir le ballon.",
    "Pied faible ? Voici le truc.",
    "5 minutes dans le salon, pas besoin de terrain.",
    "Le geste le plus sous-estimé du soccer féminin.",
    "Ta fille regarde le ballon ? Elle devrait regarder ailleurs.",
    "Le truc des coachs pour un premier contact parfait.",
    "Pourquoi elle tombe quand elle change de direction.",
    "Ce n'est pas la force. C'est le pied d'appui.",
    "La passe ratée la plus fréquente chez les 8 à 12 ans.",
    "Un geste, 30 secondes, et elle le fait ce soir.",
    "Les filles qui font ça gardent le ballon plus longtemps.",
    "Elle court vite, mais elle perd le ballon ? Voici pourquoi.",
    "Le secret d'une bonne frappe tient dans la cheville.",
    "Arrête de lui dire « regarde le ballon ».",
    "Petite ou grande, ce geste marche pour toutes.",
    "Le geste qu'on travaille avant tous les autres.",
    "Trois erreurs au premier contact. Ta fille en fait combien ?",
    "Comment se retourner sans perdre le ballon.",
    "Le pied gauche, ça s'entraîne. Voici comment.",
    "Recevoir dos au jeu : l'erreur classique.",
    "La différence entre une bonne joueuse et une très bonne.",
    "Elle a peur du ballon aérien ? Commence par ça.",
    "Ce qu'une fille de 10 ans peut apprendre en une semaine.",
    "Un exercice, une chaise, aucun terrain.",
    "Le geste qui fait gagner un duel avant qu'il commence.",
    "On l'enseigne dès 6 ans. Voici pourquoi.",
    "Le bon réflexe quand une adversaire arrive en face.",
    "Plus de touches, moins de courses. Voici la règle.",
    "Ta fille frappe toujours à côté ? Regarde son pied d'appui.",
    "Le contrôle de la poitrine, expliqué simplement.",
    "La conduite de balle en 3 repères.",
    "Pourquoi on dit « petits touchers » à toutes nos filles.",
    "Le geste qu'elle peut pratiquer en attendant l'autobus.",
    "Ce qui se passe dans la tête d'une joueuse avant la passe.",
    "La feinte que toutes les filles devraient connaître.",
    "Un mur et 10 minutes : voici le programme.",
    "La plupart des parents ne voient pas cette erreur.",
    "Le placement du corps qui change tout.",
    "Comment aider ta fille à la maison, sans être coach.",
    "Le geste le plus simple est souvent le plus mal fait.",
    "Ballon collé au pied : voici la recette.",
    "Elle bloque le ballon ou elle l'oriente ? Grosse différence.",
    "Le truc pour ne plus frapper de la pointe.",
    "On a demandé à nos coachs le geste numéro 1.",
    "Trop de filles oublient ce geste. Pas les nôtres.",
    "Le pied faible en 5 minutes par jour.",
    "Changer de rythme, ça s'apprend.",
    "Ce que ta fille devrait savoir faire à 10 ans."
  ],
  demonstratif: [
    "Elle a 9 ans. Regarde ses pieds.",
    "50 touches en 30 secondes. Ta fille peut-elle battre ça ?",
    "Même fille, même geste, 3 mois plus tard.",
    "On a filmé tout le groupe en même temps.",
    "Attends la fin.",
    "Ce n'est pas du talent. C'est de la répétition.",
    "La coach contre les filles : qui gagne ?",
    "Regarde ce ballon : il ne quitte jamais son pied.",
    "Au ralenti, on voit tout.",
    "Le défi que nos filles réussissent, et les parents non.",
    "Regarde ses pieds, pas son visage.",
    "Elle a commencé en septembre. Voici aujourd'hui.",
    "Le défi de la semaine : qui fait mieux ?",
    "Ce geste a pris 8 semaines. Voici le résultat.",
    "Elles ont toutes réussi. Même la plus petite.",
    "Compte les touches avec nous.",
    "Une fille, un ballon, 20 secondes de contrôle.",
    "On a chronométré tout le groupe.",
    "Le geste de la semaine, réussi du premier coup.",
    "Personne ne croyait qu'elle y arriverait.",
    "Les petites contre les grandes : le défi.",
    "Ça, c'est 3 mois de ball mastery.",
    "Essaie de suivre le ballon des yeux.",
    "Le moment où tout le groupe a réussi.",
    "Elle a raté 20 fois. Regarde la 21e.",
    "Ta fille peut-elle faire ça ? Essayez ce soir.",
    "On a filmé la même fille chaque semaine.",
    "Le défi que les parents ratent toujours.",
    "Un exercice, 12 filles, aucun ballon perdu.",
    "Le plus beau geste de la pratique.",
    "Les touches les plus rapides du groupe.",
    "Avant, elle cherchait le ballon. Maintenant, elle le garde.",
    "On a lancé un défi à une coach. Elle a perdu.",
    "Le ballon au pied pendant tout l'exercice.",
    "Le résultat de 10 minutes par jour."
  ],
  coulisses: [
    "Il est 17 h 30, le gymnase est vide.",
    "Ce que tu ne vois pas avant une pratique.",
    "Pourquoi nos coachs prennent des notes sur chaque fille.",
    "Voici ce qu'une coach dit après une erreur.",
    "On évalue chaque fille, chaque semaine. Voici pourquoi.",
    "La dernière minute de chaque pratique.",
    "Le moment préféré de nos coachs.",
    "Des équipes où personne n'est choisie en dernier.",
    "Ce qu'on teste cette semaine.",
    "Une pratique Valkyria en 30 secondes.",
    "Une pratique se prépare des jours d'avance.",
    "Ce que nos coachs regardent pendant l'exercice.",
    "Le plan de la pratique, minute par minute.",
    "Pourquoi chaque fille a sa fiche."
  ],
  histoires: [
    "Il y a 3 mois, elle n'avait jamais touché un ballon.",
    "Elle était gênée au début. Écoute-la maintenant.",
    "Pourquoi elle voulait une équipe juste de filles.",
    "Sa réponse nous a donné des frissons.",
    "Elle a un message pour les filles qui hésitent.",
    "Son geste préféré, en 10 secondes.",
    "Ce qu'elle dirait à la fille qu'elle était en septembre.",
    "Sa maman ne s'attendait pas à ça.",
    "La championne de la semaine, et pourquoi.",
    "Elle a 7 ans et elle a déjà un objectif.",
    "Elle ne voulait pas venir. Maintenant, elle ne veut plus partir.",
    "Sa première passe réussie, on s'en souvient encore.",
    "Ce qu'elle a dit à sa coach après la pratique.",
    "Elle a trouvé sa place ici.",
    "Ses amies sont devenues ses coéquipières.",
    "Son papa raconte le changement.",
    "Elle a 10 ans et elle veut devenir coach.",
    "Pourquoi elle arrive toujours la première.",
    "Le jour où elle a osé.",
    "Pourquoi les parents choisissent New Valkyria."
  ],
  preuve: [
    "8,8 sur 10 de plaisir : ce sont nos familles qui le disent.",
    "Ta fille hésite ? La première pratique est gratuite.",
    "Voici exactement ce qui se passe à un essai.",
    "Ce que les parents nous disent après un mois.",
    "On garde quelques places d'essai chaque semaine.",
    "Pas besoin d'avoir déjà joué.",
    "Le cadeau qui bouge : un essai gratuit.",
    "Ce que ta fille reçoit à New Valkyria, en 20 secondes.",
    "Une académie 100 % filles, près de chez toi.",
    "Les camps d'été 2027 s'en viennent.",
    "La première pratique ne coûte rien.",
    "Les parents nous posent tous la même question.",
    "Voici ce que ta fille fera à son premier essai.",
    "Une académie juste pour les filles, ça existe.",
    "Un ballon par fille, dès la première minute.",
    "Ce que les familles disent après un mois chez nous.",
    "Elle n'a jamais joué ? Parfait.",
    "Tu te demandes si c'est pour ta fille ? Viens voir.",
    "Ce qu'un bulletin New Valkyria montre aux parents.",
    "Janvier, c'est le bon moment pour essayer.",
    "Pourquoi nos familles reviennent chaque saison.",
    "L'essai gratuit, étape par étape.",
    "Aucun engagement, juste une pratique.",
    "Des coachs formées, une méthode, des progrès filmés.",
    "Ta fille peut commencer en cours de saison.",
    "Réserve maintenant, essaie cette semaine.",
    "Les inscriptions de l'été 2027 ouvrent bientôt."
  ]
};

const FAMILY_ORDER: Family[] = ["educatif", "demonstratif", "coulisses", "histoires", "preuve"];

/** Crochets ajoutés le 10 déc. 2026 : les coulisses de l'avant-après (le mercredi, version C) en demandent un de plus
 *  par semaine. */
const HOOKS_ADDED: Partial<Record<Family, string[]>> = {
  coulisses: [
    "Un cône, un trépied, 30 secondes : voici notre protocole.",
    "Pourquoi on filme seulement les pieds de nos joueuses.",
    "Ce que notre caméraman filme à chaque pratique.",
    "On compte chaque touche. Pour vrai.",
    "Le même endroit, le même angle, chaque fois. Voici pourquoi.",
    "Ce qui se passe avant qu'on appuie sur « enregistrer ».",
    "Comment on prépare une pratique de 90 minutes.",
    "Ce qu'une coach regarde pendant le ball mastery.",
    "On ne filme jamais un visage sans permission. Voici comment on fait.",
    "La partie de la pratique que les parents ne voient jamais.",
    "Pourquoi chaque fille a sa fiche vidéo.",
    "Le moment préféré de nos coachs dans une pratique.",
    "Trente secondes chrono : comment on mesure le progrès."
  ]
};

/** La banque, dans l'ordre où on les teste : une famille après l'autre (C01 à C50 comme avant), puis la suite des
 *  familles qui en ont encore. Chaque famille en a autant que ses tournages en demandent (voir buildPlan90). */
export const HOOK_BANK: Hook[] = (() => {
  const out: Hook[] = [];
  const longest = Math.max(...FAMILY_ORDER.map((f) => HOOKS_BY_FAMILY[f].length));
  for (let round = 0; round < longest; round++)
    for (const family of FAMILY_ORDER) {
      const text = HOOKS_BY_FAMILY[family][round];
      if (text) out.push({ id: `C${String(out.length + 1).padStart(3, "0")}`, family, text });
    }
  // Ajoutés le 10 déc. 2026 (stratégie avant-après) : à la suite, pour ne jamais renuméroter un crochet déjà testé.
  for (const family of FAMILY_ORDER) for (const text of HOOKS_ADDED[family] ?? []) out.push({ id: `C${String(out.length + 1).padStart(3, "0")}`, family, text });
  return out;
})();

/** Les crochets d'une famille, pour la page (banque groupée). */
export const hooksOf = (family: Family) => HOOK_BANK.filter((h) => h.family === family);

/* ── Les sujets de chaque jour de la semaine ──────────────────────────── */

interface Topic {
  title: string;
  hook: string;
  message: string;
  format?: FormatId;
  family?: Family;
  angle?: string;
}

/** Un jour de la semaine = une place fixe dans l'entonnoir (0 = dimanche) ; ses 3 publications y restent. Le samedi alterne démonstratif
 *  (avant/après) et histoires de joueuses. */
const DAY_SLOT: Record<number, { funnel: Funnel; family: Family; format: FormatId }> = {
  0: { funnel: "bas", family: "preuve", format: "carrousel" },
  1: { funnel: "haut", family: "educatif", format: "reel30" },
  2: { funnel: "milieu", family: "coulisses", format: "reel30" },
  3: { funnel: "haut", family: "demonstratif", format: "reel30" },
  4: { funnel: "milieu", family: "histoires", format: "entrevue" },
  5: { funnel: "haut", family: "educatif", format: "lab" },
  6: { funnel: "milieu", family: "demonstratif", format: "avant_apres" }
};

const TOPICS: Record<number, Topic[]> = {
  // Lundi : un geste expliqué en 30 secondes.
  1: [
    { title: "Le contrôle orienté en 30 secondes", hook: "Ta fille arrête le ballon, puis elle le perd ? Regarde ça.", message: "Un bon premier contact envoie le ballon là où on veut aller." },
    { title: "L'erreur que font 90 % des filles au premier contact", hook: "90 % des filles font cette erreur au premier contact.", message: "On reçoit le ballon avec un pied souple, pas un pied raide." },
    { title: "Frapper avec le coup de pied : 3 repères", hook: "Elle frappe de la pointe ? Voici 3 repères simples.", message: "Pied d'appui à côté du ballon, cheville bloquée, on frappe au centre." },
    { title: "Le crochet intérieur pour se retourner", hook: "Un seul geste pour sortir de la pression.", message: "Le crochet intérieur permet de changer de direction sans perdre le ballon." },
    { title: "Regarder avant de recevoir", hook: "Les meilleures font ceci AVANT de toucher le ballon.", message: "Un coup d'œil avant la passe, et on sait déjà quoi faire." },
    { title: "La semelle : garder le ballon collé", hook: "Pourquoi le ballon s'éloigne toujours de son pied ?", message: "La semelle garde le ballon près du corps dans les petits espaces." },
    { title: "Le premier pas explosif", hook: "La vitesse, ce n'est pas juste les jambes.", message: "Un premier pas court et rapide fait gagner le duel." },
    { title: "Protéger le ballon avec son corps", hook: "Petite, mais impossible à déposséder.", message: "Le corps entre l'adversaire et le ballon, les bras pour sentir." },
    { title: "La passe à une touche en mouvement", hook: "Elle passe bien à l'arrêt. Et en courant ?", message: "Orienter les hanches vers la cible avant que le ballon arrive." },
    { title: "La feinte de frappe", hook: "La feinte la plus simple, et la plus efficace.", message: "On arme la frappe, on passe le pied au-dessus, on repart de l'autre côté." },
    { title: "La conduite en petits touchers", hook: "Grands touchers, ballon perdu. Regarde la différence.", message: "Un toucher à chaque pas : le ballon reste à soi." },
    { title: "Ouvrir le corps pour recevoir", hook: "Elle reçoit dos au jeu ? Un pas change tout.", message: "De côté, on voit le terrain et on reçoit vers l'avant." }
  ],
  // Mardi : coulisses et éducateurs.
  2: [
    { title: "Avant que les filles arrivent", hook: "Il est 17 h 30, le gymnase est vide. Voici ce qu'on fait.", message: "Chaque pratique est préparée d'avance, exercice par exercice." },
    { title: "Une coach explique son exercice en 20 secondes", hook: "Voici pourquoi on fait cet exercice.", message: "Chaque exercice a un but précis, choisi pour le thème de la semaine." },
    { title: "Pourquoi on évalue chaque fille après chaque pratique", hook: "Pourquoi nos coachs prennent des notes sur chaque fille.", message: "Chaque fille est suivie : c'est ce qui donne le bulletin du 15 décembre." },
    { title: "La causerie de fin de pratique", hook: "La dernière minute de chaque pratique.", message: "On finit toujours ensemble : ce qu'on a appris et ce qu'on travaille à la maison." },
    { title: "Ce que nos coachs se disent après une pratique", hook: "Ce que tu ne vois pas après une pratique.", message: "Après chaque pratique, les coachs notent ce qui a marché et ce qu'on change." },
    { title: "Nouvelle année : les objectifs de nos coachs", hook: "2027 : ce que nos coachs veulent voir chez vos filles.", message: "Chaque coach a des objectifs pour son groupe, partagés avec les familles." },
    { title: "Le matériel d'une pratique Valkyria", hook: "Un ballon par fille. Toujours.", message: "Un ballon par joueuse, dès la première minute : c'est notre façon de faire." },
    { title: "Des équipes où personne n'est choisie en dernier", hook: "Des équipes où personne n'est choisie en dernier.", message: "Le site prépare des équipes nouvelles à chaque pratique, pour que toutes jouent avec toutes." },
    { title: "La capitaine du jour", hook: "Chaque fille sera capitaine. Voici sa mission.", message: "La capitaine change à chaque pratique : chaque fille apprend à mener." },
    { title: "Une journée avec nos éducateurs", hook: "Une pratique Valkyria en 30 secondes.", message: "Des éducateurs formés, une méthode commune, des filles au centre." },
    { title: "Le laboratoire des coachs", hook: "Ce qu'on teste cette semaine.", message: "Nos coachs testent de nouveaux exercices et gardent seulement ceux qui marchent." },
    { title: "Pourquoi le ballon au pied dès la 1re minute", hook: "Pas de tours de terrain chez nous. Voici pourquoi.", message: "Plus de touches de ballon, plus de progrès, plus de plaisir." },
    { title: "Rencontre une éducatrice", hook: "Pourquoi elle a choisi de coacher des filles.", message: "Nos éducatrices sont des modèles pour nos joueuses." }
  ],
  // Mercredi : démonstratif, ball mastery et défis.
  3: [
    { title: "Ball mastery en musique", hook: "Regarde ce ballon : il ne quitte jamais son pied.", message: "Le ball mastery, chaque semaine, c'est ce qui rend nos filles à l'aise avec le ballon." },
    { title: "Défi : 50 touches de semelle en 30 secondes", hook: "50 touches en 30 secondes. Ta fille peut-elle battre ça ?", message: "Un défi simple à refaire à la maison." },
    { title: "Le geste de la semaine au ralenti", hook: "Au ralenti, on voit tout.", message: "Le geste de la semaine, décortiqué." },
    { title: "Défi des Fêtes : combien de jongles ?", hook: "Défi des Fêtes : combien de jongles pour ta fille ?", message: "Un défi pour bouger pendant le congé, filmé avec les filles avant Noël." },
    { title: "Les plus beaux moments de décembre", hook: "Attends la fin.", message: "Un mois de pratiques en 30 secondes." },
    { title: "Défi : le slalom chronométré", hook: "Le slalom en moins de 10 secondes ?", message: "Conduite de balle et vitesse, chronométrées." },
    { title: "Tout le groupe en même temps", hook: "On a filmé tout le groupe en même temps.", message: "Le ball mastery filmé à 360° : chaque fille, chaque touche." },
    { title: "1 contre 1 : qui garde le ballon ?", hook: "Elle a 9 ans. Regarde ses pieds.", message: "Le duel, c'est là que la confiance se voit." },
    { title: "La coach contre les filles", hook: "La coach contre les filles : qui gagne ?", message: "Un défi entre les filles et leur coach, pour le plaisir." },
    { title: "Le geste le plus difficile de la saison", hook: "Ce n'est pas du talent. C'est de la répétition.", message: "Un geste raté en septembre, réussi en février." },
    { title: "Défi de la Saint-Valentin : la passe parfaite", hook: "La passe parfaite à ta partenaire, du premier coup ?", message: "Une passe précise, un défi en duo." },
    { title: "Les petites au ballon", hook: "Elles ont 6 ans. Elles ont déjà le ballon collé au pied.", message: "On commence le ballon au pied dès les plus petites." },
    { title: "3 mois de ball mastery en 30 secondes", hook: "3 mois de touches en 30 secondes.", message: "Ce que la répétition fait en un trimestre." }
  ],
  // Jeudi : histoires de joueuses (l'entrevue de la semaine dès la mi-décembre).
  4: [
    { title: "La championne de la semaine", hook: "La championne de la semaine, et pourquoi.", message: "Chaque semaine, une fille est mise de l'avant pour son effort.", format: "reel30" },
    { title: "La championne de la semaine", hook: "Elle n'a rien lâché cette semaine.", message: "Ce qu'on récompense : l'effort, l'attitude, l'aide aux autres.", format: "reel30" },
    { title: "Entrevue de la semaine n°1 (une débutante)", hook: "Il y a 3 mois, elle n'avait jamais touché un ballon.", message: "On peut commencer à tout âge : elle le prouve." },
    { title: "Entrevue de la semaine n°2 (une avancée)", hook: "Son geste préféré, en 10 secondes.", message: "Ce qu'elle aime à l'académie, et ce qu'elle vise." },
    { title: "Entrevue de la semaine n°3 (une petite)", hook: "Elle a 7 ans et elle a déjà un objectif.", message: "Les petites aussi ont leurs rêves de soccer." },
    { title: "Entrevue de la semaine n°4 (une grande)", hook: "Ce qu'elle dirait à la fille qu'elle était en septembre.", message: "Le chemin parcouru depuis le début de la saison." },
    { title: "Entrevue de la semaine n°5 (une débutante)", hook: "Elle était gênée au début. Écoute-la maintenant.", message: "La confiance, ça se construit, pratique après pratique." },
    { title: "Entrevue de la semaine n°6 (une avancée)", hook: "Pourquoi elle voulait une équipe juste de filles.", message: "Entre filles, on ose plus." },
    { title: "Entrevue de la semaine n°7 (une petite)", hook: "Sa réponse nous a donné des frissons.", message: "Les mots d'une joueuse sur ce qu'elle vit à l'académie." },
    { title: "Entrevue de la semaine n°8 (une grande)", hook: "Elle a un message pour les filles qui hésitent.", message: "Une joueuse parle directement aux filles qui n'osent pas encore." },
    { title: "Entrevue de la semaine n°9 (une débutante)", hook: "Sa maman ne s'attendait pas à ça.", message: "Une joueuse et son parent racontent le changement." },
    { title: "Entrevue de la semaine n°10 (une avancée)", hook: "Son meilleur moment de la saison.", message: "Le moment qu'elle n'oubliera pas." },
    { title: "Entrevue de la semaine n°11 (une petite)", hook: "Pourquoi elle a hâte au lundi.", message: "Le plaisir d'abord : c'est ce qui la fait revenir." }
  ],
  // Vendredi : un exercice à faire à la maison (Valkyria Lab).
  5: [
    { title: "À la maison : la semelle dans le salon", hook: "5 minutes dans le salon, pas besoin de terrain.", message: "Un exercice du Valkyria Lab à faire chaque jour." },
    { title: "À la maison : le mur, ton meilleur partenaire", hook: "Un mur, un ballon, 10 minutes.", message: "Passes et contrôles contre un mur, comme à la pratique." },
    { title: "À la maison : jongler avec un ballon mou", hook: "Pas de ballon de soccer à la maison ? Pas grave.", message: "Les jongles s'apprennent avec n'importe quel ballon." },
    { title: "Pendant les Fêtes : 10 minutes par jour", hook: "Le congé, sans perdre ses touches.", message: "Une petite routine pour garder le ballon au pied pendant les Fêtes." },
    { title: "Le défi de janvier : 31 jours de touches", hook: "31 jours, 100 touches par jour. Tu embarques ?", message: "Un défi d'un mois, à cocher chaque jour." },
    { title: "À la maison : la conduite en 8 autour de 2 chaises", hook: "Deux chaises, un ballon : l'exercice parfait.", message: "La conduite en 8 travaille les deux pieds." },
    { title: "À la maison : contrôle et passe contre le mur", hook: "Contrôle, passe, recommence. 3 minutes.", message: "Le premier contact s'améliore à la maison aussi." },
    { title: "À la maison : petits espaces, ballon collé", hook: "Dans un corridor ? Encore mieux.", message: "Les petits espaces obligent les petits touchers." },
    { title: "À la maison : l'échelle en ruban adhésif", hook: "Du ruban adhésif au sol, et c'est parti.", message: "Coordination et vitesse des pieds, sans matériel." },
    { title: "À la maison : le pied faible", hook: "Pied faible ? Voici le truc.", message: "5 minutes par jour sur le pied faible changent tout en un mois." },
    { title: "À la maison : la routine avant l'école", hook: "5 minutes avant l'autobus.", message: "Une routine courte, tous les matins." },
    { title: "À la maison : jouer avec maman ou papa", hook: "Le défi que nos filles réussissent, et les parents non.", message: "Un exercice à faire en famille." },
    { title: "À la maison : le test de fin de mois", hook: "Combien de touches en 30 secondes ce mois-ci ?", message: "On se mesure chaque mois pour voir le progrès." }
  ],
  // Samedi : démonstratif avant/après (semaines paires) ou histoires (semaines impaires).
  6: [
    { title: "Avant / après : le même geste, septembre et décembre", hook: "Même fille, même geste, 3 mois plus tard.", message: "La preuve en images de ce que la répétition donne." },
    { title: "Une maman raconte la première pratique de sa fille", hook: "Sa première pratique, racontée par sa maman.", message: "La peur du premier jour, puis le sourire.", family: "histoires", format: "entrevue" },
    { title: "Avant / après : le contrôle de balle", hook: "Le ballon rebondissait partout. Plus maintenant.", message: "Le premier contact, avant et après 3 mois." },
    { title: "Le plus beau moment de 2026 de nos joueuses", hook: "On leur a demandé leur plus beau moment de 2026.", message: "Les souvenirs de l'année, dits par nos filles.", family: "histoires", format: "reel30" },
    { title: "Avant / après : la conduite de balle", hook: "Regarde ses pieds en septembre. Puis aujourd'hui.", message: "La conduite de balle, avant et après." },
    { title: "Sœurs à l'académie", hook: "Deux sœurs, deux groupes, une même passion.", message: "À New Valkyria, c'est souvent une histoire de famille.", family: "histoires", format: "reel30" },
    { title: "Avant / après : la jongle", hook: "3 jongles en septembre. Combien maintenant ?", message: "La jongle, le progrès le plus facile à voir." },
    { title: "Pourquoi une équipe 100 % filles", hook: "Une équipe juste de filles : les parents nous disent pourquoi.", message: "Ce que les filles et leurs parents disent de l'académie 100 % filles.", family: "histoires", format: "entrevue" },
    { title: "Avant / après : le pied faible", hook: "Son pied gauche en septembre. Et maintenant ?", message: "Le pied faible, avant et après." },
    { title: "Une débutante de 11 ans raconte", hook: "Commencer à 11 ans ? Elle l'a fait.", message: "Il n'est jamais trop tard pour commencer.", family: "histoires", format: "entrevue" },
    { title: "Avant / après : le contrôle orienté", hook: "Même fille, même exercice, 5 mois d'écart.", message: "Le contrôle orienté, avant et après." },
    { title: "Ce que le soccer lui a donné", hook: "Ce n'est pas juste du soccer. C'est de la confiance.", message: "La confiance gagnée sur le terrain se voit ailleurs aussi.", family: "histoires", format: "reel30" },
    { title: "Avant / après : la saison en 30 secondes", hook: "Une saison en 30 secondes.", message: "Le progrès de nos filles, de septembre à février." }
  ],
  // Dimanche : preuve et offre, le bas de l'entonnoir.
  0: [
    { title: "Comment se passe un essai gratuit", hook: "Voici exactement ce qui se passe à un essai.", message: "L'arrivée, la pratique, le mot de la coach : rien à prévoir sauf des espadrilles." },
    { title: "8,8 sur 10 de plaisir selon nos familles", hook: "8,8 sur 10 de plaisir : ce sont nos familles qui le disent.", message: "Les résultats de nos sondages aux familles." },
    { title: "Le cadeau de Noël qui bouge", hook: "Le cadeau qui bouge : un essai gratuit.", message: "Offrir une première pratique pour commencer l'année." },
    { title: "2026 à l'académie en chiffres", hook: "Une année à New Valkyria en 6 chiffres.", message: "Ce que nos filles ont vécu cette année." },
    { title: "Janvier : se joindre en cours de saison", hook: "Nouvelle année, nouveau sport ?", message: "On peut se joindre en cours de saison : la première pratique est gratuite." },
    { title: "Un parent raconte ce qui a changé", hook: "Ce que les parents nous disent après un mois.", message: "Le témoignage d'un parent, en ses mots.", format: "reel30", angle: "Témoignage d'un parent" },
    { title: "Les questions des parents avant l'essai", hook: "Pas besoin d'avoir déjà joué.", message: "Les 6 questions qu'on nous pose le plus, avec nos réponses." },
    { title: "Camps de jour de l'été 2027", hook: "Les camps d'été 2027 s'en viennent.", message: "Les camps d'été de New Valkyria : les dates et comment être avertie en premier." },
    { title: "Sa progression en 4 mois", hook: "4 mois à l'académie, en images.", message: "Une fille, son bulletin et ses vidéos de progrès.", format: "avant_apres", angle: "Preuve (avant/après, résultat)" },
    { title: "Valkyria Été 2027", hook: "L'été 2027 se prépare maintenant.", message: "Ce qui s'en vient pour l'été, et l'essai pour commencer dès maintenant." },
    { title: "Ce que ta fille reçoit à New Valkyria", hook: "Ce que ta fille reçoit à New Valkyria, en 20 secondes.", message: "Un ballon par fille, des coachs formées, un bulletin, des vidéos de progrès." },
    { title: "Une famille raconte en vidéo", hook: "On a laissé la parole à une famille.", message: "Un témoignage vidéo d'une famille de l'académie.", format: "reel30", angle: "Témoignage d'un parent" },
    { title: "Merci pour ces 3 mois", hook: "90 jours, 270 publications. Merci.", message: "Le bilan de l'hiver et la place pour essayer en mars." }
  ]
};

/** Les sujets suivent leur jour de la semaine à partir du 1er déc. (fêtes et saisons à leur place) ; le jour 1
 *  (lundi 30 nov.) a son sujet à lui, tourné le 27 nov. */
const TOPIC_ORIGIN = "2026-12-01";
const LAUNCH_TOPICS: Record<string, Topic> = {
  "2026-11-30": { title: "Jour 1 : la semelle à la maison", hook: "Ta fille a 5 minutes ? Voici l'exercice.", message: "Un exercice du Valkyria Lab, à faire dans le salon dès ce soir." }
};

/* ── Réalignement sur la stratégie avant-après (JP, 10 déc. 2026, docs/strategie/strategie-contenu-avant-apres-2027.md) ── */

/** À partir du lundi 14 déc. 2026, les sujets suivent les 5 piliers de la stratégie ; avant, rien ne change. */
export const REALIGN_FROM = "2026-12-14";
/** Vacances des Fêtes, sans pratique : on publie la banque des tournages de décembre et le défi des Fêtes du Lab. */
export const HOLIDAYS = { from: "2026-12-21", to: "2027-01-03" };
/** La banque des Fêtes se tourne le jeudi 17 déc. ; JP filme toutes les routines du défi des Fêtes le lundi 21 déc. */
export const HOLIDAY_BANK_SHOOT = "2026-12-17";
export const HOLIDAY_LAB_SHOOT = "2026-12-21";
/** La promesse publique (on vise 10 semaines en interne). */
export const PUBLIC_PROMISE = "En 20 semaines, ta fille est à l'aise avec le ballon. On te le prouve en vidéo.";
export const PROMISE_FROM = "2027-02-01";

/** Les 5 piliers (section 3 de la stratégie) et leur part des 21 publications de la semaine. */
export const PILLARS: { id: string; label: string; family: Family; share: number; perWeek: number }[] = [
  { id: "avant-apres", label: "Avant-après (preuve)", family: "demonstratif", share: 25, perWeek: 5 },
  { id: "educatif", label: "Éducatif et à la maison (Valkyria Lab)", family: "educatif", share: 30, perWeek: 6 },
  { id: "coulisses", label: "Coulisses de la méthode", family: "coulisses", share: 20, perWeek: 4 },
  { id: "histoires", label: "Histoires (entrevues cosy)", family: "histoires", share: 15, perWeek: 3 },
  { id: "invitation", label: "Invitation (essai, été, Amène ton amie)", family: "preuve", share: 10, perWeek: 3 }
];
export const pillarOf = (family: string | null | undefined) => PILLARS.find((p) => p.family === family);

/** Les campagnes « Amène ton amie » (section 7) : l'annonce aux familles, puis la semaine même. */
export const BRING_A_FRIEND = [
  { n: 1, label: "Rentrée de janvier", announce: "2027-01-11", from: "2027-01-25", to: "2027-01-31" },
  { n: 2, label: "Printemps", announce: "2027-03-08", from: "2027-03-22", to: "2027-03-28" }
];

/** Une place par jour à partir du 14 déc. : le mercredi et le samedi deviennent l'avant-après ; le jeudi, les histoires. */
const DAY_SLOT_REALIGNED: Record<number, { funnel: Funnel; family: Family; format: FormatId }> = {
  0: { funnel: "bas", family: "preuve", format: "carrousel" },
  1: { funnel: "haut", family: "educatif", format: "reel30" },
  2: { funnel: "milieu", family: "coulisses", format: "reel30" },
  3: { funnel: "haut", family: "demonstratif", format: "avant_apres" },
  4: { funnel: "milieu", family: "histoires", format: "entrevue" },
  5: { funnel: "haut", family: "educatif", format: "lab" },
  6: { funnel: "milieu", family: "demonstratif", format: "avant_apres" }
};

/** Les sujets à partir du 14 déc., semaine par semaine (indice 0 = la semaine du lundi 14 déc. ; le dimanche 20 déc.
 *  est l'indice 0 du dimanche). */
const TOPICS_REALIGNED: Record<number, Topic[]> = {
  // Lundi : un geste expliqué (pendant les Fêtes : le défi des Fêtes du Valkyria Lab).
  1: [
    { title: "Le geste de l'avant-après : Two Cones Vertical", hook: "Le geste qu'on va filmer chez chaque fille cette semaine.", message: "Two Cones Vertical, expliqué en 30 secondes : c'est le geste de notre avant-après." },
    { title: "Défi des Fêtes Valkyria Lab, jour 1 : la semelle dans le salon", hook: "Défi des Fêtes : une routine par jour, 10 minutes.", message: "Le défi des Fêtes du Valkyria Lab commence : une routine maison par jour, une story chaque jour.", format: "lab" },
    { title: "Défi des Fêtes Valkyria Lab, jour 8 : le pied faible", hook: "Jour 8 du défi : on passe au pied faible.", message: "Une routine pour le pied faible, à faire dans le salon pendant le congé.", format: "lab" },
    { title: "L'erreur au premier contact, après les Fêtes", hook: "Le premier contact après 2 semaines de congé.", message: "On reprend avec un pied souple : le ballon reste à soi." },
    { title: "Regarder avant de recevoir", hook: "Les meilleures font ceci AVANT de toucher le ballon.", message: "Un coup d'œil avant la passe, et on sait déjà quoi faire." },
    { title: "La semelle intérieur-extérieur en 3 repères", hook: "Le geste que même une débutante réussit en une semaine.", message: "Le 2e geste de notre avant-après, expliqué simplement." },
    { title: "Le crochet intérieur pour se retourner", hook: "Un seul geste pour sortir de la pression.", message: "Le crochet intérieur permet de changer de direction sans perdre le ballon." },
    { title: "Protéger le ballon avec son corps", hook: "Petite, mais impossible à déposséder.", message: "Le corps entre l'adversaire et le ballon, les bras pour sentir." },
    { title: "La conduite en petits touchers", hook: "Grands touchers, ballon perdu. Regarde la différence.", message: "Un toucher à chaque pas : le ballon reste à soi." },
    { title: "Frapper avec le coup de pied : 3 repères", hook: "Elle frappe de la pointe ? Voici 3 repères simples.", message: "Pied d'appui à côté du ballon, cheville bloquée, on frappe au centre." },
    { title: "Ouvrir le corps pour recevoir", hook: "Elle reçoit dos au jeu ? Un pas change tout.", message: "De côté, on voit le terrain et on reçoit vers l'avant." }
  ],
  // Mardi : les coulisses de la méthode.
  2: [
    { title: "Semaine 0 : pourquoi on filme les pieds de chaque fille", hook: "Cette semaine, on filme les pieds de toutes nos joueuses.", message: "Le début de l'avant-après : chaque fille, le même geste, le même angle, 30 secondes." },
    { title: "Une pratique Valkyria en 30 secondes", hook: "Une pratique Valkyria en 30 secondes.", message: "Des éducateurs formés, une méthode commune, des filles au centre (tourné avant les Fêtes)." },
    { title: "Les plus beaux moments de décembre", hook: "Attends la fin.", message: "Un mois de pratiques en 30 secondes (tourné avant les Fêtes)." },
    { title: "Nouvelle année : les objectifs de nos coachs", hook: "2027 : ce que nos coachs veulent voir chez vos filles.", message: "Chaque coach a des objectifs pour son groupe, partagés avec les familles." },
    { title: "Le thème de la semaine, expliqué par la coach", hook: "Voici pourquoi on fait cet exercice.", message: "Chaque exercice a un but précis, choisi pour le thème de la semaine." },
    { title: "Rencontre une éducatrice", hook: "Pourquoi elle a choisi de coacher des filles.", message: "Nos éducatrices mènent la pratique : des modèles pour nos joueuses." },
    { title: "Comment on accueille une amie à l'essai", hook: "Sa première pratique, avec sa meilleure amie.", message: "Amène ton amie : comment on accueille une fille qui vient essayer avec son amie." },
    { title: "Le plan d'une pratique, minute par minute", hook: "Il est 17 h 30, le gymnase est vide. Voici ce qu'on fait.", message: "Chaque pratique est préparée d'avance, exercice par exercice." },
    { title: "Des équipes où personne n'est choisie en dernier", hook: "Des équipes où personne n'est choisie en dernier.", message: "Le site prépare des équipes nouvelles à chaque pratique, pour que toutes jouent avec toutes." },
    { title: "Une coach qui corrige un geste", hook: "Ce que la coach voit, et que tu ne vois pas.", message: "Une correction, un geste qui change, en 20 secondes." },
    { title: "Le laboratoire des coachs", hook: "Ce qu'on teste cette semaine.", message: "Nos coachs testent de nouveaux exercices et gardent seulement ceux qui marchent." }
  ],
  // Mercredi : l'avant-après (version C : ses coulisses).
  3: [
    { title: "Semaine 0 : on compte ses touches en 30 secondes", hook: "On filme ses pieds aujourd'hui. On revient dans quelques semaines.", message: "Le départ de l'avant-après : 30 secondes, on compte les touches propres. Le chiffre est vrai." },
    { title: "Combien de touches en 30 secondes ?", hook: "Combien de touches en 30 secondes pour ta fille ?", message: "Le test de la semaine 0, à refaire à la maison pendant les Fêtes (tourné avant les Fêtes)." },
    { title: "Défi des Fêtes : compte tes touches", hook: "Défi des Fêtes : bats ton chiffre de décembre.", message: "Le même test de 30 secondes, à la maison (tourné avant les Fêtes)." },
    { title: "Septembre et janvier : le même geste", hook: "Même fille, même geste, 4 mois plus tard.", message: "Les filles qui avaient une vidéo de début de saison : le premier vrai avant-après." },
    { title: "Avant-après : la semelle intérieur-extérieur", hook: "Regarde ses pieds en septembre. Puis aujourd'hui.", message: "Le 2e geste signature, avant et après." },
    { title: "Le chiffre qui ne ment pas", hook: "Ses touches en 30 secondes, en septembre puis en janvier.", message: "On montre le vrai nombre de touches, compté à chaque prise." },
    { title: "La semaine 0 de son amie", hook: "Son amie est venue essayer. On a filmé ses pieds.", message: "Amène ton amie : chaque amie a sa vidéo semaine 0, comme nos joueuses." },
    { title: "Avant-après : Two Cones Vertical", hook: "Le même exercice, filmé du même endroit.", message: "Le 1er geste signature, avant et après." },
    { title: "5 filles, 5 avant-après", hook: "Cinq filles. Le même geste. Regarde la différence.", message: "Une compilation : pieds et ballon seulement." },
    { title: "Ce que la répétition fait en quelques semaines", hook: "Ce n'est pas du talent. C'est de la répétition.", message: "Un geste raté en décembre, réussi en février." },
    { title: "Avant-après : le geste de fin de programme", hook: "Le geste le plus difficile du programme. Avant, puis maintenant.", message: "Le 3e geste signature, choisi par JP." }
  ],
  // Jeudi : les histoires (entrevues cosy dès le 21 janv.).
  4: [
    { title: "La championne de la semaine", hook: "La championne de la semaine, et pourquoi.", message: "Chaque semaine, une fille est mise de l'avant pour son effort.", format: "reel30" },
    { title: "Le plus beau moment de 2026 de nos joueuses", hook: "On leur a demandé leur plus beau moment de 2026.", message: "Les souvenirs de l'année, dits par nos filles (tourné avant les Fêtes, filles autorisées ou de dos).", format: "reel30" },
    { title: "Ce qu'elles souhaitent pour 2027", hook: "Leur souhait de soccer pour 2027.", message: "Les objectifs de nos filles pour l'année (tourné avant les Fêtes).", format: "reel30" },
    { title: "Sœurs à l'académie", hook: "Deux sœurs, deux groupes, une même passion.", message: "À New Valkyria, c'est souvent une histoire de famille.", format: "reel30" },
    { title: "Le tournoi de fin de pratique : elles adorent ça", hook: "Écoute ce qui se passe à la fin d'une pratique.", message: "Le tournoi de fin de pratique : célébrations filmées de dos, cris, high-five, le son du gymnase.", format: "reel30" },
    { title: "Entrevue cosy n°1 : sa première pratique", hook: "Elle raconte sa première pratique chez nous.", message: "La première entrevue cosy, filmée pendant les journées solo." },
    { title: "Elle a amené son amie", hook: "Elle a amené son amie. Voici ce qu'elle en dit.", message: "Amène ton amie, raconté par une joueuse." },
    { title: "Entrevue cosy n°2 : une maman raconte", hook: "Sa maman ne s'attendait pas à ça.", message: "Une joueuse et son parent racontent le changement." },
    { title: "Entrevue cosy n°3 : son geste préféré", hook: "Son geste préféré, en 10 secondes.", message: "Ce qu'elle aime à l'académie, et ce qu'elle vise." },
    { title: "Entrevue cosy n°4 : entre filles, on ose plus", hook: "Pourquoi elle voulait une équipe juste de filles.", message: "Entre filles, on ose plus." },
    { title: "Entrevue cosy n°5 : son message aux filles qui hésitent", hook: "Elle a un message pour les filles qui hésitent.", message: "Une joueuse parle directement aux filles qui n'osent pas encore." }
  ],
  // Vendredi : à la maison (Valkyria Lab).
  5: [
    { title: "À la maison : la routine de 10 minutes", hook: "5 minutes dans le salon, pas besoin de terrain.", message: "La routine maison du Valkyria Lab (commente ROUTINE pour la recevoir)." },
    { title: "Défi des Fêtes Valkyria Lab, jour 5 : le mur, ton meilleur partenaire", hook: "Un mur, un ballon, 10 minutes.", message: "Passes et contrôles contre un mur, une story chaque jour du défi." },
    { title: "Défi des Fêtes Valkyria Lab, jour 12 : 100 touches pour commencer 2027", hook: "100 touches pour commencer l'année.", message: "Le dernier jour du défi des Fêtes." },
    { title: "Le défi de janvier : 31 jours de touches", hook: "31 jours, 100 touches par jour. Tu embarques ?", message: "Un défi d'un mois, à cocher chaque jour." },
    { title: "À la maison : le geste de l'avant-après", hook: "Le geste qu'on filme, à pratiquer 5 minutes par jour.", message: "Le geste signature, à la maison : c'est ce qui fera l'après." },
    { title: "À la maison : la conduite en 8 autour de 2 chaises", hook: "Deux chaises, un ballon : l'exercice parfait.", message: "La conduite en 8 travaille les deux pieds." },
    { title: "À la maison avec ton amie : le défi à deux", hook: "Le défi à faire avec ta meilleure amie.", message: "Un exercice à deux, pour la semaine Amène ton amie." },
    { title: "À la maison : le pied faible", hook: "5 minutes par jour sur le pied faible.", message: "5 minutes par jour sur le pied faible changent tout en un mois." },
    { title: "À la maison : petits espaces, ballon collé", hook: "Dans un corridor ? Encore mieux.", message: "Les petits espaces obligent les petits touchers." },
    { title: "À la maison : la routine avant l'école", hook: "5 minutes avant l'autobus.", message: "Une routine courte, tous les matins." },
    { title: "À la maison : compte tes touches en 30 secondes", hook: "Combien de touches en 30 secondes ce mois-ci ?", message: "On se mesure pour voir le progrès, comme à l'académie." }
  ],
  // Samedi : l'avant-après.
  6: [
    { title: "Pourquoi on filme seulement les pieds", hook: "Pieds et ballon : pourquoi on ne montre pas les visages.", message: "On protège nos joueuses, et le progrès se voit dans les pieds." },
    { title: "Avant / après : la jongle", hook: "3 jongles en septembre. Combien maintenant ?", message: "La jongle, le progrès le plus facile à voir (tourné avant les Fêtes)." },
    { title: "Une saison en 30 secondes : septembre à décembre", hook: "Une saison en 30 secondes.", message: "Le progrès de nos filles, de septembre à décembre (tourné avant les Fêtes)." },
    { title: "Le même cône, le même angle", hook: "Notre protocole tient en une phrase.", message: "La semaine 0 des filles absentes en décembre, filmée exactement comme les autres." },
    { title: "Travaillé mardi, réussi dimanche", hook: "Travaillé mardi. Réussi dimanche.", message: "Le geste du thème de la semaine à la pratique, puis le même geste en match (filles autorisées seulement, sinon de dos ou de loin)." },
    { title: "Coaching privé : séance 1 contre séance 8", hook: "Séance 1. Séance 8. Même fille, même but.", message: "Le solo du Club des Recrues (8 séances) : finition et ball mastery, pieds et but seulement. Le résultat le plus rapide à montrer." },
    { title: "Deux amies, le même geste", hook: "Deux amies, le même geste, le même jour.", message: "Amène ton amie : la joueuse et son amie, pieds et ballon." },
    { title: "Avant / après : le pied faible", hook: "Son pied gauche en septembre. Et maintenant ?", message: "Le pied faible, avant et après." },
    { title: "Avant / après : la semelle", hook: "Le ballon collé au pied, semaine après semaine.", message: "La semelle, avant et après." },
    { title: "Compilation : la semaine 0 et aujourd'hui", hook: "Cinq filles, deux dates, une différence.", message: "Les avant-après de la saison, pieds et ballon." },
    { title: "Le bilan de 90 jours en avant-après", hook: "90 jours de touches en 30 secondes.", message: "Ce que la répétition fait en un trimestre." }
  ],
  // Dimanche : l'invitation (bas de l'entonnoir) ; la promesse de 20 semaines dès février.
  0: [
    { title: "Le cadeau de Noël qui bouge", hook: "Le cadeau qui bouge : un essai gratuit.", message: "Offrir une première pratique pour commencer l'année." },
    { title: "9,1 sur 10 de plaisir, selon nos filles", hook: "9,1 sur 10 : la note que nos filles donnent à leurs pratiques.", message: "335 réponses des filles à la borne sur 30 pratiques (relevé du 10 déc. 2026). Relire le chiffre le jour du tournage dans /admin/coaching/sondage : on montre le vrai, jamais arrondi à la hausse." },
    { title: "Janvier : se joindre en cours de saison", hook: "Nouvelle année, nouveau sport ?", message: "On peut se joindre en cours de saison : la première pratique est gratuite." },
    { title: "Comment se passe un essai gratuit", hook: "Voici exactement ce qui se passe à un essai.", message: "L'arrivée, la pratique, le mot de la coach : rien à prévoir sauf des espadrilles." },
    { title: "Amène ton amie : du 25 au 31 janvier", hook: "Du 25 au 31 janvier, ta fille peut amener une amie.", message: "Amène ton amie n°1 : l'amie essaie gratuitement avec son amie, dans son groupe." },
    { title: "Cette semaine, amène ton amie", hook: "Cette semaine, une amie peut venir essayer avec elle.", message: "Amène ton amie : les places sont limitées dans chaque groupe." },
    { title: "Ton amie a aimé ? L'essai reste gratuit", hook: "Elle a aimé sa première pratique ? Voici la suite.", message: "Merci aux filles qui ont amené une amie ; l'essai gratuit reste ouvert." },
    { title: "En 20 semaines, à l'aise avec le ballon", hook: "En 20 semaines, ta fille est à l'aise avec le ballon.", message: "On te le prouve en vidéo : le même geste, filmé au début puis toutes les 10 semaines. Les inscriptions de l'été ouvrent." },
    { title: "Valkyria Été 2027 : 20 semaines, la preuve en vidéo", hook: "On te le prouve en vidéo.", message: "Valkyria Été 2027 : en 20 semaines, ta fille est à l'aise avec le ballon. L'essai gratuit pour commencer dès maintenant." },
    { title: "Camps de jour de l'été 2027", hook: "Les camps d'été 2027 s'en viennent.", message: "Les camps d'été de New Valkyria ; en 20 semaines, ta fille est à l'aise avec le ballon, on te le prouve en vidéo." }
  ]
};

const inHolidays = (iso: string) => iso >= HOLIDAYS.from && iso <= HOLIDAYS.to;

/** Le vendredi des journées solo où se tourne l'entrevue cosy publiée ce jeudi (6 jours avant). */
const interviewShoot = (date: string) => addDays(date, -6);

/** La preuve que montre une publication (section 13) : l'avant-après = elles progressent ; les histoires (championnes,
 *  tournoi, entrevues), le chiffre de plaisir = elles adorent ça. */
export function proofOf(p: { family: Family; title: string; message?: string }): "progres" | "plaisir" | undefined {
  if (p.family === "demonstratif" || /séance 1 contre séance 8|réussi dimanche/i.test(p.title)) return "progres";
  if (p.family === "histoires" || /plaisir|tournoi|adorent/i.test(p.title)) return "plaisir";
  return undefined;
}

/** Reels d'essai Instagram : jamais plus de 2 par jour au total. Le labo des formats passe d'abord ; le calendrier
 *  garde ensuite la version B (le test de crochet), puis la A. Les autres sortent en reels normaux (le crochet se
 *  compare quand même). Le carrousel du dimanche n'est jamais un reel d'essai. */
function markTrialsAndProofs(posts: PlanPost[]): PlanPost[] {
  const byDay = new Map<string, PlanPost[]>();
  for (const p of posts) byDay.set(p.date, [...(byDay.get(p.date) ?? []), p]);
  for (const [date, list] of byDay) {
    let room = Math.max(0, MAX_TRIAL_REELS_PER_DAY - laboTrialsOn(date));
    const order = [...list].filter((p) => p.postKind === "essai" && p.format !== "carrousel").sort((a, b) => "BAC".indexOf(a.version) - "BAC".indexOf(b.version));
    for (const p of list) p.trialReel = false;
    for (const p of order) if (room > 0) {
      p.trialReel = true;
      room--;
    }
  }
  for (const p of posts) if (p.date >= REALIGN_FROM) p.proof = proofOf(p);
  return posts;
}

/* ── Le volume : 3 publications par jour, tirées du même tournage ─────── */

export const POSTS_PER_DAY = 3;
export const POSTS_PER_WEEK = POSTS_PER_DAY * 7;
/** Tests de crochets au minimum dans une semaine complète. */
export const MIN_TESTS_PER_WEEK = 15;
/** Les jours où la version C reprend le crochet gagnant de la semaine passée (mardi, jeudi, samedi : le milieu). */
const WINNER_DAYS = [2, 4, 6];
/** Première reprise du gagnant : le mardi 8 déc., une fois lus le lundi 7 déc. les tests de la semaine 1
 *  (lundi 30 nov. au dimanche 6 déc.). */
export const WINNER_FROM = "2026-12-08";
export const WINNER_REUSES_PER_WEEK = WINNER_DAYS.length;
export const WINNER_PREFIX = "Reprise du gagnant";
export const WINNER_HOOK = "Le crochet gagnant de la semaine passée (à inscrire le lundi)";
export const WINNER_RULE =
  "Règle du gagnant : chaque lundi, on regarde la rétention à 3 secondes et les partages de tous les tests de la semaine ; le crochet qui retient le mieux revient 3 fois la semaine suivante (mardi, jeudi et samedi, sur la vidéo du jour) et sert aux publicités.";
export const isWinnerReuse = (title: string | null | undefined) => !!title && title.startsWith(WINNER_PREFIX);

/** Instagram, Facebook, TikTok et YouTube Shorts (identifiants de marketing-posts-core : instagram, facebook, tiktok, youtube). */
export const NETWORKS_DEFAULT = ["instagram", "facebook", "tiktok", "youtube"];
/** Un carrousel ne va pas sur YouTube Shorts (TikTok le prend en mode photo). */
const networksFor = (format: FormatId) => (format === "carrousel" ? NETWORKS_DEFAULT.filter((n) => n !== "youtube") : NETWORKS_DEFAULT);

export type Version = "A" | "B" | "C";

export interface PlanPost {
  date: string;
  week: number;
  funnel: Funnel;
  family: Family;
  format: FormatId;
  postKind: "organique" | "essai";
  /** A : le sujet avec son propre crochet ; B et C : la même vidéo, un crochet de la banque (ou le gagnant). */
  version: Version;
  /** Le tournage du jour dont la publication est tirée. */
  shoot: string;
  /** Le jour où cette vidéo se tourne (lundi ou jeudi, shootDayFor). */
  shootOn: string;
  title: string;
  hook: string;
  hookId?: string;
  /** Vrai = reprise du crochet gagnant de la semaine passée. */
  winnerReuse?: boolean;
  /** Publié sur Instagram en reel d'essai (montré aux non-abonnés) : 2 par jour au plus, labo des formats compris. */
  trialReel?: boolean;
  /** « Elles progressent » ou « elles adorent ça » (stratégie, section 13). */
  proof?: "progres" | "plaisir";
  message: string;
  cta: string;
  angle: string;
  networks: string[];
  shots: string;
}

const DAY = 86_400_000;
const parse = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const addDays = (iso: string, n: number) => new Date(parse(iso) + n * DAY).toISOString().slice(0, 10);
const dow = (iso: string) => new Date(parse(iso)).getUTCDay();
const sundayOf = (iso: string) => addDays(iso, -dow(iso));

/** Semaine du plan, du dimanche au samedi (0 = la semaine du 29 nov. 2026, qui commence le lundi 30 nov.). */
export const planWeek = (iso: string) => Math.round((parse(sundayOf(iso)) - parse(sundayOf(PLAN90_START))) / (7 * DAY));

const shotsText = (format: FormatId) => {
  const f = formatOf(format);
  return `${f.label} (${f.length}) :\n${f.steps.map((s) => `${s.at} : ${s.what}`).join("\n")}`;
};

/** Deux crochets trop proches (l'un contient l'autre, ponctuation et casse ignorées) ne vont pas le même jour. */
const bare = (x: string) => x.toLowerCase().replace(/[^a-z0-9àâçéèêëîïôûùüÿœ]+/g, " ").trim();
const sameHook = (a: string, b: string) => bare(a).includes(bare(b)) || bare(b).includes(bare(a));

const topicFor = (date: string): Topic => {
  const launch = LAUNCH_TOPICS[date];
  if (launch) return launch;
  if (date >= REALIGN_FROM) {
    const list = TOPICS_REALIGNED[dow(date)];
    const k = Math.floor((parse(date) - parse(REALIGN_FROM)) / (7 * DAY));
    return list[Math.min(k, list.length - 1)];
  }
  const day = dow(date);
  const n = Math.floor((parse(date) - parse(TOPIC_ORIGIN)) / (7 * DAY));
  return TOPICS[day][n % TOPICS[day].length];
};

/** Le plan complet : chaque jour, un tournage et 3 publications dans la place du jour dans l'entonnoir.
 *  - du lundi au samedi : version A (le crochet du sujet), B et C (crochets de la banque, de la famille du jour) :
 *    3 tests de crochet ; le mardi, le jeudi et le samedi, la version C reprend le gagnant de la semaine passée ;
 *  - le dimanche (bas) : le sujet en carrousel (ou son format), puis 2 reels du même tournage avec 2 crochets de la banque.
 *  Semaine complète : 21 publications (9 haut, 9 milieu, 3 bas), 17 tests, 3 reprises du gagnant. */
export function buildPlan90(): PlanPost[] {
  const out: PlanPost[] = [];
  const queue: Record<Family, Hook[]> = { educatif: [], demonstratif: [], coulisses: [], histoires: [], preuve: [] };
  for (const h of HOOK_BANK) queue[h.family].push(h);
  for (let d = PLAN90_START; d <= PLAN90_END; d = addDays(d, 1)) {
    const day = dow(d);
    const week = planWeek(d);
    const realigned = d >= REALIGN_FROM;
    const slot = (realigned ? DAY_SLOT_REALIGNED : DAY_SLOT)[day];
    const t = topicFor(d);
    const family = t.family ?? slot.family;
    const format = t.format ?? slot.format;
    const videoFormat: FormatId = format === "carrousel" ? "reel30" : format;
    const angle = t.angle ?? familyOf(family)!.angle;
    // Tournage : les Fêtes sans pratique (banque du 17 déc. ou routines du défi filmées par JP le 21 déc.), les
    // entrevues cosy le vendredi des journées solo, sinon le lundi ou le jeudi.
    const regular = shootDayFor(d);
    const shootOn =
      realigned && day === 4 && t.title.startsWith("Entrevue cosy")
        ? interviewShoot(d)
        : realigned && inHolidays(regular)
          ? family === "educatif" && t.title.startsWith("Défi des Fêtes")
            ? HOLIDAY_LAB_SHOOT
            : HOLIDAY_BANK_SHOOT
          : regular;
    const base = { date: d, week, funnel: slot.funnel, family, cta: CTA, angle, shoot: t.title, shootOn };
    const sunday = day === 0;
    out.push({
      ...base,
      format,
      postKind: sunday ? "organique" : "essai",
      version: "A",
      title: `${t.title} (version A)`,
      hook: t.hook,
      message: `${t.message}\nDu même tournage : les versions B et C (autres crochets) et une story le jour même.`,
      networks: networksFor(format),
      shots: shotsText(format)
    });
    for (const version of ["B", "C"] as const) {
      if (version === "C" && WINNER_DAYS.includes(day) && d >= WINNER_FROM) {
        out.push({
          ...base,
          format: videoFormat,
          postKind: "organique",
          version,
          title: `${WINNER_PREFIX} : ${t.title} (version C)`,
          hook: WINNER_HOOK,
          winnerReuse: true,
          message: `La vidéo du jour avec le crochet gagnant de la semaine passée.\n${WINNER_RULE}`,
          networks: networksFor(videoFormat),
          shots: shotsText(videoFormat)
        });
        continue;
      }
      // Le prochain crochet de la famille qui n'est pas déjà celui de la version A (certains crochets de la banque
      // viennent des sujets : ils repassent alors sur une autre vidéo, jamais deux fois le même jour).
      const backstage = realigned && day === 3 && version === "C";
      const fam: Family = backstage ? "coulisses" : family;
      const at = queue[fam].findIndex((h) => !sameHook(h.text, t.hook));
      if (at < 0) throw new Error(`Banque de crochets « ${fam} » épuisée le ${d}`);
      const [hook] = queue[fam].splice(at, 1);
      if (backstage) {
        out.push({
          ...base,
          family: "coulisses",
          angle: familyOf("coulisses")!.angle,
          format: "reel30",
          postKind: "essai",
          version,
          title: `Les coulisses : ${t.title} (version C, crochet ${hook.id})`,
          hook: hook.text,
          hookId: hook.id,
          message: "Le même tournage vu des coulisses : Will, le trépied, le cône, le compte des touches. Pieds et ballon seulement.",
          networks: networksFor("reel30"),
          shots: shotsText("reel30")
        });
        continue;
      }
      out.push({
        ...base,
        format: videoFormat,
        postKind: "essai",
        version,
        title: `${t.title} (version ${version}, crochet ${hook.id})`,
        hook: hook.text,
        hookId: hook.id,
        message: "Le même extrait que la version A ; seul le crochet change. Lundi, on compare la rétention à 3 secondes et les partages des 3 versions.",
        networks: networksFor(videoFormat),
        shots: shotsText(videoFormat)
      });
    }
  }
  return markTrialsAndProofs(out);
}

/** Les publications du plan que seedPlan90 ajoute (sans les jours préparés à part). */
export const plan90ForSeed = () => buildPlan90().filter((p) => !PLAN90_SEPARATE_DAYS.includes(p.date));

/** L'équilibre d'une semaine : haut, milieu, bas (toutes les publications, tests compris), tests de crochets et
 *  reprises du gagnant. */
export function weekBalance(posts: { funnel?: string | null; postKind: string; title?: string | null }[]): { haut: number; milieu: number; bas: number; essais: number; gagnants: number } {
  const b = { haut: 0, milieu: 0, bas: 0, essais: 0, gagnants: 0 };
  for (const p of posts) {
    if (p.postKind === "essai") b.essais++;
    if (isWinnerReuse(p.title)) b.gagnants++;
    if (p.funnel === "haut" || p.funnel === "milieu" || p.funnel === "bas") b[p.funnel]++;
  }
  return b;
}

/** Ce qui ne respecte pas la règle dans un plan : jour qui n'a pas 3 publications, semaine complète qui n'a pas
 *  9 / 9 / 3, moins de 15 tests de crochets, pas 3 reprises du gagnant (après la première semaine complète), crochet de
 *  la banque testé deux fois, publication sans crochet ou sans appel à l'action. Liste vide = plan conforme. */
export function planProblems(posts: PlanPost[]): string[] {
  const problems: string[] = [];
  const perDay = new Map<string, number>();
  for (const p of posts) perDay.set(p.date, (perDay.get(p.date) ?? 0) + 1);
  for (const [d, n] of perDay) if (n !== POSTS_PER_DAY) problems.push(`${d} : ${n} publications au lieu de ${POSTS_PER_DAY}.`);
  const firstFull = planWeek(PLAN90_START) + (dow(PLAN90_START) === 0 ? 0 : 1);
  for (const w of [...new Set(posts.map((p) => p.week))]) {
    const list = posts.filter((p) => p.week === w);
    if (new Set(list.map((p) => p.date)).size !== 7) continue;
    const b = weekBalance(list);
    const want = Object.fromEntries(FUNNELS.map((f) => [f.id, f.perWeek])) as Record<Funnel, number>;
    if (b.haut !== want.haut || b.milieu !== want.milieu || b.bas !== want.bas) problems.push(`Semaine ${w} : ${b.haut} haut, ${b.milieu} milieu, ${b.bas} bas.`);
    if (b.essais < MIN_TESTS_PER_WEEK) problems.push(`Semaine ${w} : ${b.essais} tests de crochets (minimum ${MIN_TESTS_PER_WEEK}).`);
    if (w > firstFull && b.gagnants !== WINNER_REUSES_PER_WEEK) problems.push(`Semaine ${w} : ${b.gagnants} reprises du gagnant.`);
  }
  const used = posts.map((p) => p.hookId).filter(Boolean);
  if (new Set(used).size !== used.length) problems.push("Un crochet de la banque est testé plus d'une fois.");
  for (const p of posts) {
    if (!p.hook.trim()) problems.push(`${p.date} ${p.title} : pas de crochet.`);
    if (p.cta !== CTA) problems.push(`${p.date} ${p.title} : pas d'appel à l'action.`);
  }
  return problems;
}

/** Une vidéo longue YouTube par mois (stratégie, section 3), en plus des 21 publications courtes de la semaine. */
export const YOUTUBE_LONG_SERIES = "youtube-long";
export const YOUTUBE_LONG: { date: string; shootOn: string; title: string; hook: string; message: string; family: Family }[] = [
  { date: "2026-12-27", shootOn: HOLIDAY_BANK_SHOOT, title: "Vidéo longue YouTube n°1 : notre méthode en 10 minutes", hook: "Comment on rend une fille à l'aise avec le ballon.", message: "La méthode New Valkyria expliquée par JP : ball mastery, thème de la semaine, avant-après. Plans de pratiques de décembre (pieds et ballon).", family: "coulisses" },
  { date: "2027-01-24", shootOn: "2027-01-15", title: "Vidéo longue YouTube n°2 : une entrevue cosy complète", hook: "Une joueuse et sa maman, 15 minutes, sans filtre.", message: "L'entrevue cosy complète (famille avec l'autorisation photo), d'où sortent 5 à 10 courts.", family: "histoires" },
  { date: "2027-02-21", shootOn: "2027-02-15", title: "Vidéo longue YouTube n°3 : une pratique de A à Z", hook: "Une pratique New Valkyria, du début à la fin.", message: "Une pratique complète filmée par Will, du montage du terrain au cercle de fin (pieds, dos et filles autorisées).", family: "coulisses" }
];

/* ── Toujours 14 jours d'avance (stratégie, section 14) ──────────────────────────────────────────────────── */

export const RESERVE_DAYS = 14;
/** Une publication est prête quand elle est montée (ou déjà publiée). */
export const READY_STATUSES = ["monte", "publie"];

/** Combien de jours de publications sont prêts d'avance, à partir d'aujourd'hui (jours consécutifs où chaque
 *  publication du calendrier est montée). S'arrête au premier jour pas prêt, ou à la fin du calendrier. */
export function contentReserve(rows: { date: string; status: string }[], today: string, target = RESERVE_DAYS): { days: number; firstGap: string | null; missing: number } {
  const last = rows.reduce((m, r) => (r.date > m ? r.date : m), "");
  let days = 0;
  for (let i = 0; i < target; i++) {
    const d = addDays(today, i);
    if (d > last) return { days: target, firstGap: null, missing: 0 };
    const list = rows.filter((r) => r.date === d);
    const notReady = list.filter((r) => !READY_STATUSES.includes(r.status)).length;
    if (notReady) return { days, firstGap: d, missing: rows.filter((r) => r.date >= d && r.date < addDays(today, target) && !READY_STATUSES.includes(r.status)).length };
    days++;
  }
  return { days, firstGap: null, missing: 0 };
}

/** Le prochain jour de tournage (lundi ou jeudi) à partir d'aujourd'hui. */
export function nextShootDay(today: string): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (SHOOT_DAYS.some((s) => s.day === dow(d))) return d;
  }
  return today;
}


/** Les tournages des Fêtes et la règle « quand filmer » de chaque séance (JP, 16 déc. 2026, appel vocal).
 *
 *  Au 16 déc. 2026, aucune vidéo n'était produite. JP tourne une réserve aux matins des Fêtes, de 7 h à 9 h au Club des
 *  Recrues (heures réservées), seul au trépied ou avec Will s'il est libre, sans fille (pas de pratique, et on ne
 *  relance pas les familles pour l'autorisation photo avant la prochaine saison). Chaque matin suit la recette des
 *  pièces d'Hormozi (docs/marketing/hormozi/01-750-pubs-un-seul-tournage.md) : des corps, plusieurs accroches par corps,
 *  les appels filmés une fois. Chaque prise sert New Valkyria (le geste, pour les parents) et JP Coach (le même geste,
 *  son regard d'entraîneur), deux comptes séparés. Le Valkyria Lab des familles n'est plus une rubrique de contenu.
 *
 *  Les publications elles-mêmes (dates, crochets B et C) viennent du calendrier (content-plan-90.ts) et du labo des
 *  formats (labo-formats.ts) : ce fichier n'ajoute que le script de chaque prise. Fichier PUR. */

import { buildPlan90, FETES_SHOOT_FOR_POST, HOLIDAY_SHOOT_DAYS, YOUTUBE_LONG } from "@/lib/content-plan-90";
import { LABO_CTA, laboTrials } from "@/lib/labo-formats";
import { CTA } from "@/lib/shooting-guide-core";

export const HOLIDAY_PLACE = "Club des Recrues, Blainville";
export const HOLIDAY_HOURS = { from: "07:00", to: "09:00" };
/** Matins de reprise, seulement si un tournage a sauté. Le 25 déc. et le 1er janv. sont des congés. */
export const HOLIDAY_SPARE_DAYS = ["2026-12-26", "2026-12-27"];
/** Le montage final et la programmation des 14 premiers jours. */
export const HOLIDAY_EDIT_DAY = { date: "2027-01-02", from: "10:15", to: "12:00" };
/** Ce qui doit être monté (statut « monté ») avant la première publication du 4 janv. : 14 jours d'avance. */
export const READY_BY_FIRST_POST = { date: "2027-01-03", videos: 14 };

/* ── Les 3 appels : filmés une fois, le 21 déc., réutilisés tout l'hiver ── */

export type AppealId = "essai" | "ete" | "routine";
export const APPEALS: { id: AppealId; text: string; use: string }[] = [
  { id: "essai", text: `${CTA} de ta fille : lien dans la bio.`, use: "Le calendrier (tous les piliers)" },
  { id: "ete", text: "Commente ÉTÉ et je t'envoie les dates des camps d'été 2027.", use: "Le bas de l'entonnoir dès février (inscriptions de l'été)" },
  { id: "routine", text: `${LABO_CTA} et je t'envoie la routine de 10 minutes.`, use: "Le labo des formats (mène à /routine-maison)" }
];

/* ── Le script de chaque prise ── */

export interface PieceScript {
  /** 2 accroches de plus, filmées après celle de la publication : pour les reprises et les pubs (niveaux de conscience). */
  alt: [string, string];
  /** Ce que JP dit et fait, dans l'ordre (15 à 30 s une fois monté). */
  body: string;
  /** Le cadrage. */
  shots: string;
}

const FEET = "Pieds et ballon de JP, de côté à 45°, à la hauteur du ballon, à 1 m ; puis le même geste au ralenti (60 images/s).";
const FACE = "JP face caméra, de la taille à la tête, téléphone à la verticale sur le trépied ; puis ses pieds pour le geste.";

/** Clé : `labo:F2-1` (format et essai) ou `plan:AAAA-MM-JJ` (date de publication). */
export const PIECE_SCRIPTS: Record<string, PieceScript> = {
  // Lundi 21 déc. : F2, un détail en 20 secondes (JP face caméra).
  "labo:F2-1": {
    alt: ["Le ballon rebondit loin d'elle à chaque passe ? C'est sa cheville.", "Ta fille perd le ballon dès qu'on la presse ? Un seul geste règle ça."],
    body: "« Le détail, c'est la cheville. » Passe contre le mur : 3 réceptions cheville raide (le ballon rebondit), 3 réceptions cheville souple qui recule au contact (le ballon colle). « On recule le pied comme si on attrapait un œuf. C'est ce qu'on travaille avec la méthode Valkyria. »",
    shots: FACE
  },
  "labo:F2-2": {
    alt: ["Ta fille est plus petite que les autres ? Elle peut quand même garder le ballon.", "Petite, mais impossible à déposséder."],
    body: "« Le détail : le ballon sur le pied loin de l'adversaire. » Un cône joue l'adversaire. Ballon du mauvais côté : on le perd. Ballon sur le pied loin du cône, le corps entre les deux : on le garde. « Ta fille n'a pas besoin d'être plus grande. Elle a besoin de ce détail. »",
    shots: FACE
  },
  "labo:F2-3": {
    alt: ["Les meilleures regardent AVANT que le ballon arrive.", "Ce que ta fille ne fait jamais à sa pratique de ligue."],
    body: "« Le détail : un coup d'œil par-dessus l'épaule avant la passe. » JP montre la tête qui tourne, puis la réception vers l'espace libre (cône à gauche, on part à droite). « Une fille qui regarde avant sait déjà quoi faire. »",
    shots: FACE
  },
  // F10, la minuterie (routine de 10 minutes à la maison, accélérée ; mène à /routine-maison).
  "labo:F10-1": {
    alt: ["5 minutes dans le salon, pas besoin de terrain.", "Ta fille joue l'été. Et l'hiver, elle fait quoi ?"],
    body: "JP met la minuterie à 10 minutes devant la caméra. Routine débutante, 2 minutes chacune : semelle sur le ballon, petits toucher intérieur-extérieur, Two Cones Vertical, pied faible seul, jongles. Accéléré au montage, la minuterie visible. Dernière phrase : « 10 minutes par jour. C'est tout. »",
    shots: "Plan large fixe, JP en entier avec la minuterie à l'écran (téléphone ou chrono posé au sol), puis 3 gros plans des pieds."
  },
  "labo:F10-2": {
    alt: ["Elle n'utilise qu'un pied ? 10 minutes par jour suffisent.", "Le pied gauche, ça s'entraîne. Voici comment."],
    body: "Minuterie à 10 minutes. Routine du pied faible : semelle pied faible, intérieur pied faible, conduite en 8 autour de 2 cônes pied faible seulement, passes contre le mur pied faible. « Le pied faible devient un pied quand on lui donne 10 minutes. »",
    shots: "Plan large fixe avec la minuterie, puis gros plans du pied faible."
  },
  "labo:F10-3": {
    alt: ["Ta fille veut progresser pendant le congé ? Voici la routine.", "Un mur et 10 minutes : voici le programme."],
    body: "Minuterie à 10 minutes. Routine changement de direction : Two Cones Vertical, crochet intérieur, crochet extérieur, roulette, sprint de 3 pas. « La routine qu'on donne à nos joueuses de 8 à 14 ans. »",
    shots: "Plan large fixe avec la minuterie, puis gros plans des changements de direction."
  },
  // Mardi 22 déc. : 3 gestes expliqués (calendrier du lundi) et F3.
  "plan:2027-01-18": {
    alt: ["Ta fille perd le ballon dès qu'on la presse ? Commence par la semelle.", "Le geste qu'on travaille avant tous les autres."],
    body: "La semelle intérieur-extérieur en 3 repères, voix de JP : 1. la semelle se pose légère sur le ballon ; 2. on pousse de l'intérieur, puis de l'extérieur du même pied ; 3. de tout petits touchers, sans regarder ses pieds. Le geste lent, puis à vitesse normale.",
    shots: FEET
  },
  "plan:2027-01-25": {
    alt: ["Dos au jeu, la plupart des filles perdent le ballon. Pas avec ce geste.", "Comment se retourner sans perdre le ballon."],
    body: "Le crochet intérieur pour se retourner, voix de JP : on coupe le ballon de l'intérieur du pied, le corps tourne avec, on repart de l'autre côté. Montrer d'abord l'erreur (le ballon s'éloigne), puis le geste juste, 3 fois.",
    shots: FEET
  },
  "plan:2027-02-01": {
    alt: ["Ta fille est plus petite que les autres ? Regarde ça.", "Le geste qui fait gagner un duel avant qu'il commence."],
    body: "Protéger le ballon avec son corps, voix de JP : le corps entre l'adversaire (un cône) et le ballon, les genoux pliés, le bras pour sentir, le ballon sur le pied loin. Lent, puis en tournant autour du cône.",
    shots: FEET
  },
  "labo:F3-1": {
    alt: ["Le geste qu'elle peut pratiquer en attendant l'autobus.", "À faire ce soir : 5 minutes, un ballon."],
    body: "Le geste du lundi en 3 étapes, la semelle roulée : étape 1, le pied roule le ballon vers soi ; étape 2, d'un pied à l'autre ; étape 3, en avançant. À l'écran : « 1 », « 2 », « 3 ». « 5 minutes ce soir dans le salon. »",
    shots: FEET
  },
  // Mercredi 23 déc. : F4, le défi de 30 secondes (les pieds du coach : le chiffre à battre), F3 et un geste du vendredi.
  "labo:F4-1": {
    alt: ["Combien de touches en 30 secondes pour ta fille ?", "Le défi que les parents ratent toujours."],
    body: "Toe taps (la semelle qui touche le dessus du ballon, un pied puis l'autre), 30 secondes au chrono. On compte les vraies touches au montage et le chiffre s'affiche (jamais arrondi). « Ta fille peut-elle battre le coach ? Dis-moi son chiffre en commentaire. »",
    shots: "Pieds de JP de face, au sol, cadré des pieds aux genoux ; chrono visible dans l'image."
  },
  "labo:F4-2": {
    alt: ["On a lancé un défi à un coach. Voici son chiffre.", "Ta fille peut-elle faire ça ? Essayez ce soir."],
    body: "Intérieur-intérieur (le ballon passe d'un pied à l'autre), 30 secondes au chrono, compteur à l'écran. Même fin : « Combien pour ta fille ? »",
    shots: "Pieds de JP de face, au sol, des pieds aux genoux ; chrono visible."
  },
  "labo:F4-3": {
    alt: ["Le défi de la semaine : qui fait mieux ?", "Compte les touches avec nous."],
    body: "Two Cones Vertical, 30 secondes au chrono, compteur à l'écran (une touche = un aller entre les 2 cônes). « Le défi de la semaine : bats le chiffre du coach. »",
    shots: "Vu de haut (trépied haut) puis de côté, des pieds aux genoux ; chrono visible."
  },
  "labo:F3-2": {
    alt: ["Un exercice, une chaise, aucun terrain.", "Le geste le plus simple est souvent le plus mal fait."],
    body: "Le geste du lundi en 3 étapes, l'intérieur-extérieur : étape 1, intérieur puis extérieur d'un pied sur place ; étape 2, en avançant ; étape 3, autour d'une chaise. À l'écran : « 1 », « 2 », « 3 ».",
    shots: FEET
  },
  "plan:2027-02-19": {
    alt: ["Elle conduit le ballon les yeux sur ses pieds ?", "Ballon collé au pied : voici la recette."],
    body: "La conduite tête haute, voix de JP : toucher, lever les yeux, toucher. JP montre la conduite yeux baissés (il rate le cône qui « arrive »), puis tête haute (il l'évite). Repère à l'écran : « Touche · Regarde · Touche ».",
    shots: FEET
  },
  // Jeudi 24 déc. : F5 (avant 14 ans), F10 et un geste du vendredi.
  "labo:F5-1": {
    alt: ["Le talent, ça ne se voit pas à 8 ans. Ça se construit.", "Ce que ta fille devrait savoir faire à 10 ans."],
    body: "JP compte sur ses doigts : « 1. Recevoir le ballon vers l'avant. 2. Se servir de ses deux pieds. 3. Regarder avant de recevoir. » Un plan des pieds pour chacun. « C'est ce qu'on construit avec la méthode Valkyria. »",
    shots: FACE
  },
  "labo:F5-2": {
    alt: ["Ta fille veut faire le AA un jour ? Ça commence maintenant.", "La différence entre une bonne joueuse et une très bonne."],
    body: "« Avant 14 ans, elle doit savoir garder le ballon sous pression. » JP montre la semelle, le corps qui protège, puis le crochet pour sortir. « Les entraîneurs regardent ça en premier. »",
    shots: FACE
  },
  "labo:F5-3": {
    alt: ["Beaucoup de filles arrêtent le sport à l'adolescence. Voici pourquoi.", "Elle aime le soccer. Mais est-ce qu'elle progresse ?"],
    body: "« 3 habitudes avant 14 ans : 10 minutes de ballon par jour, jouer avec ses deux pieds, oser demander le ballon. » JP finit : « La confiance vient de la répétition, pas du talent. »",
    shots: FACE
  },
  "plan:2027-02-26": {
    alt: ["La feinte que toutes les filles devraient connaître.", "Le bon réflexe quand une adversaire arrive en face."],
    body: "La feinte de l'épaule, voix de JP : on montre un côté avec l'épaule (le cône « adversaire » y croit), on part de l'autre. Lent 2 fois, puis à vitesse de match.",
    shots: FEET
  },
  // Lundi 28 déc. : F8, l'erreur de parent (JP face caméra).
  "labo:F8-1": {
    alt: ["Ta fille frappe toujours à côté ? Ce n'est pas la force.", "Ce n'est pas la force. C'est le pied d'appui."],
    body: "« Arrête de lui dire de botter fort. » JP frappe fort : le ballon part à côté. « Dis-lui plutôt : vise un coin, pied d'appui à côté du ballon. » Il frappe moins fort, le ballon entre. « La précision avant la force. »",
    shots: FACE
  },
  "labo:F8-2": {
    alt: ["Ta fille a peur de rater devant les autres ?", "Elle est gênée de demander le ballon ? Regarde ça."],
    body: "« La phrase qui bloque : fais attention de pas perdre le ballon. » JP : « Une fille qui a peur de perdre le ballon ne l'essaie jamais. Dis-lui plutôt : ose ton geste. On apprend en ratant. »",
    shots: "JP face caméra, assis sur un ballon, ton calme ; plan de coupe de ses pieds qui tentent un geste et le ratent, puis le réussissent."
  },
  "labo:F8-3": {
    alt: ["Ce que les parents nous disent après la 4e pratique.", "Comment aider ta fille à la maison, sans être coach."],
    body: "« Parent de joueuse : évite de refaire le match dans l'auto. » JP : « Pose une seule question : qu'est-ce que t'as aimé aujourd'hui ? Elle va te parler de soccer toute la semaine. »",
    shots: "JP face caméra ; plan de coupe d'un sac de soccer et d'un ballon sur la banquette (aucun enfant)."
  },
  // Mardi 29 déc. : 3 gestes expliqués (calendrier du lundi) et F3.
  "plan:2027-02-08": {
    alt: ["Si ta fille fait ça, elle va perdre le ballon.", "Pourquoi on dit « petits touchers » à toutes nos filles."],
    body: "La conduite en petits touchers, voix de JP : grands touchers, le ballon s'éloigne (le cône le « vole ») ; un toucher à chaque pas, le ballon reste à soi. Côte à côte au montage.",
    shots: FEET
  },
  "plan:2027-02-15": {
    alt: ["Ta fille frappe toujours à côté ? Regarde son pied d'appui.", "Le secret d'une bonne frappe tient dans la cheville."],
    body: "Frapper avec le coup de pied, 3 repères, voix de JP : 1. le pied d'appui à côté du ballon ; 2. la cheville bloquée, pointe vers le bas ; 3. on frappe au centre du ballon. Frappe contre le mur ou dans un filet.",
    shots: FEET
  },
  "plan:2027-02-22": {
    alt: ["Recevoir dos au jeu : l'erreur classique.", "Le placement du corps qui change tout."],
    body: "Ouvrir le corps pour recevoir, voix de JP : face au passeur, on ne voit rien ; de côté, on voit tout le terrain et on reçoit vers l'avant. Passe contre le mur, réception de côté vers un cône.",
    shots: FEET
  },
  "labo:F3-3": {
    alt: ["Le geste qui l'aide à sortir de la pression.", "Un geste, 30 secondes, et elle le fait ce soir."],
    body: "Le geste du lundi en 3 étapes, le crochet intérieur : étape 1, sur place autour d'un cône ; étape 2, en marchant ; étape 3, en conduite. À l'écran : « 1 », « 2 », « 3 ».",
    shots: FEET
  },
  // Mercredi 30 déc. : 4 gestes du vendredi (le détail qui change tout).
  "plan:2027-01-22": {
    alt: ["Pied faible ? Voici le truc.", "Le pied faible en 5 minutes par jour."],
    body: "Le pied faible, par où commencer, voix de JP : 3 touches du pied faible au début de chaque pratique (semelle, intérieur, passe contre le mur). « Le pied faible devient un vrai pied. »",
    shots: FEET
  },
  "plan:2027-01-29": {
    alt: ["Ce que les meilleures font avant de recevoir le ballon.", "Ta fille regarde le ballon ? Elle devrait regarder ailleurs."],
    body: "Regarder avant de recevoir, voix de JP : la tête qui tourne par-dessus l'épaule avant la passe (la caméra montre ce qu'il voit : un cône libre), puis la réception vers ce côté.",
    shots: "Pieds et tête de JP de dos (on voit la tête tourner), puis de côté à 45° pour la réception."
  },
  "plan:2027-02-05": {
    alt: ["Trois erreurs au premier contact. Ta fille en fait combien ?", "Le truc des coachs pour un premier contact parfait."],
    body: "Le premier contact qui amortit, voix de JP : cheville raide, le ballon rebondit ; cheville souple qui recule au contact, le ballon colle. 3 fois chaque, au ralenti.",
    shots: FEET
  },
  "plan:2027-02-12": {
    alt: ["Elle court vite, mais elle perd le ballon ? Voici pourquoi.", "Changer de rythme, ça s'apprend."],
    body: "Changer de rythme, voix de JP : lent, lent, vite. JP conduit lentement vers un cône, puis 2 touches rapides pour le dépasser. À l'écran : « Lent · Lent · Vite ».",
    shots: FEET
  },
  // Jeudi 31 déc. : les 4 vidéos « Qui est New Valkyria » (P3.2.13), 2 min chacune, découpées ensuite en courts.
  "academie:Qu'est-ce que New Valkyria Academy ?": {
    alt: ["Une académie de soccer juste pour les filles, dans les Laurentides.", "Une école de soccer juste pour les filles, ça change quoi ?"],
    body: "2 minutes : une école de soccer 100 % filles, de 8 à 14 ans surtout, à Sainte-Thérèse, Prévost et Terrebonne ; un ballon par fille dès la première minute ; des coachs formées à une même méthode ; chaque fille suivie (évaluations, bulletin, vidéos de progrès) ; l'essai est gratuit.",
    shots: "JP face caméra, assis, plan taille ; 2 angles si Will est là. Plans de coupe : ballons, cônes, le gymnase vide (aucun enfant)."
  },
  "academie:Notre mission": {
    alt: ["Beaucoup de filles arrêtent le sport à l'adolescence. On veut changer ça.", "Pourquoi New Valkyria existe."],
    body: "2 minutes : garder les filles dans le sport ; une fille confiante, à l'aise avec le ballon, qui ose en match ; un endroit où aucune fille n'est choisie en dernier ; la promesse : en 20 semaines, ta fille est à l'aise avec le ballon, et on te le prouve en vidéo.",
    shots: "JP face caméra, plan taille ; plans de coupe des pieds et du ballon."
  },
  "academie:Notre philosophie de développement": {
    alt: ["Plus de touches, moins de courses. Voici notre règle.", "Le talent, ça ne se voit pas à 8 ans. Ça se construit."],
    body: "2 minutes : la méthode Valkyria ; le ball mastery au début de chaque pratique (Maestro 2.0) ; un thème par semaine ; on mesure (touches en 30 secondes, toutes les 10 semaines) ; on corrige avec bienveillance ; le plaisir d'abord (9,1 sur 10 de plaisir noté par les filles, à relire le jour du tournage).",
    shots: "JP face caméra, plan taille ; plans de coupe des gestes (pieds de JP)."
  },
  "academie:Ce qui nous distingue d'un club traditionnel": {
    alt: ["Ce que ta fille ne fait jamais à sa pratique de ligue.", "Une pratique, c'est 90 minutes. Combien en touchant le ballon ?"],
    body: "2 minutes : un club fait jouer des matchs, nous on construit la joueuse ; un ballon par fille, pas de file d'attente ; un bulletin et des vidéos de progrès pour les parents ; des groupes par âge et par niveau ; l'hiver aussi, en gymnase. Jamais nommer un autre club.",
    shots: "JP face caméra, plan taille ; plans de coupe de ballons alignés, d'un tableau de pratique."
  }
};

/* ── JP Coach : la même matière, son regard d'entraîneur (compte à part, dès le 11 janv.) ── */

export const JPCOACH_FROM = "2027-01-11";
/** Une prise face caméra par matin (60 à 90 s), d'après le cahier de marque de JP ; le n° 1 se tourne le 31 déc. Les
 *  n° 4 et 5 demandent une vraie pratique : le 4 et le 7 janv. Publication : 1 par jour du 11 au 20 janv. */
export const JPCOACH_SHOOTS: { n: number; shootOn: string; publishOn: string; angle: string }[] = [
  { n: 1, shootOn: "2026-12-31", publishOn: "2027-01-11", angle: "Mon histoire, le tournant : le refus du mentor, la promesse, le prix de coach de l'année." },
  { n: 2, shootOn: "2026-12-21", publishOn: "2027-01-12", angle: "Pourquoi ton enfant se débarrasse du ballon : la cheville raide et la peur de rater (images du détail F2)." },
  { n: 3, shootOn: "2026-12-22", publishOn: "2027-01-13", angle: "Un geste technique décortiqué : la semelle intérieur-extérieur, ce que je regarde en premier." },
  { n: 4, shootOn: "2027-01-04", publishOn: "2027-01-14", angle: "Un discours de motivation avant séance (filmé de dos, aucune fille de face)." },
  { n: 5, shootOn: "2027-01-07", publishOn: "2027-01-15", angle: "L'expérience des capitaines : chaque fille capitaine à tour de rôle." },
  { n: 6, shootOn: "2026-12-29", publishOn: "2027-01-16", angle: "Comment je construis un exercice : du thème de la semaine au geste (les 3 gestes du matin)." },
  { n: 7, shootOn: "2026-12-24", publishOn: "2027-01-17", angle: "Être incompétent n'est pas un problème, le rester en est un." },
  { n: 8, shootOn: "2026-12-23", publishOn: "2027-01-18", angle: "Je teste un tutoriel : le défi de 30 secondes, mon vrai chiffre." },
  { n: 9, shootOn: "2026-12-28", publishOn: "2027-01-19", angle: "Pourquoi personne n'a le même entraînement chez moi (l'erreur de parent, vue par le coach)." },
  { n: 10, shootOn: "2026-12-30", publishOn: "2027-01-20", angle: "Le cercle vertueux : la répétition, la confiance, le plaisir." }
];

/* ── Les accroches de plus, face caméra (3 s chacune), réparties sur les 8 matins ── */

/** Les 30 accroches de départ de la recette (3 niveaux de conscience), 3 ou 4 par matin, pour les pubs de février. */
const EXTRA_HOOKS: string[][] = [
  ["Ta fille touche le ballon combien de fois dans un match ? Compte. Tu vas être surprise.", "Dans un match à 11, combien de temps ta fille a-t-elle vraiment le ballon ?", "Le soccer mixte, à 9 ans, c'est souvent la même chose : les gars gardent le ballon.", "L'essai est gratuit. Il reste des places le mercredi."],
  ["Le geste que la plupart des filles ne savent pas faire à 10 ans.", "Elle veut jouer plus, mais sa ligue s'arrête en août.", "Tu nous suis depuis un moment ? Viens voir une pratique.", "Voici exactement ce qui se passe à un essai chez New Valkyria."],
  ["Elle s'ennuie à ses pratiques ? C'est souvent ça, la raison.", "Pas de place dans l'équipe compétitive ? Il y a une autre voie.", "Les camps d'été 2027 ouvrent en février. Les places partent vite.", "Ta fille a fait l'essai ? Voici ce qu'elle a appris en une heure."],
  ["2 mois chez nous. Regarde la différence.", "Ce que tu reçois quand ta fille s'inscrit : bulletin, vidéos, maillot.", "Pourquoi nos coachs notent chaque fille après chaque pratique.", "Une école de soccer juste pour les filles, ça change quoi ? Voici."],
  ["La question que tous les parents nous posent avant l'inscription.", "Une maman nous a dit ça après le bulletin.", "Les places de l'été sont limitées. Voici comment réserver la tienne.", "Elle a peur de rater devant les autres. Voici ce qu'on fait."],
  ["Ta fille joue l'été. Et l'hiver, elle fait quoi ?", "Ce que ta fille ne fait jamais à sa pratique de ligue.", "Une pratique, c'est 90 minutes. Combien en touchant le ballon ?", "En 20 semaines, ta fille est à l'aise avec le ballon. On te le prouve en vidéo."],
  ["Le talent, ça ne se voit pas à 8 ans. Ça se construit.", "Elle aime le soccer. Mais est-ce qu'elle progresse ?", "Beaucoup de filles arrêtent le sport à l'adolescence. Voici pourquoi."],
  ["Ta fille est gênée de demander le ballon ? Regarde ça.", "Ta fille veut faire le AA un jour ? Ça commence maintenant.", "Ce que les parents nous disent après la 4e pratique."]
];

/* ── Les 8 matins, assemblés ── */

export interface HolidayPiece {
  key: string;
  account: "newvalkyria" | "jpcoach";
  /** D'où vient la publication : labo des formats, calendrier, « Qui est New Valkyria » ou JP Coach. */
  source: "labo" | "calendrier" | "academie" | "jpcoach";
  title: string;
  publishOn: string | null;
  /** Les accroches à filmer pour ce corps, dans l'ordre : celle de la publication d'abord. */
  hooks: string[];
  body: string;
  shots: string;
  appeal: string;
}

export interface HolidayMorning {
  date: string;
  theme: string;
  pieces: HolidayPiece[];
  /** Les accroches de plus, face caméra, pour les pubs. */
  extraHooks: string[];
  /** Le 21 déc. seulement : les 3 appels, filmés une fois pour tout l'hiver. */
  appeals: string[];
  schedule: { at: string; what: string }[];
}

const THEMES: Record<string, string> = {
  "2026-12-21": "JP face caméra : le détail qui change tout (F2), la minuterie, et les 3 appels",
  "2026-12-22": "Les gestes expliqués : semelle, crochet intérieur, protéger le ballon",
  "2026-12-23": "Le défi de 30 secondes : bats le chiffre du coach (départ pour FC Elevate à 9 h 30)",
  "2026-12-24": "JP face caméra : ce que ta fille doit maîtriser avant 14 ans",
  "2026-12-28": "JP face caméra : les erreurs de parent",
  "2026-12-29": "Les gestes expliqués : conduite, frappe, ouvrir le corps",
  "2026-12-30": "Le détail qui change tout : pied faible, regarder, amortir, changer de rythme",
  "2026-12-31": "Qui est New Valkyria : 4 vidéos de 2 minutes, et l'histoire de JP Coach"
};

const ACADEMIE = ["Qu'est-ce que New Valkyria Academy ?", "Notre mission", "Notre philosophie de développement", "Ce qui nous distingue d'un club traditionnel"];

export function holidayMornings(): HolidayMorning[] {
  const plan = buildPlan90();
  const trials = laboTrials();
  const appealText = (id: AppealId) => APPEALS.find((a) => a.id === id)!.text;
  return HOLIDAY_SHOOT_DAYS.map((date, i) => {
    const pieces: HolidayPiece[] = [];
    for (const t of trials.filter((x) => x.shootOn === date)) {
      const key = `labo:${t.format.id}-${t.trial}`;
      const s = PIECE_SCRIPTS[key];
      pieces.push({ key, account: "newvalkyria", source: "labo", title: `${t.format.id} · ${t.format.name} (essai ${t.trial} sur 3)`, publishOn: t.date, hooks: [t.hook, ...(s?.alt ?? [])], body: s?.body ?? t.format.what, shots: s?.shots ?? FEET, appeal: appealText("routine") });
    }
    for (const [publishOn, shootOn] of Object.entries(FETES_SHOOT_FOR_POST).sort(([a], [b]) => a.localeCompare(b))) {
      if (shootOn !== date) continue;
      const posts = plan.filter((p) => p.date === publishOn && !p.winnerReuse);
      const a = posts.find((p) => p.version === "A");
      if (!a) continue;
      const key = `plan:${publishOn}`;
      const s = PIECE_SCRIPTS[key];
      const hooks = [...new Set([...posts.map((p) => p.hook), ...(s?.alt ?? [])])].slice(0, 3);
      pieces.push({ key, account: "newvalkyria", source: "calendrier", title: a.shoot, publishOn, hooks, body: s?.body ?? a.message, shots: s?.shots ?? FEET, appeal: appealText("essai") });
    }
    if (date === "2026-12-31") {
      const long = YOUTUBE_LONG[0];
      for (const title of ACADEMIE) {
        const s = PIECE_SCRIPTS[`academie:${title}`];
        pieces.push({ key: `academie:${title}`, account: "newvalkyria", source: "academie", title: `Qui est New Valkyria : ${title}`, publishOn: long.date, hooks: s.alt, body: s.body, shots: s.shots, appeal: appealText("essai") });
      }
    }
    for (const c of JPCOACH_SHOOTS.filter((x) => x.shootOn === date))
      pieces.push({ key: `jpcoach:${c.n}`, account: "jpcoach", source: "jpcoach", title: `JP Coach, vidéo n° ${c.n}`, publishOn: c.publishOn, hooks: [], body: c.angle, shots: "JP face caméra, 60 à 90 s, une seule idée ; plans de coupe tirés des prises du matin.", appeal: "Pas d'appel de l'académie : JP Coach reste une marque à part." });
    const nv = pieces.filter((p) => p.account === "newvalkyria").length;
    const schedule = [
      { at: "6 h 50", what: "Arrivée, sortir le matériel : trépied, téléphone (4K, 60 images/s, à la verticale), micro, 2 cônes, 2 ballons, chrono." },
      { at: "7 h 00", what: date === "2026-12-21" ? "Les 3 appels (5 s chacun, 2 tons) : ils servent tout l'hiver." : "Cadrage du premier corps, le cône marqué au sol." },
      { at: "7 h 10", what: `Les ${nv} corps de New Valkyria, dans l'ordre de la liste : chaque corps, puis ses accroches tout de suite (même décor).` },
      { at: "8 h 15", what: "Les accroches de plus, face caméra (3 s chacune, 2 prises)." },
      { at: "8 h 30", what: pieces.some((p) => p.account === "jpcoach") ? "La prise JP Coach (60 à 90 s), même décor, autre angle." : "Plans de coupe : ballons, cônes, gymnase vide." },
      { at: "8 h 50", what: "Copier les clips sur l'ordinateur et dans le dossier du jour ; noter les numéros de prise réussis." }
    ];
    return { date, theme: THEMES[date] ?? "", pieces, extraHooks: EXTRA_HOOKS[i] ?? [], appeals: date === "2026-12-21" ? APPEALS.map((a) => a.text) : [], schedule };
  });
}

/* ── Quand filmer selon la séance (dès le 4 janv.) : le temps avec les filles passe d'abord ── */

export interface SessionFilming {
  id: "groupe" | "solo" | "semi-privee";
  label: string;
  when: string;
  moments: { at: string; what: string; who: string; creative: boolean }[];
}

export const SESSION_FILMING: SessionFilming[] = [
  {
    id: "groupe",
    label: "Pratique de groupe (90 min)",
    when: "Lundi, mercredi, jeudi et dimanche",
    moments: [
      { at: "20 min avant", what: "Contenu créatif : tes accroches face caméra, les coulisses du matériel, ton « pourquoi » pour JP Coach.", who: "JP et Will", creative: true },
      { at: "Ball mastery (début)", what: "Trépied à 360° et prises de l'avant-après : même geste, même angle, compteur de touches.", who: "Will seul ; JP coache", creative: false },
      { at: "Rondo et technique", what: "Rien de créatif. Will filme de loin, pieds et ballon, la coach qui corrige.", who: "Will seul", creative: false },
      { at: "Tournoi de fin", what: "Célébrations de dos, cris, pointage : « elles adorent ça ».", who: "Will seul", creative: false },
      { at: "5 min après (cercle)", what: "1 ou 2 filles autorisées : « Qu'est-ce que t'as aimé aujourd'hui ? » (15 s). Sinon, la voix sans visage.", who: "Will", creative: true }
    ]
  },
  {
    id: "solo",
    label: "Pratique solo (45 min, Club des Recrues)",
    when: "Vendredi et samedi",
    moments: [
      { at: "5 premières minutes", what: "Le geste signature 30 s, compteur de touches : la prise « avant » (ou « après » plus tard). Séance 1 contre séance 8.", who: "Trépied", creative: false },
      { at: "35 min du milieu", what: "Trépied fixe, aucune interruption : la séance appartient à la fille.", who: "Trépied", creative: false },
      { at: "5 dernières minutes", what: "Le défi compteur (« bats ton chiffre »), puis, seulement si elle est autorisée, une mini-entrevue de 30 s.", who: "JP", creative: true }
    ]
  },
  {
    id: "semi-privee",
    label: "Semi-privée du samedi (17 h 45 à 19 h)",
    when: "Samedi",
    moments: [
      { at: "Avant 17 h 45", what: "Créatif : coulisses de l'arrivée, le matériel, tes accroches.", who: "JP", creative: true },
      { at: "Pendant", what: "Trépied seulement : ball mastery et exercices, pieds et ballon.", who: "Trépied", creative: false },
      { at: "Après 19 h", what: "Une scène « la vie d'une Valkyrie » avec une fille autorisée, sinon sans visage.", who: "JP", creative: true }
    ]
  }
];

/** « La vie d'une Valkyrie » (pilier coulisses), aux journées solo du Club des Recrues : être plus proche des filles.
 *  Visage seulement pour une fille qui a l'autorisation photo ; sinon pieds, ballon, voix ; jamais les garçons (ni les
 *  cadets de St-Gabriel, aussi dans l'équipe « Vendredi Solo »). Les familles ne sont pas relancées pour l'autorisation
 *  avant la prochaine saison (JP, 16 déc. 2026). */
export const VALKYRIE_LIFE: { scene: string; faceless: string }[] = [
  { scene: "L'arrivée avec le sac et le ballon", faceless: "De dos, le sac sur l'épaule, les souliers qui entrent dans le gymnase." },
  { scene: "Le laçage des souliers", faceless: "Gros plan des mains et des souliers." },
  { scene: "« Ce que j'aime au soccer » (15 s)", faceless: "La voix seulement, sur des plans de pieds et de ballon." },
  { scene: "« Ce que je travaille cette semaine »", faceless: "La voix, puis le geste filmé des pieds aux genoux." },
  { scene: "Le défi raté, puis réussi", faceless: "Pieds et ballon, le compteur à l'écran." },
  { scene: "Le check de fin avec le coach", faceless: "Les mains seulement." }
];

/** Ce qu'on attend d'une joueuse à son âge, d'après le « Guide du développement de la pratique féminine » de la
 *  Fédération française de football (FFF), compétences à faire acquérir en U8F-U9F, U10F-U11F et U12F-U13F
 *  (JP, 16 déc. 2026 : « pour qu'une personne qui lit ça comprenne où se situe son enfant par rapport à ce qu'on
 *  attend des enfants de son âge »). Chaque compétence garde le texte de la FFF (`fff`) et une version simple
 *  (`simple`), écrite pour un parent qui lit au niveau de la 3e année du primaire. Pur, sans base de données. */

export type AgeDomain = "jeu" | "technique" | "mental" | "physique";

export interface AgeSkill {
  fff: string;
  simple: string;
}

export interface AgeBand {
  key: "u8-u9" | "u10-u11" | "u12-u13";
  /** Catégorie FFF. */
  label: string;
  /** L'âge dont on parle, en mots simples. */
  ages: string;
  /** Les 4 volets du bulletin, dans l'ordre de la FFF : tactique, technique, psychologique, athlétique. */
  skills: Record<AgeDomain, AgeSkill[]>;
  /** « Mieux connaître la joueuse » : comment elle est à cet âge. */
  portrait: string[];
  /** « La joueuse a besoin… » : ce qui l'aide, dit pour les parents. */
  needs: string[];
}

export const FFF_SOURCE = "Guide du développement de la pratique féminine, Fédération française de football (FFF)";

const MENTAL: AgeSkill[] = [
  { fff: "Avoir un état d'esprit exemplaire", simple: "Avoir une belle attitude avec tout le monde." },
  { fff: "Rester concentrée", simple: "Rester concentrée du début à la fin." },
  { fff: "S'engager totalement", simple: "Tout donner à chaque exercice." },
  { fff: "Avoir confiance en soi", simple: "Croire en elle." },
  { fff: "Être persévérante", simple: "Ne pas abandonner quand c'est difficile." },
  { fff: "Être déterminée", simple: "Vouloir réussir." }
];

const JEU_BASE: AgeSkill[] = [
  { fff: "Agrandir l'espace de jeu effectif en largeur et profondeur", simple: "Se placer loin et large pour aider son équipe." },
  { fff: "Sécuriser et maîtriser la possession", simple: "Garder le ballon pour son équipe." },
  { fff: "Garder le temps d'avance pour finir l'action", simple: "Aller vite vers le but quand il y a de l'espace." },
  { fff: "Se replacer sur l'axe ballon/but", simple: "Revenir entre le ballon et son but pour défendre." },
  { fff: "Reformer le bloc équipe", simple: "Revenir près de ses coéquipières quand on perd le ballon." }
];

export const AGE_BANDS: AgeBand[] = [
  {
    key: "u8-u9",
    label: "U8-U9",
    ages: "7 et 8 ans",
    skills: {
      jeu: JEU_BASE,
      technique: [
        { fff: "Contrôler des ballons au sol et d'enchaîner par un autre geste", simple: "Arrêter le ballon au sol et jouer tout de suite après." },
        { fff: "Frapper son ballon avec l'intérieur du pied", simple: "Faire une passe avec l'intérieur du pied." },
        { fff: "Conduire pied droit pied gauche et de changer de rythme et de direction", simple: "Avancer avec le ballon des deux pieds, en changeant de vitesse et de direction." },
        { fff: "Marquer", simple: "Marquer des buts." },
        { fff: "Récupérer le ballon", simple: "Reprendre le ballon à l'adversaire." },
        { fff: "Réaliser 10 contacts jonglerie pied droit ou pied gauche, 10 alternés", simple: "Jongler 10 fois avec un pied, puis 10 fois en changeant de pied." }
      ],
      mental: MENTAL,
      physique: [
        { fff: "Développer la vitesse de réaction et sa gestuelle", simple: "Réagir vite." },
        { fff: "Travailler la coordination, motricité", simple: "Bien coordonner ses bras et ses jambes." },
        { fff: "Maîtriser les différents déplacements et rythmes", simple: "Bien bouger : courir, sauter, changer de rythme." }
      ]
    },
    portrait: [],
    needs: [
      "Avoir du plaisir avant tout : c'est le plaisir qui la fait revenir et progresser.",
      "Bouger beaucoup, avec et sans ballon : courir, sauter, changer de direction.",
      "Être encouragée : la mettre en confiance l'aide à apprendre."
    ]
  },
  {
    key: "u10-u11",
    label: "U10-U11",
    ages: "9 et 10 ans",
    skills: {
      jeu: [
        JEU_BASE[0],
        { fff: "Jouer vers l'avant collectivement ou individuellement entre les lignes adverses", simple: "Faire avancer le ballon vers le but adverse, en passe ou en dribble." },
        JEU_BASE[1],
        { fff: "Changer de rythme de jeu", simple: "Savoir quand jouer vite et quand prendre son temps." },
        JEU_BASE[2],
        { fff: "Réagir à la perte et empêcher l'adversaire de s'organiser", simple: "Quand on perd le ballon, aller le chercher tout de suite." },
        JEU_BASE[3],
        JEU_BASE[4],
        { fff: "Récupérer le ballon proche de son but", simple: "Reprendre le ballon près de son but." }
      ],
      technique: [
        { fff: "Contrôler des ballons au sol pied droit, pied gauche et d'enchaîner par un autre geste", simple: "Arrêter le ballon des deux pieds et jouer tout de suite après." },
        { fff: "Frapper son ballon pied droit, pied gauche avec les différentes surfaces de contact, notamment de l'intérieur du pied", simple: "Faire des passes et des tirs des deux pieds." },
        { fff: "Conduire pied droit pied gauche et de changer de rythme et de direction", simple: "Avancer avec le ballon des deux pieds, en changeant de vitesse et de direction." },
        { fff: "Conserver le ballon en utilisant son corps", simple: "Protéger le ballon avec son corps." },
        { fff: "Marquer en un contre un avec le gardien", simple: "Marquer seule devant la gardienne." },
        { fff: "Enchaîner une conduite, une feinte et un dribble en rythme", simple: "Avancer, faire une feinte et dribbler sans s'arrêter." },
        { fff: "Récupérer le ballon dans les pieds de l'adversaire", simple: "Prendre le ballon dans les pieds de l'adversaire." },
        { fff: "Réaliser 50 contacts jonglerie pied droit ou pied gauche, 25 alternés et 10 têtes", simple: "Jongler 50 fois, 25 fois en changeant de pied, et 10 fois de la tête." }
      ],
      mental: MENTAL,
      physique: [
        { fff: "Développer la vitesse", simple: "Devenir plus rapide." },
        { fff: "Travailler la coordination, motricité", simple: "Bien coordonner ses bras et ses jambes." }
      ]
    },
    portrait: [
      "Elle est curieuse.",
      "Elle a envie d'apprendre.",
      "Elle pense aux autres.",
      "Elle a besoin de s'affirmer.",
      "Elle comprend des plans de jeu simples.",
      "Elle prend ses premières responsabilités."
    ],
    needs: [
      "Être encouragée : la valoriser et la mettre en confiance l'aide à apprendre.",
      "Travailler sa vitesse et son endurance, par exemple en jouant dehors et en courant.",
      "Apprendre à faire des choix : lui demander ce qu'elle a décidé de faire et pourquoi.",
      "Bouger avec et sans ballon pour mieux contrôler son corps."
    ]
  },
  {
    key: "u12-u13",
    label: "U12-U13",
    ages: "11 et 12 ans",
    skills: {
      jeu: [
        JEU_BASE[0],
        { fff: "Jouer vers l'avant collectivement ou individuellement entre les lignes adverses", simple: "Faire avancer le ballon vers le but adverse, en passe ou en dribble." },
        JEU_BASE[1],
        { fff: "Changer de rythme de jeu, fixer dans une zone pour jouer dans une autre", simple: "Attirer les adversaires d'un côté pour jouer de l'autre." },
        JEU_BASE[2],
        { fff: "Réagir à la perte et empêcher l'adversaire de s'organiser", simple: "Quand on perd le ballon, aller le chercher tout de suite." },
        JEU_BASE[3],
        JEU_BASE[4],
        { fff: "Récupérer le ballon proche de son but", simple: "Reprendre le ballon près de son but." },
        { fff: "Protéger son but en déséquilibre", simple: "Défendre son but même quand l'équipe est en difficulté." }
      ],
      technique: [
        { fff: "Contrôler des ballons au sol pied droit, pied gauche et d'enchaîner par un autre geste", simple: "Arrêter le ballon des deux pieds et jouer tout de suite après." },
        { fff: "Frapper son ballon pied droit, pied gauche avec les différentes surfaces de contact, notamment de l'intérieur du pied", simple: "Faire des passes et des tirs des deux pieds." },
        { fff: "Remiser ou dévier le ballon", simple: "Remettre le ballon en une touche à une coéquipière." },
        { fff: "Conserver le ballon en utilisant son corps", simple: "Protéger le ballon avec son corps." },
        { fff: "Marquer en un contre un avec le gardien", simple: "Marquer seule devant la gardienne." },
        { fff: "Trouver la bonne distance et le bon moment pour marquer", simple: "Choisir le bon moment et la bonne distance pour tirer." },
        { fff: "Enchaîner une conduite, une feinte et un dribble en rythme", simple: "Avancer, faire une feinte et dribbler sans s'arrêter." },
        { fff: "Jouer un ballon aérien de volée", simple: "Frapper un ballon qui arrive dans les airs." },
        { fff: "Récupérer le ballon dans les pieds de l'adversaire", simple: "Prendre le ballon dans les pieds de l'adversaire." },
        { fff: "Réaliser 50 contacts jonglerie pied droit, pied gauche, alternés tête, 20 m aller retour", simple: "Jongler en avançant sur 20 mètres, aller-retour, des deux pieds et de la tête." }
      ],
      mental: MENTAL,
      physique: [
        { fff: "Développer la vitesse", simple: "Devenir plus rapide." },
        { fff: "Travailler la coordination, motricité", simple: "Bien coordonner ses bras et ses jambes." },
        { fff: "Travailler les étirements", simple: "Faire ses étirements." },
        { fff: "Travailler le gainage", simple: "Renforcer son ventre et son dos." }
      ]
    },
    portrait: [
      "Elle aime réfléchir par elle-même et prendre des risques.",
      "Elle cherche à avoir confiance en elle.",
      "Elle est curieuse et veut progresser.",
      "Elle grandit vite par moments : ses os et ses muscles sont alors plus fragiles.",
      "C'est le meilleur âge pour apprendre de nouveaux gestes.",
      "Elle comprend des plans de jeu plus compliqués."
    ],
    needs: [
      "Un cadre qui la rassure et des modèles à suivre.",
      "Travailler sa rapidité, sa coordination et son endurance.",
      "Gérer sa fatigue et ses douleurs : se reposer, et voir un médecin si une douleur dure.",
      "Beaucoup de jeux et de répétitions avec le ballon pour enrichir sa technique."
    ]
  }
];

/** La bande d'âge FFF d'une joueuse, d'après son année de naissance (catégorie de la saison 2026-2027 : U = 2027 - année).
 *  Une joueuse de 13 ans ou plus prend la grille U12-U13, la plus avancée du guide. */
export function ageBandFor(birthYear: number | null | undefined, seasonEndYear = 2027): AgeBand | null {
  if (!birthYear || !Number.isFinite(birthYear)) return null;
  const u = seasonEndYear - birthYear;
  // Date de naissance mal saisie (ex. 2026) : pas de comparaison plutôt qu'une fausse.
  if (u < 6 || u > 17) return null;
  if (u <= 9) return AGE_BANDS[0];
  if (u <= 11) return AGE_BANDS[1];
  return AGE_BANDS[2];
}

export const birthYearOf = (dob: string | null | undefined): number | null => {
  const y = Number(String(dob ?? "").slice(0, 4));
  return y > 1990 && y < 2100 ? y : null;
};

/** Où elle se situe pour son âge, d'après la note d'un volet (sur 5). Mêmes seuils partout (page et mot). */
export type AgeStanding = "avance" | "attendu" | "chemin";
export function ageStanding(value: number | null | undefined): AgeStanding | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (value >= 4.3) return "avance";
  if (value >= 3.5) return "attendu";
  return "chemin";
}

export const STANDING_TEXT: Record<AgeStanding, { label: string; sentence: string; color: string }> = {
  avance: { label: "En avance pour son âge", sentence: "Elle fait déjà plus que ce qu'on attend d'une fille de son âge.", color: "#4b1f78" },
  attendu: { label: "Comme attendu pour son âge", sentence: "Elle fait ce qu'on attend d'une fille de son âge.", color: "#8a5cd0" },
  chemin: { label: "En train d'apprendre", sentence: "Elle apprend encore ce qu'on attend d'une fille de son âge. C'est normal : elle progresse à son rythme.", color: "#c9a227" }
};

/** Les volets du bulletin reliés aux volets de la FFF. */
export const DOMAIN_TO_AGE: Record<"technique" | "jeu" | "physique" | "mental", AgeDomain> = {
  technique: "technique",
  jeu: "jeu",
  physique: "physique",
  mental: "mental"
};

export const AGE_DOMAIN_TITLE: Record<AgeDomain, string> = {
  technique: "Avec le ballon",
  jeu: "Comprendre le jeu",
  physique: "Son corps",
  mental: "Sa tête et son cœur"
};

/** L'année de naissance à utiliser : celle de la date de naissance si elle est plausible, sinon celle de sa catégorie
 *  (« 2015 », « 2014-2013 » : la plus récente). Certaines fiches n'ont pas de date ou une date mal saisie. */
export function playerBirthYear(dob: string | null | undefined, category: string | null | undefined, seasonEndYear = 2027): number | null {
  const y = birthYearOf(dob);
  if (y && seasonEndYear - y >= 6 && seasonEndYear - y <= 17) return y;
  const years = (String(category ?? "").match(/\d{4}/g) ?? []).map(Number);
  return years.length ? Math.max(...years) : null;
}

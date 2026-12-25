/** Blogue de New Valkyria (JP, 9 déc. 2026) : des articles qui répondent aux questions que les parents tapent dans
 *  Google ou posent aux IA (« soccer pour fille », « à quel âge », « l'hiver »). Un article = une entrée ici ;
 *  le plan du site, la page /blogue et llms.txt le reprennent. Rien d'inventé sur l'école : ses faits viennent de
 *  `seo-cities.ts` et de la foire aux questions. */

export interface BlogSection {
  heading: string;
  paragraphs: string[];
}

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  publishedOn: string;
  sections: BlogSection[];
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "a-quel-age-commencer-le-soccer-fille",
    title: "À quel âge une fille peut-elle commencer le soccer?",
    description:
      "Le bon âge pour commencer le soccer, ce qu'une fille apprend à chaque étape entre 5 et 14 ans, et comment choisir un groupe où elle va vraiment progresser.",
    publishedOn: "2026-12-09",
    sections: [
      {
        heading: "Il n'est jamais trop tôt pour toucher le ballon",
        paragraphs: [
          "Dès 4 ou 5 ans, une fille peut jouer au soccer sous forme de jeux : courir avec le ballon, l'arrêter, viser une cible. À cet âge, le but est le plaisir et la coordination, pas la compétition.",
          "Entre 6 et 8 ans, elle commence à comprendre le jeu à plusieurs. C'est le meilleur moment pour multiplier les touches de ballon : plus elle touche le ballon tôt, plus il devient naturel."
        ]
      },
      {
        heading: "De 8 à 12 ans : l'âge d'or de la technique",
        paragraphs: [
          "Les entraîneurs parlent souvent de « l'âge d'or des apprentissages » : entre 8 et 12 ans, les enfants apprennent les gestes techniques plus vite qu'à n'importe quel autre moment. Conduite de balle, contrôle orienté, passe des deux pieds, feintes : c'est le moment de les répéter des centaines de fois.",
          "C'est aussi l'âge où plusieurs filles décrochent du sport parce qu'elles se sentent moins bonnes ou moins à leur place. Un groupe de filles du même âge, où chacune touche souvent le ballon et reçoit des corrections, fait une grande différence."
        ]
      },
      {
        heading: "Après 12 ans : il n'est pas trop tard",
        paragraphs: [
          "Une fille qui commence à 11, 12 ou 13 ans peut tout à fait rattraper les autres si elle s'entraîne avec intensité et beaucoup de ballon. La motivation compte plus que l'âge de départ.",
          "À cet âge, on ajoute la prise d'information (regarder avant de recevoir), les décisions sous pression et la confiance dans les duels."
        ]
      },
      {
        heading: "Comment choisir un bon groupe",
        paragraphs: [
          "Regardez trois choses : la taille du groupe (moins de 10 joueuses par éducateur, c'est mieux), le temps passé avec un ballon dans les pieds, et la façon dont on vous informe de la progression de votre fille.",
          "Chez New Valkyria, les filles de 8 à 14 ans s'entraînent par année de naissance, avec un éducateur pour 6 à 8 joueuses, et les parents reçoivent un bulletin de progression deux fois par saison. Le plus simple pour savoir si ça lui plaît : une pratique d'essai gratuite."
        ]
      }
    ]
  },
  {
    slug: "pourquoi-un-entrainement-de-soccer-pour-filles",
    title: "Pourquoi choisir un entraînement de soccer réservé aux filles?",
    description:
      "Groupe mixte ou groupe de filles? Ce qui change pour la confiance, les touches de ballon et la progression d'une joueuse de soccer entre 8 et 14 ans.",
    publishedOn: "2026-12-09",
    sections: [
      {
        heading: "Plus de ballon, plus de confiance",
        paragraphs: [
          "Dans beaucoup de groupes mixtes, les filles touchent moins souvent le ballon : elles attendent, elles passent, elles osent moins tenter un dribble. Entre filles du même âge, chacune prend sa place.",
          "La confiance se construit à force d'essayer, de rater et de réussir. Un climat où l'erreur est normale et encouragée est ce qui fait progresser le plus vite."
        ]
      },
      {
        heading: "Un entraînement pensé pour elles",
        paragraphs: [
          "Les filles ne grandissent pas au même rythme que les garçons et ne vivent pas le sport de la même façon. Un bon programme en tient compte : échauffement, prévention des blessures, communication, place donnée à chaque joueuse.",
          "Garder les filles dans le sport à l'adolescence est un vrai enjeu : un groupe où elles se sentent bien et voient leurs progrès est la meilleure façon de les garder actives."
        ]
      },
      {
        heading: "Des modèles et une équipe",
        paragraphs: [
          "S'entraîner avec d'autres filles qui aiment le soccer crée des amitiés et une identité d'équipe. Les capitaines à tour de rôle, les petits tournois en fin de pratique et les matchs contre d'autres clubs donnent à chacune une occasion de briller.",
          "New Valkyria est une école de soccer 100 % filles dans les Laurentides et Lanaudière : à Sainte-Thérèse, à Prévost et à Terrebonne. Votre fille peut essayer une pratique gratuitement avec son groupe d'âge."
        ]
      }
    ]
  },
  {
    slug: "soccer-hiver-filles-laurentides",
    title: "Soccer d'hiver dans les Laurentides pour les filles : où jouer en 2027",
    description:
      "Gymnase, futsal, terrain intérieur : comment une joueuse de soccer peut continuer à progresser pendant l'hiver dans les Laurentides et Lanaudière.",
    publishedOn: "2026-12-09",
    sections: [
      {
        heading: "L'hiver, la saison où l'on prend de l'avance",
        paragraphs: [
          "Au Québec, la saison de soccer extérieur s'arrête à l'automne. Les joueuses qui continuent à toucher le ballon l'hiver reviennent au printemps avec une longueur d'avance, surtout techniquement.",
          "Le gymnase et le futsal sont parfaits pour ça : petit espace, ballon souvent au pied, décisions rapides. On travaille la conduite de balle, le contrôle, la passe et le ball mastery dans un espace réduit."
        ]
      },
      {
        heading: "Ce qu'une bonne semaine d'hiver contient",
        paragraphs: [
          "Une ou deux pratiques techniques par semaine en gymnase, des petits matchs à effectif réduit, et quelques minutes de routine de ballon à la maison. La régularité compte plus que la quantité.",
          "Pour les joueuses plus avancées, s'ajoutent des pratiques d'équipe sur terrain intérieur et des matchs amicaux contre d'autres clubs."
        ]
      },
      {
        heading: "Où s'entraîner cet hiver",
        paragraphs: [
          "New Valkyria s'entraîne tout l'hiver : le lundi et le mercredi soir à Sainte-Thérèse (École de la Voltige), le jeudi soir à Prévost (École des Falaises), et le dimanche à Terrebonne (Complexe sportif Terrebonne) pour les pratiques d'équipe et les matchs.",
          "Les groupes sont formés par année de naissance, pour les filles de 8 à 14 ans. Une pratique d'essai gratuite permet de voir si le groupe lui convient."
        ]
      },
      {
        heading: "Soccer d'hiver 2027 dans les Laurentides : les dates",
        paragraphs: [
          "Les pratiques reprennent le lundi 4 janvier 2027 et vont jusqu'à la mi-avril. Du 4 au 20 janvier, celles du lundi et du mercredi ont lieu à Blainville ; dès le 25 janvier, elles sont à Sainte-Thérèse. À Prévost, c'est le jeudi, du 7 janvier au 15 avril.",
          "Pour l'horaire de la ligue ou des sélections régionales, il faut voir le site de l'association régionale. Pour des cours de soccer l'hiver, juste entre filles, on peut commencer en cours de saison : le premier essai est gratuit."
        ]
      }
    ]
  }
];

export function postBySlug(slug: string): BlogPost | null {
  return BLOG_POSTS.find((p) => p.slug === slug) ?? null;
}

export function formatPostDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
}

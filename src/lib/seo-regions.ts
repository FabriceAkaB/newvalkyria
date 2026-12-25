import { cityByName, kmBetween } from "@/lib/club-map-core";
import { SEO_CITIES, type SeoCity } from "@/lib/seo-cities";
import type { FAQItem } from "@/types/contracts";

/** Laurentides et Lanaudière au complet (JP, 24 déc. 2026 : « être premier sur soccer fille dans toute la région, il y a un
 *  marché à prendre à Joliette »). Deux pages de région, et quelques villes où l'école n'a PAS de gymnase : la page le dit
 *  franchement, donne l'endroit le plus proche et demande qui veut un groupe là. Une page par petite ville, avec le même
 *  texte, serait une page satellite pour Google : les autres villes sont dans la page de leur région. Fichier pur, testé. */

export interface Venue {
  city: string;
  slug: string;
  /** Kilomètres à vol d'oiseau. */
  km: number;
}
/** Les pratiques de groupe, de la plus proche à la plus loin (Blainville = petits groupes, pas une pratique de groupe). */
export function venuesNear(town: string): Venue[] {
  const from = cityByName(town);
  if (!from) return [];
  return SEO_CITIES.flatMap((c) => {
    const to = cityByName(c.name);
    return to ? [{ city: c.name, slug: c.slug, km: Math.round(kmBetween(from, to)) }] : [];
  }).sort((a, b) => a.km - b.km);
}
const WHEN: Record<string, string> = { "sainte-therese": "lundi et mercredi soir", prevost: "jeudi soir", terrebonne: "certains dimanches", blainville: "très petits groupes, vendredi et samedi" };
export const venueWhen = (slug: string) => WHEN[slug] ?? "";

export interface SeoRegion {
  slug: string;
  name: string;
  in: string;
  title: string;
  description: string;
  intro: string;
  towns: string[];
}
export const SEO_REGIONS: SeoRegion[] = [
  {
    slug: "laurentides",
    name: "Laurentides",
    in: "dans les Laurentides",
    title: "Soccer pour filles, Laurentides : cours, hiver 2027",
    description: "Où jouer au soccer entre filles dans les Laurentides : Sainte-Thérèse, Blainville, Prévost. Filles de 8 à 14 ans, en gymnase tout l'hiver. Trouvez l'endroit le plus proche. Essai gratuit.",
    intro: "Dans les Laurentides, nos filles s'entraînent en gymnase à Sainte-Thérèse, à Blainville et à Prévost. Le sud de la région va surtout à Sainte-Thérèse le lundi et le mercredi. Le nord, de Saint-Jérôme à Sainte-Agathe, va à Prévost le jeudi.",
    towns: ["Sainte-Thérèse", "Blainville", "Rosemère", "Lorraine", "Boisbriand", "Bois-des-Filion", "Sainte-Anne-des-Plaines", "Mirabel", "Saint-Eustache", "Deux-Montagnes", "Sainte-Marthe-sur-le-Lac", "Saint-Jérôme", "Prévost", "Sainte-Sophie", "Saint-Hippolyte", "Saint-Colomban", "Saint-Sauveur", "Morin-Heights", "Sainte-Adèle", "Sainte-Agathe-des-Monts", "Lachute", "Mont-Tremblant"]
  },
  {
    slug: "lanaudiere",
    name: "Lanaudière",
    in: "dans Lanaudière",
    title: "Soccer pour filles, Lanaudière : inscription, hiver 2027",
    description: "Soccer entre filles dans Lanaudière : pratiques d'équipe et matchs le dimanche à Terrebonne, pour les filles de 8 à 14 ans de Joliette, Repentigny, Mascouche et des environs. Essai gratuit.",
    intro: "Dans Lanaudière, nos équipes de filles s'entraînent et jouent certains dimanches au Complexe sportif Terrebonne. Les pratiques de la semaine ont lieu à Sainte-Thérèse et à Prévost, dans la région voisine.",
    towns: ["Terrebonne", "Mascouche", "Repentigny", "L'Assomption", "Saint-Lin-Laurentides", "Joliette", "Rawdon"]
  }
];
export const regionBySlug = (slug: string) => SEO_REGIONS.find((r) => r.slug === slug) ?? null;

/** Villes sans gymnase à nous, choisies d'après ce que les parents tapent et les places encore libres sur Google. */
export interface NearTown {
  slug: string;
  name: string;
  /** Page de sa région ; null = ville voisine de nos deux régions. */
  region: string | null;
  title: string;
  description: string;
  /** Propre à la ville : comment une famille d'ici s'organise vraiment. */
  text: string[];
  around: string[];
  /** Ce que les parents d'ici tapent vraiment : cours, intérieur, inscription. */
  more?: { title: string; text: string }[];
}
export const NEAR_TOWNS: NearTown[] = [
  {
    slug: "joliette",
    name: "Joliette",
    region: "lanaudiere",
    title: "Soccer pour filles près de Joliette : enfants 8 à 14 ans",
    description: "Soccer entre filles pour les 8 à 14 ans de Joliette : à l'intérieur, certains dimanches, à Terrebonne. Essai gratuit. Dites-nous si vous voulez un groupe à Joliette.",
    text: [
      "Nous n'avons pas encore de gymnase à Joliette. Pour l'instant, votre fille peut venir nous voir à Terrebonne, certains dimanches en fin d'après-midi : pas de route un soir d'école.",
      "Le dimanche, c'est une pratique d'équipe : des filles de son âge, sur un grand terrain intérieur, avec des jeux et de vrais petits matchs. C'est la meilleure journée pour un premier essai quand on vient de Joliette."
    ],
    around: ["Notre-Dame-des-Prairies", "Saint-Charles-Borromée", "Saint-Thomas", "Saint-Paul", "Crabtree"],
    more: [
      { title: "Des cours de soccer, pas une ligue", text: "À Joliette, votre club de ville organise la saison. Nous, on donne des cours : une pratique dirigée, le ballon au pied du début à la fin, et une coach qui vous dit ce que votre fille a travaillé. C'est ce que cherchent les parents qui tapent « cours de soccer Joliette »." },
      { title: "Soccer intérieur, tout l'hiver", text: "De janvier à avril, tout se passe à l'intérieur. Le dimanche à Terrebonne, c'est un vrai terrain synthétique couvert. La semaine, à Prévost et à Sainte-Thérèse, c'est en gymnase." },
      { title: "Inscription : par où commencer", text: "Commencez par l'essai gratuit, sans rien payer. Le quiz d'une minute vous donne la prochaine date pour son âge. Si elle aime ça, l'inscription se fait en ligne, et on déduit les pratiques déjà passées." }
    ]
  },
  {
    slug: "repentigny",
    name: "Repentigny",
    region: "lanaudiere",
    title: "Soccer pour filles, Repentigny : intérieur, hiver 2027",
    description: "Soccer intérieur entre filles pour les 8 à 14 ans de Repentigny, Le Gardeur et L'Assomption : pratiques d'équipe et matchs le dimanche, tout près, à Terrebonne. Essai gratuit.",
    text: [
      "De Repentigny, Terrebonne est tout près. Nos équipes de filles y jouent à l'intérieur certains dimanches, de janvier à avril, au Complexe sportif Terrebonne.",
      "Votre fille joue peut-être déjà dans une équipe où il y a peu de filles. Ici, il y a seulement des filles, classées par année de naissance, avec une coach qui lui dit quoi travailler."
    ],
    around: ["Le Gardeur", "L'Assomption", "Charlemagne", "Saint-Sulpice", "Lavaltrie"],
    more: [{ title: "Soccer intérieur pour enfants, l'hiver", text: "Le dimanche à Terrebonne, votre fille joue sur un terrain synthétique couvert, avec des filles de son âge. C'est du vrai soccer, pas seulement des exercices en ligne." }]
  },
  {
    slug: "mascouche",
    name: "Mascouche",
    region: "lanaudiere",
    title: "Soccer pour filles, Mascouche : hiver 2027, essai gratuit",
    description: "À Mascouche, votre fille de 8 à 14 ans peut jouer au soccer entre filles tout près : le dimanche à Terrebonne et la semaine à Sainte-Thérèse. Essai gratuit, inscription en ligne.",
    text: [
      "Mascouche est entre nos deux endroits : Terrebonne le dimanche pour l'équipe, Sainte-Thérèse la semaine pour la pratique en gymnase. Votre fille peut faire les deux.",
      "Le soir de semaine dépend de son âge. Le quiz d'une minute vous donne son groupe et sa prochaine date."
    ],
    around: ["Terrebonne", "Lachenaie", "La Plaine", "Saint-Lin-Laurentides", "Saint-Roch-de-l'Achigan"]
  },
  {
    slug: "mirabel",
    name: "Mirabel",
    region: "laurentides",
    title: "Soccer pour filles, Mirabel : hiver 2027 en gymnase",
    description: "Soccer d'hiver entre filles de 8 à 14 ans près de Mirabel : lundi et mercredi soir à Sainte-Thérèse, jeudi soir à Prévost, en gymnase. Essai gratuit, sans engagement.",
    text: [
      "Mirabel est grande, alors l'endroit le plus pratique dépend de votre secteur. De Saint-Janvier ou du Domaine-Vert, c'est Sainte-Thérèse ou Blainville. De Saint-Canut, c'est Prévost, le jeudi soir.",
      "On joue en gymnase tout l'hiver : le ballon va vite, l'espace est petit, et chaque fille le touche beaucoup plus que sur un grand terrain."
    ],
    more: [{ title: "Pour les enfants et les ados, de 8 à 14 ans", text: "Les groupes suivent l'année de naissance. Une fille de 9 ans ne joue pas avec une fille de 13 ans, et les plus avancées ont leur propre groupe." }],
    around: ["Saint-Janvier", "Saint-Canut", "Sainte-Scholastique", "Saint-Augustin", "Sainte-Anne-des-Plaines"]
  },
  {
    slug: "saint-eustache",
    name: "Saint-Eustache",
    region: "laurentides",
    title: "Soccer pour filles, Saint-Eustache : intérieur, 8 à 14 ans",
    description: "Soccer intérieur entre filles pour Saint-Eustache, Deux-Montagnes et Sainte-Marthe-sur-le-Lac : en gymnase à Sainte-Thérèse, lundi et mercredi soir. Essai gratuit, 8 à 14 ans.",
    text: [
      "De Saint-Eustache et de Deux-Montagnes, nos pratiques les plus proches sont à Sainte-Thérèse, en gymnase. Les plus jeunes viennent surtout le mercredi vers 18 h, les plus grandes le lundi vers 19 h 30.",
      "C'est une école de soccer seulement pour les filles. Elles se connaissent, elles s'encouragent, et la nouvelle a une place dès la première pratique."
    ],
    around: ["Deux-Montagnes", "Sainte-Marthe-sur-le-Lac", "Pointe-Calumet", "Saint-Joseph-du-Lac", "Boisbriand"]
  },
  {
    slug: "saint-jerome",
    name: "Saint-Jérôme",
    region: "laurentides",
    title: "Soccer pour filles, Saint-Jérôme : cours, hiver 2027",
    description: "Cours de soccer entre filles pour les 8 à 14 ans de Saint-Jérôme : le jeudi soir en gymnase, à Prévost, la ville voisine. Tout l'hiver 2027. Essai gratuit, inscription en ligne.",
    text: [
      "Saint-Jérôme et Prévost se touchent. Le jeudi soir, nos filles s'entraînent en gymnase à l'École des Falaises de Prévost : une plage vers 18 h 30, une autre vers 19 h 50, selon l'âge.",
      "C'est un cours, pas une ligue : une heure et quart de ballon, de jeux et de petits matchs, avec une coach qui suit la progression de chaque fille par écrit."
    ],
    around: ["Bellefeuille", "Lafontaine", "Saint-Antoine", "Saint-Colomban", "Sainte-Sophie"]
  },
  {
    slug: "rosemere",
    name: "Rosemère",
    region: "laurentides",
    title: "Soccer pour filles, Rosemère : enfants de 8 à 14 ans",
    description: "Soccer entre filles tout près de Rosemère et de Lorraine : lundi et mercredi soir en gymnase, à Sainte-Thérèse. Groupes par année de naissance, de 8 à 14 ans. Essai gratuit.",
    text: [
      "Rosemère est voisine de Sainte-Thérèse, où se trouve notre gymnase de la semaine. Pour beaucoup de familles de Rosemère et de Lorraine, c'est la pratique la plus simple : un soir par semaine, tout près.",
      "Les filles sont groupées par année de naissance. Celles qui veulent aller plus loin peuvent passer dans un groupe avancé, quand elles sont prêtes."
    ],
    around: ["Lorraine", "Bois-des-Filion", "Boisbriand", "Sainte-Thérèse"]
  },
  {
    slug: "l-assomption",
    name: "L'Assomption",
    region: "lanaudiere",
    title: "Soccer pour filles, L'Assomption : intérieur, hiver 2027",
    description: "Soccer intérieur entre filles pour les 8 à 14 ans de L'Assomption, Lavaltrie et L'Épiphanie : pratiques d'équipe certains dimanches, à Terrebonne. Essai gratuit.",
    text: [
      "De L'Assomption, l'endroit le plus proche est Terrebonne. On y joue à l'intérieur certains dimanches en fin d'après-midi, de janvier à avril.",
      "Si votre fille joue l'été dans son club de ville, l'hiver est le bon moment pour essayer : plus petit terrain, plus de ballon, et seulement des filles autour d'elle."
    ],
    around: ["L'Épiphanie", "Lavaltrie", "Repentigny", "Saint-Sulpice", "Saint-Roch-de-l'Achigan"]
  },
  {
    slug: "saint-sauveur",
    name: "Saint-Sauveur",
    region: "laurentides",
    title: "Soccer pour filles, Saint-Sauveur et Sainte-Adèle",
    description: "Soccer entre filles pour les Pays-d'en-Haut : Saint-Sauveur, Sainte-Adèle, Piedmont, Morin-Heights. Le jeudi soir en gymnase à Prévost, de 8 à 14 ans. Essai gratuit.",
    text: [
      "Dans les Pays-d'en-Haut, il y a peu de soccer l'hiver, et encore moins juste pour les filles. Notre gymnase de Prévost est le plus proche, le jeudi soir.",
      "Les filles de Saint-Sauveur, de Sainte-Adèle et de Piedmont y retrouvent des joueuses de leur âge, du début janvier à la mi-avril."
    ],
    around: ["Sainte-Adèle", "Piedmont", "Morin-Heights", "Sainte-Anne-des-Lacs", "Sainte-Marguerite-du-Lac-Masson"]
  },
  {
    slug: "laval",
    name: "Laval",
    region: null,
    title: "Soccer pour filles près de Laval : 8 à 14 ans, essai gratuit",
    description: "Soccer pour filles de Laval, de 8 à 14 ans : en gymnase à Sainte-Thérèse, juste de l'autre côté du pont. Lundi et mercredi soir, groupes 100 % filles. Essai gratuit.",
    text: [
      "Nous n'avons pas de gymnase à Laval. Mais Sainte-Thérèse est juste au nord de la rivière, par l'autoroute 15. Pour une famille d'Auteuil, de Vimont ou de Sainte-Rose, c'est souvent plus simple que de traverser l'île.",
      "Laval a de grands clubs. Ce qu'on offre est différent : une école où il n'y a que des filles, en petits groupes, avec un suivi écrit de sa progression."
    ],
    around: ["Sainte-Rose", "Auteuil", "Vimont", "Fabreville", "Rosemère"]
  }
];
export const nearTownBySlug = (slug: string) => NEAR_TOWNS.find((t) => t.slug === slug) ?? null;
export const pageOfTown = (name: string): string | null => SEO_CITIES.find((c: SeoCity) => c.name === name)?.slug ?? NEAR_TOWNS.find((t) => t.name === name)?.slug ?? null;

export function nearTownFaq(t: NearTown): FAQItem[] {
  const v = venuesNear(t.name).filter((x) => x.slug !== "blainville");
  return [
    { id: `${t.slug}-ou`, question: `Y a-t-il du soccer juste pour les filles à ${t.name}?`, answer: `New Valkyria n'a pas encore de gymnase à ${t.name}. La pratique la plus proche est à ${v[0].city}, à environ ${v[0].km} km à vol d'oiseau (${venueWhen(v[0].slug)}), puis à ${v[1].city}, à environ ${v[1].km} km (${venueWhen(v[1].slug)}). Les groupes sont 100 % filles, de 8 à 14 ans.` },
    { id: `${t.slug}-groupe`, question: `Allez-vous ouvrir un groupe à ${t.name}?`, answer: `Rien n'est décidé. Nous ouvrons un nouvel endroit quand assez de familles le demandent. Répondez au quiz d'une minute en indiquant ${t.name} : votre demande est gardée et compte.` },
    { id: `${t.slug}-essai`, question: "L'essai est-il gratuit?", answer: "Oui. Votre fille fait une vraie pratique avec des filles de son âge, sans engagement. La demande se fait en ligne sur newvalkyria.com/trouver-son-groupe." }
  ];
}
export function regionFaq(r: SeoRegion): FAQItem[] {
  return [
    { id: `${r.slug}-ou`, question: `Où jouer au soccer entre filles ${r.in}?`, answer: `${r.intro} Les groupes sont 100 % filles, de 8 à 14 ans, classés par année de naissance.` },
    { id: `${r.slug}-loin`, question: "Ma ville est loin. Est-ce que ça vaut la peine de demander?", answer: "Oui. Nous ouvrons un nouvel endroit quand assez de familles le demandent. Le quiz d'une minute garde votre ville et vous donne la pratique la plus proche en attendant." },
    { id: `${r.slug}-hiver`, question: `Y a-t-il du soccer d'hiver pour filles ${r.in}?`, answer: "Oui. La saison d'hiver 2027 se joue à l'intérieur, en gymnase la semaine et sur terrain synthétique intérieur certains dimanches. Il est possible de commencer par un essai gratuit." }
  ];
}
/** Les prochaines pratiques ouvertes à un essai, une par groupe d'âge : de vraies dates, relues chaque heure. */
export function nextNear(town: string, acts: { date: string; start: string; city: string; years: number[]; elite: boolean }[], today: string, n = 4) {
  const km = new Map(venuesNear(town).map((v) => [v.city, v.km]));
  const seen = new Set<string>();
  return acts
    .filter((a) => a.date > today && !a.elite && km.has(a.city))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
    .filter((a) => {
      const k = a.years.join("-") + a.city;
      return seen.has(k) ? false : Boolean(seen.add(k));
    })
    .slice(0, n)
    .map((a) => ({ ...a, km: km.get(a.city)! }));
}
/** Toutes les adresses /soccer-filles/… de ce fichier. */
export const REGION_SLUGS = [...SEO_REGIONS.map((r) => r.slug), ...NEAR_TOWNS.map((t) => t.slug)];

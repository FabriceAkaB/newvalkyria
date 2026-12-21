import type { FAQItem } from "@/types/contracts";

/** Pages « soccer pour filles » par ville (JP, 9 déc. 2026 : être le premier choix quand un parent cherche
 *  « soccer pour fille » ou « foot pour fille » dans sa région, sur Google comme dans les IA).
 *  Seulement les villes où l'école s'entraîne vraiment (lieux tirés des pratiques de la saison) : une page par
 *  ville sans vraie activité serait vue par Google comme une page satellite. Faits seulement, rien d'inventé. */

export interface SeoCity {
  slug: string;
  name: string;
  region: string;
  venue: string;
  address: string;
  when: string;
  what: string;
  nearby: string[];
  /** Titre et description lus par Google quand la ville vise des mots précis (JP, 21 déc. 2026 : les mots que les
   *  parents tapent vraiment, voir docs/concurrence/concurrents-locaux-et-mots-cles-2026-12.md). */
  seoTitle?: string;
  seoDescription?: string;
  /** L'hiver en cours et comment s'inscrire : faits de l'horaire réel, à refaire à chaque saison. */
  season?: { title: string; text: string; faq: { question: string; answer: string }[] };
}

export const SEO_CITIES: SeoCity[] = [
  {
    slug: "sainte-therese",
    name: "Sainte-Thérèse",
    region: "Laurentides (Basses-Laurentides)",
    venue: "École de la Voltige (gymnase, futsal)",
    address: "191, rue Saint-Pierre, Sainte-Thérèse",
    when: "le lundi et le mercredi en soirée (une plage vers 18 h, une autre vers 19 h 30)",
    what: "Pratiques de la semaine par année de naissance, groupes réguliers et groupes avancés.",
    nearby: ["Blainville", "Rosemère", "Boisbriand", "Lorraine", "Bois-des-Filion", "Sainte-Anne-des-Plaines"]
  },
  {
    slug: "prevost",
    name: "Prévost",
    region: "Laurentides (Rivière-du-Nord)",
    venue: "École des Falaises (gymnase, futsal)",
    address: "977, rue Marchand, Prévost",
    when: "le jeudi en soirée (une plage vers 18 h 30, une autre vers 19 h 50)",
    what: "Pratiques de la semaine par année de naissance, pour les familles du nord des Laurentides.",
    nearby: ["Saint-Jérôme", "Sainte-Anne-des-Lacs", "Piedmont", "Saint-Hippolyte", "Sainte-Sophie", "Mirabel"],
    seoTitle: "Cours de soccer pour filles, Prévost et Saint-Jérôme | Hiver 2027",
    seoDescription: "Cours de soccer pour filles de 8 à 14 ans à Prévost, ville voisine de Saint-Jérôme : le jeudi soir en gymnase, tout l'hiver 2027. Essai gratuit, inscription en ligne.",
    season: {
      title: "Cours de soccer de l'hiver 2027, près de Saint-Jérôme",
      text: "Les cours de l'hiver 2027 ont lieu chaque jeudi soir, du 7 janvier au 15 avril, à l'École des Falaises de Prévost, la ville voisine de Saint-Jérôme. On joue en gymnase, au chaud, avec beaucoup de ballon.",
      faq: [{ question: "Y a-t-il des cours de soccer pour filles près de Saint-Jérôme, à Prévost?", answer: "Oui. Les filles de 8 à 14 ans de Saint-Jérôme s'entraînent avec nous à Prévost, à l'École des Falaises, le jeudi soir du 7 janvier au 15 avril 2027. L'essai est gratuit et l'inscription se fait en ligne sur newvalkyria.com/inscription." }]
    }
  },
  {
    slug: "terrebonne",
    name: "Terrebonne",
    region: "Lanaudière (Les Moulins)",
    venue: "Complexe sportif Terrebonne, Centre de soccer multifonctionnel",
    address: "2475, boul. des Entreprises, Terrebonne",
    when: "le dimanche",
    what: "Pratiques d'équipe des groupes avancés et intermédiaires, et nos matchs contre d'autres clubs et académies.",
    nearby: ["Mascouche", "Lachenaie", "Bois-des-Filion", "Repentigny", "Blainville", "Laval"],
    seoTitle: "Soccer pour filles à Terrebonne : inscription hiver 2027",
    seoDescription: "Inscription au soccer pour filles de 8 à 14 ans à Terrebonne, hiver 2027 : pratiques d'équipe et matchs le dimanche, en terrain intérieur. Essai gratuit.",
    season: {
      title: "Inscription au soccer à Terrebonne, hiver 2027",
      text: "Cet hiver, nos équipes jouent et s'entraînent certains dimanches, du 17 janvier au 18 avril, sur le terrain intérieur du Complexe sportif Terrebonne. Ces pratiques d'équipe s'ajoutent aux pratiques de la semaine à Sainte-Thérèse ou à Prévost.",
      faq: [{ question: "Comment inscrire ma fille au soccer à Terrebonne pour l'hiver 2027?", answer: "L'inscription se fait en ligne sur newvalkyria.com/inscription : vous choisissez l'année de naissance, le programme et le groupe. Les pratiques d'équipe ont lieu certains dimanches à Terrebonne et les pratiques de la semaine à Sainte-Thérèse ou à Prévost. Votre fille peut d'abord faire un essai gratuit." }]
    }
  },
  {
    slug: "blainville",
    name: "Blainville",
    region: "Laurentides (Thérèse-De Blainville)",
    venue: "Club des Recrues (salle d'entraînement intérieure)",
    address: "99, rue Émilien-Marcoux, local 108, Blainville",
    when: "le samedi en fin de journée et le vendredi soir",
    what: "Pratiques individuelles (solo) et semi-privé en très petit groupe : finition, ball mastery et prise de décision.",
    nearby: ["Sainte-Thérèse", "Mirabel", "Boisbriand", "Rosemère", "Sainte-Anne-des-Plaines", "Terrebonne"],
    seoTitle: "Soccer pour filles à Blainville : hiver 2027, essai gratuit",
    seoDescription: "Soccer d'hiver pour filles de 8 à 14 ans à Blainville : pratiques en gymnase et séances en très petit groupe, hiver 2027. Essai gratuit, inscription en ligne.",
    season: {
      title: "Soccer d'hiver 2027 à Blainville",
      text: "Du 4 au 20 janvier, nos pratiques de groupe du lundi et du mercredi soir ont lieu à l'École Chambéry, 100, rue de Bellevue, à Blainville. Dès le 25 janvier, elles se poursuivent à l'École de la Voltige, à Sainte-Thérèse, la ville voisine. Les séances individuelles et en très petit groupe restent au Club des Recrues.",
      faq: [{ question: "Où jouer au soccer l'hiver à Blainville quand on est une fille?", answer: "New Valkyria entraîne des filles de 8 à 14 ans en gymnase tout l'hiver : à l'École Chambéry de Blainville du 4 au 20 janvier 2027, puis à Sainte-Thérèse, la ville voisine, jusqu'à la mi-avril. L'essai est gratuit et l'inscription se fait en ligne sur newvalkyria.com/inscription." }]
    }
  }
];

export function cityBySlug(slug: string): SeoCity | null {
  return SEO_CITIES.find((c) => c.slug === slug) ?? null;
}

/** Questions propres à une ville, réponses courtes et exactes (reprises dans le FAQPage lu par Google et les IA). */
export function cityFaq(city: SeoCity): FAQItem[] {
  return [
    {
      id: `${city.slug}-ou`,
      question: `Où ont lieu les pratiques de soccer pour filles à ${city.name}?`,
      answer: `À ${city.venue}, ${city.address}, ${city.when}. ${city.what}`
    },
    ...(city.season?.faq ?? []).map((q, i) => ({ id: `${city.slug}-saison-${i}`, ...q })),
    {
      id: `${city.slug}-age`,
      question: `Quel âge faut-il avoir pour jouer au soccer avec New Valkyria à ${city.name}?`,
      answer: "Les groupes réunissent des filles de 8 à 14 ans, classées par année de naissance. L'école s'adresse aux joueuses motivées à progresser techniquement, avec des groupes réguliers et des groupes avancés."
    },
    {
      id: `${city.slug}-essai`,
      question: `Ma fille peut-elle faire un essai gratuit à ${city.name}?`,
      answer: "Oui. Elle fait une pratique d'essai gratuite avec son groupe d'âge, sans engagement. La demande se fait en ligne sur newvalkyria.com/inscription/essai, et l'équipe vous confirme la date."
    },
    {
      id: `${city.slug}-voisines`,
      question: `Les familles des villes voisines de ${city.name} peuvent-elles s'inscrire?`,
      answer: `Oui. L'école accueille les familles de toute la région, entre autres de ${city.nearby.slice(0, -1).join(", ")} et ${city.nearby[city.nearby.length - 1]}.`
    }
  ];
}

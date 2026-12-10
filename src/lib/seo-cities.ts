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
    nearby: ["Saint-Jérôme", "Sainte-Anne-des-Lacs", "Piedmont", "Saint-Hippolyte", "Sainte-Sophie", "Mirabel"]
  },
  {
    slug: "terrebonne",
    name: "Terrebonne",
    region: "Lanaudière (Les Moulins)",
    venue: "Complexe sportif Terrebonne, Centre de soccer multifonctionnel",
    address: "2475, boul. des Entreprises, Terrebonne",
    when: "le dimanche",
    what: "Pratiques d'équipe des groupes avancés et intermédiaires, et nos matchs contre d'autres clubs et académies.",
    nearby: ["Mascouche", "Lachenaie", "Bois-des-Filion", "Repentigny", "Blainville", "Laval"]
  },
  {
    slug: "blainville",
    name: "Blainville",
    region: "Laurentides (Thérèse-De Blainville)",
    venue: "Club des Recrues (salle d'entraînement intérieure)",
    address: "99, rue Émilien-Marcoux, local 108, Blainville",
    when: "le samedi en fin de journée et le vendredi soir",
    what: "Pratiques individuelles (solo) et semi-privé en très petit groupe : finition, ball mastery et prise de décision.",
    nearby: ["Sainte-Thérèse", "Mirabel", "Boisbriand", "Rosemère", "Sainte-Anne-des-Plaines", "Terrebonne"]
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

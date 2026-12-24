/** Les concepts de JP à essayer (JP, 23 déc. 2026) : du contenu qui peut devenir un service. On calcule ce que chacun
 *  rapporterait par heure de JP ; rien n'entre dans le résultat de la saison tant que ce n'est pas prouvé. */

export type ConceptStep = "essayer" | "marche" | "arrete";
export const CONCEPT_STEPS: { key: ConceptStep; label: string }[] = [
  { key: "essayer", label: "À essayer" },
  { key: "marche", label: "Ça marche" },
  { key: "arrete", label: "On arrête" }
];
export interface Concept {
  id: string;
  title: string;
  how: string;
  /** Comment le déléguer ou l'agrandir plus tard. */
  later: string;
  step: ConceptStep;
  /** Prix par personne ; null = gratuit pour l'instant, c'est du contenu. */
  priceCents: number | null;
  people: number | null;
  /** Heures de JP par personne, tournage compris. */
  hours: number | null;
}

export const DEFAULT_CONCEPTS: Concept[] = [
  { id: "match-eleve", title: "Je regarde ton match, puis je te coache", how: "Aller voir le match d'un élève, noter 3 choses à améliorer, le coacher seul ensuite, et en faire une vidéo.", later: "La famille envoie la vidéo du match, un coach la regarde, et on fait le suivi avec l'élève.", step: "essayer", priceCents: null, people: null, hours: null },
  { id: "coacher-inconnu", title: "Je coache un inconnu au terrain", how: "« T'aimerais travailler quoi ? » Quelques questions, puis une mini-pratique sur place. Une version longue, coupée en 3 vidéos.", later: "Les mêmes questions servent à toute l'équipe pour bâtir une pratique en 5 minutes.", step: "essayer", priceCents: null, people: null, hours: null },
  { id: "places-dimanche", title: "Des places à réserver le dimanche", how: "Des plages ouvertes : la personne choisit la sienne, réserve et vient.", later: "Un coach de l'équipe prend les plages quand tu n'es pas là.", step: "essayer", priceCents: null, people: null, hours: null },
  { id: "tunnel-questions", title: "Le tunnel de questions sur ton compte", how: "Qui es-tu, quel âge, fille ou garçon, que veux-tu travailler ? Chaque réponse remplit ta liste et mène au bon programme.", later: "La base existe : « Trouver son groupe ». Il reste à en faire une version pour JP Coach.", step: "essayer", priceCents: null, people: null, hours: null }
];

export function normalizeConcepts(raw: unknown): Concept[] {
  if (!Array.isArray(raw)) return DEFAULT_CONCEPTS;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : null);
  return raw
    .filter((x) => x && typeof x === "object")
    .slice(0, 40)
    .map((x: Record<string, unknown>, i) => ({
      id: text(x.id, 40) || `c${i}`,
      title: text(x.title, 160),
      how: text(x.how, 600),
      later: text(x.later, 600),
      step: CONCEPT_STEPS.some((s) => s.key === x.step) ? (x.step as ConceptStep) : "essayer",
      priceCents: num(x.priceCents, 10_000_000),
      people: num(x.people, 10_000),
      hours: num(x.hours, 1_000)
    }));
}

/** Ce que ça rapporterait, et par heure de JP ; null = il manque un chiffre. */
export function conceptMoney(c: Pick<Concept, "priceCents" | "people" | "hours">): { cents: number; hours: number; perHourCents: number | null } | null {
  if (c.priceCents === null || c.people === null || c.hours === null) return null;
  const cents = Math.round(c.priceCents * c.people);
  const hours = c.hours * c.people;
  return { cents, hours, perHourCents: hours ? Math.round(cents / hours) : null };
}

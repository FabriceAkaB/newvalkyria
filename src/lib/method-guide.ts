import { irritantsOf, solutionsOf, type IrritantState, type When } from "@/lib/parent-irritants";

/** Le guide « Notre façon de faire » (JP, 26 déc. 2026 : « tout ce qu'on continue à faire et tout ce qu'on doit commencer,
 *  dans un document très clair dans le lancement, et aussi dans la méthode pour ouvrir de nouveaux endroits »).
 *  Rien n'est recopié : il se refait à chaque lecture d'après les décisions de « Problèmes des parents ». Pur, testé. */

export type GuideTheme = "pratique" | "coachs" | "equipe" | "groupes" | "familles" | "lieux" | "matchs" | "sante";

/** Ce qui se fait déjà, avant les décisions de décembre 2026. À corriger ici quand une habitude change. */
export const GUIDE_THEMES: { key: GuideTheme; label: string; base: string[] }[] = [
  { key: "pratique", label: "La pratique", base: ["Le ball mastery au début de la pratique.", "Le même thème pour la semaine, avec un plan prêt d'avance que chaque coach lit avant la pratique.", "Le sondage de 5 questions des filles sur la borne, à la fin."] },
  { key: "coachs", label: "Les coachs", base: ["Le rapport de la pratique : présences, évaluation de chaque fille, 2 bons coups et 2 points à améliorer."] },
  { key: "equipe", label: "L'esprit d'équipe", base: ["Une capitaine à tour de rôle, avec une tâche selon le thème.", "Les équipes proposées par le site, pour que les filles ne soient pas toujours ensemble."] },
  { key: "groupes", label: "Les groupes et les programmes", base: ["Un essai gratuit avant l'inscription."] },
  { key: "familles", label: "Les familles", base: ["Le bulletin deux fois par saison, avec le portrait de départ de la fille.", "Les vidéos de progression et les vidéos des matchs dans l'espace famille."] },
  { key: "lieux", label: "Les lieux et les horaires", base: ["Aucun lieu n'ouvre sans assez de réservations."] },
  { key: "matchs", label: "Les matchs, les tournois et les voyages", base: ["Les minutes jouées et les postes notés pendant le match, sur la borne."] },
  { key: "sante", label: "La santé et la sécurité", base: ["Un choc à la tête arrête la fille pour la journée ; elle revient seulement avec l'avis d'un professionnel de la santé.", "Aucune photo ni vidéo d'une fille publiée sans l'accord écrit de ses parents."] }
];

const THEME_OF: Record<string, GuideTheme> = {
  individuel: "pratique", gestes: "pratique", jeux: "pratique", defi: "pratique", serieux: "pratique", mental: "pratique", physique: "pratique", postes: "pratique",
  coachs: "coachs", ton: "coachs",
  fierte: "equipe", constance: "equipe",
  groupes: "groupes", formule: "groupes", gardiennes: "groupes",
  horaire: "familles", communication: "familles", prix: "familles", notes: "familles", annulations: "familles", transparence: "familles", maison: "familles",
  tard: "lieux", espace: "lieux", distance: "lieux", club: "lieux", duree: "lieux",
  matchs: "matchs", tournois: "matchs", voyages: "matchs", conges: "matchs",
  blessures: "sante"
};

export type GuideMoment = "maintenant" | "ete-2027" | "hiver-2027-2028";
export const GUIDE_MOMENTS: { key: GuideMoment; label: string }[] = [
  { key: "maintenant", label: "Dès janvier" },
  { key: "ete-2027", label: "Été 2027" },
  { key: "hiver-2027-2028", label: "Hiver 2027-2028" }
];
const momentOf = (w: When | undefined): GuideMoment => (w === "ete-2027" || w === "hiver-2027-2028" ? w : "maintenant");

/** Une réponse qui renvoie à une autre décision n'est pas une façon de faire. */
const POINTER = /^(réglé par|déjà respecté)/i;
const HIDDEN = new Set(["communication-fermer"]);
/** Une formule qu'on garde telle quelle. */
const KEPT = /^(garder |l'hiver 2027-2028, garder)/i;
/** Propre à un lieu, une personne, une date ou au voyage : inutile dans la méthode d'un nouveau lieu. */
const LOCAL = /falaises|maëva|18 janvier|relâche|camp de/i;
const LOCAL_PROBLEMS = new Set(["voyages", "conges"]);

export interface GuideItem {
  /** null = habitude déjà en place, écrite dans le guide. */
  id: string | null;
  text: string;
  moment: GuideMoment | null;
}
export interface GuideSection {
  key: GuideTheme;
  label: string;
  keep: GuideItem[];
  start: GuideItem[];
}
export interface MethodGuide {
  sections: GuideSection[];
  /** Possible plus tard, rien de décidé. */
  later: GuideItem[];
  /** Décidé : on ne le fait pas. */
  never: GuideItem[];
  counts: { keep: number; start: number; byMoment: Record<GuideMoment, number> };
}

export function buildGuide(state: IrritantState, opts: { venue?: boolean } = {}): MethodGuide {
  const sections: GuideSection[] = GUIDE_THEMES.map((t) => ({ key: t.key, label: t.label, keep: t.base.map((text) => ({ id: null, text, moment: null })), start: [] }));
  const later: GuideItem[] = [];
  const never: GuideItem[] = [];
  const byMoment: Record<GuideMoment, number> = { maintenant: 0, "ete-2027": 0, "hiver-2027-2028": 0 };
  for (const irritant of irritantsOf(state)) {
    if (opts.venue && LOCAL_PROBLEMS.has(irritant.id)) continue;
    // Un problème ajouté par JP n'a pas de thème connu : il va avec les familles, jamais perdu.
    const section = sections.find((s) => s.key === (THEME_OF[irritant.id] ?? "familles"))!;
    for (const s of solutionsOf(irritant, state)) {
      const p = state.picks[s.id];
      if (!p || HIDDEN.has(s.id) || POINTER.test(s.text) || (opts.venue && LOCAL.test(s.text))) continue;
      const item: GuideItem = { id: s.id, text: s.text, moment: null };
      if (p.choice === "deja" || (p.choice === "oui" && KEPT.test(s.text))) section.keep.push(item);
      else if (p.choice === "oui") {
        const moment = momentOf(p.when);
        section.start.push({ ...item, moment });
        byMoment[moment] += 1;
      } else (p.choice === "non" ? never : later).push(item);
    }
  }
  const order = GUIDE_MOMENTS.map((m) => m.key);
  for (const s of sections) s.start.sort((a, b) => order.indexOf(a.moment!) - order.indexOf(b.moment!));
  return { sections, later, never, counts: { keep: sections.reduce((n, s) => n + s.keep.length, 0), start: sections.reduce((n, s) => n + s.start.length, 0), byMoment } };
}

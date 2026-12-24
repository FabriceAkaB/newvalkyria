/** L'expérience client d'une saison (JP, 23 déc. 2026 : « vraiment importante ») : ce qu'on a promis d'améliorer pour chaque
 *  public, tiré d'Expériences client. Règles pures, testées. */

import type { ExperienceNode } from "@/lib/customer-journey-repo";
import { AUDIENCES, type Audience } from "@/lib/experience-seeds";

export interface ExperienceItem {
  node: ExperienceNode;
  /** L'étape du parcours où elle se place. */
  step: string;
  /** Promise pour la saison en cours : à finir avant ce lancement. */
  before: boolean;
}
export interface AudienceExperience {
  id: Audience;
  label: string;
  goal: string;
  /** Points déjà vécus par ce public. */
  inPlace: number;
  /** Promis pour cette saison (ou avant) et pas encore en place. */
  todo: ExperienceItem[];
  /** Promis pour cette saison et déjà fait. */
  done: number;
}

export function seasonExperience(nodes: ExperienceNode[], season: string): AudienceExperience[] {
  const title = new Map(nodes.map((n) => [n.id, n.title]));
  return AUDIENCES.map((a) => {
    const mine = nodes.filter((n) => n.audience === a.id && n.parent_id);
    const forNow = mine.filter((n) => n.improve_for === season || n.improve_for === "Cette saison");
    const todo = forNow
      .filter((n) => n.status !== "en-place")
      .map((node) => ({ node, step: title.get(node.parent_id!) ?? "", before: node.improve_for === "Cette saison" }))
      .sort((x, y) => Number(y.before) - Number(x.before) || x.step.localeCompare(y.step, "fr", { numeric: true }));
    return { id: a.id, label: a.label, goal: a.goal, inPlace: mine.filter((n) => n.status === "en-place").length, todo, done: forNow.length - todo.length };
  }).filter((a) => a.inPlace || a.todo.length);
}
export const experienceTotals = (list: AudienceExperience[]) => ({ todo: list.reduce((s, a) => s + a.todo.length, 0), inPlace: list.reduce((s, a) => s + a.inPlace, 0) });

/* ── Deux saisons par année ─────────────────────────────── */

/** « Été 2027 » va avec « Hiver 2027-2028 » : l'année de l'académie se gère à deux saisons. */
export function pairOf(season: string): string | null {
  const y = Number(season.match(/20\d\d/)?.[0]);
  if (!y) return null;
  return /été|ete/i.test(season) ? `Hiver ${y}-${y + 1}` : /hiver/i.test(season) ? `Été ${y}` : null;
}
/** L'été d'abord, l'hiver ensuite. */
export const inOrder = <A extends { season: string }, B extends { season: string }>(a: A, b: B): (A | B)[] => (/été|ete/i.test(a.season) ? [a, b] : [b, a]);

import { plain } from "@/lib/season-launch";

/** Crédibilité d'un projet (JP, 26 déc. 2026 : « les projets les plus crédibles en premier ; les projets à risque, jamais essayés ou
 *  avec beaucoup de peut-être, en bas »). Deux preuves : on l'a déjà fait, et assez de filles le veulent. Un « peut-être » compte
 *  pour la moitié d'une fille sûre. Un programme de base, dit par JP, est solide (même jour). Pur, testé. */

export const PROVEN_KEY = "deja-fait";
/** Programme de base : il ouvre, c'est le mot de JP. Les autres attendent d'être prêts. */
export const BASE_KEY = "base";
export type Level = "solide" | "confirmer" | "pari";
export const LEVELS: Record<Level, { label: string; tone: "good" | "warn" | "bad"; text: string }> = {
  solide: { label: "Solide", tone: "good", text: "Un programme de base, ou déjà fait chez nous avec assez de filles." },
  confirmer: { label: "À confirmer", tone: "warn", text: "Une seule des deux preuves : déjà fait, ou assez de filles." },
  pari: { label: "Pari", tone: "bad", text: "Jamais fait chez nous, et trop peu de filles. Il ouvre seulement quand c'est prêt." }
};
export const ORDER: Level[] = ["solide", "confirmer", "pari"];
/** « Assez » = le quart des places, un « peut-être » comptant pour la moitié, des mois avant l'ouverture. */
export const ENOUGH = 0.25;

const CITIES: [string, string][] = [["rosemere", "Rosemère"], ["saint jerome", "Saint-Jérôme"], ["st jerome", "Saint-Jérôme"], ["prevost", "Prévost"], ["terrebonne", "Terrebonne"], ["blainville", "Blainville"], ["sainte therese", "Sainte-Thérèse"], ["boisbriand", "Boisbriand"], ["mirabel", "Mirabel"], ["montreal", "Montréal"], ["lac saint louis", "Lac-Saint-Louis"], ["laval", "Laval"]];
/** La ville nommée dans un texte ; la dernière nommée gagne (« École Rosemère, Terrebonne » = l'adresse finit par la ville). */
export function cityIn(text: string): string | null {
  const t = ` ${plain(text)} `;
  let best: { at: number; name: string } | null = null;
  for (const [k, name] of CITIES) {
    const at = t.lastIndexOf(` ${k} `);
    if (at >= 0 && (!best || at > best.at)) best = { at, name };
  }
  return best?.name ?? null;
}

/** Deviné tant que JP ne l'a pas dit : nos programmes de saison et l'Académie existent déjà ; une pré-académie compte comme déjà faite
 *  seulement dans une ville où on a déjà loué ; un camp, une clinique ou une nouvelle ville, jamais. */
export function provenOf(p: { name: string; location: string; format: string; checks?: Record<string, boolean> }, pastCities: string[]): boolean {
  const said = p.checks?.[PROVEN_KEY];
  if (typeof said === "boolean") return said;
  if (p.format === "camp") return false;
  const name = plain(p.name);
  if (/^(team valkyria|solo valkyria|new valkyria|privilege valkyria|academie)\b/.test(name)) return true;
  const city = cityIn(`${p.name} ${p.location}`);
  return /^pre academie\b/.test(name) && city !== null && pastCities.includes(city);
}

export interface Credible {
  proven?: boolean;
  base?: boolean;
  capacity: number;
  sure: number;
  probable: number;
}
const share = (n: number, capacity: number) => (capacity ? Math.min(1, n / capacity) : 0);
export function levelOf(p: Credible): Level {
  if (p.base) return "solide";
  const enough = share(p.sure + p.probable / 2, p.capacity) >= ENOUGH;
  return p.proven && enough ? "solide" : p.proven || enough ? "confirmer" : "pari";
}
export function whyOf(p: Credible): string {
  const girls = p.sure ? `${p.sure} fille${p.sure > 1 ? "s" : ""} sûre${p.sure > 1 ? "s" : ""} pour ${p.capacity} places` : p.probable ? `aucune fille sûre, seulement ${p.probable} peut-être` : "aucune réponse de parents";
  if (p.base) return `Programme de base, ${girls}`;
  return `${p.proven ? "Déjà fait chez nous" : "Jamais fait chez nous"}, ${girls}`;
}
/** Du plus crédible au moins crédible : le niveau, puis la part de places déjà sûres, puis les « peut-être ». Un projet écarté finit en bas. */
export function byCredibility<T extends Credible & { name: string; live?: boolean }>(list: T[]): T[] {
  return [...list].sort((a, b) => Number(b.live !== false) - Number(a.live !== false) || ORDER.indexOf(levelOf(a)) - ORDER.indexOf(levelOf(b)) || share(b.sure, b.capacity) - share(a.sure, a.capacity) || share(b.probable, b.capacity) - share(a.probable, a.capacity) || a.name.localeCompare(b.name, "fr"));
}

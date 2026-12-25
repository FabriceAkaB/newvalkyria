import type { DemandBucket, ProjectDemand } from "@/lib/return-intents";
import { girlKey } from "@/lib/return-intents";
import { plain } from "@/lib/season-launch";

/** Qui veut chaque programme du lancement (JP, 24 déc. 2026 : « Académie, ce sont les filles des groupes avancés ; ajoute
 *  leurs oui, peut-être, non, et divise ; les votes des parents pour Rosemère et la clinique des Roses aussi »). Pur, lu
 *  par le serveur (aperçu) et par le simulateur. Un lien = « projet du sondage », « projet|plage », « projet|@ville » ou
 *  ADVANCED (réinscription des filles des groupes avancés). Prénom et initiale seulement. */

export const ADVANCED = "groupes-avances";
const SUMMER = "valkyria-ete-2027";
const RETURN = "saison-2027-2028";
const ROSES = "roses";

export interface SeatGirl {
  key: string;
  label: string;
  bucket: DemandBucket;
  slots: string[];
}
export interface SeatSource {
  projects: { key: string; label: string; girls: SeatGirl[] }[];
  /** Filles des groupes avancés (MonClubSportif et programmes avancés), telles qu'écrites dans la demande. */
  advanced: string[];
}
export interface Seats {
  sure: string[];
  probable: string[];
  non: string[];
  silent: string[];
  /** Filles sûres ou peut-être qui ont aussi coché une plage hors de ce programme : une même fille peut remplir l'autre. */
  elsewhere: number;
  /** Filles de l'avancé enlevées d'ici, parce qu'un programme Académie les compte déjà. */
  moved: number;
}
export const NO_SEATS: Seats = { sure: [], probable: [], non: [], silent: [], elsewhere: 0, moved: 0 };

const CITIES: [string, string][] = [["rosemere", "Rosemère"], ["saint jerome", "Saint-Jérôme"], ["prevost", "Prévost"], ["terrebonne", "Terrebonne"], ["blainville", "Blainville"], ["sainte therese", "Sainte-Thérèse"], ["boisbriand", "Boisbriand"], ["mirabel", "Mirabel"]];
const DAY = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** « Lina-Rose Piché Roy » et « Lina-Rose Roy » : même prénom et même dernier nom. */
const loose = (name: string) => {
  const w = name.trim().split(/\s+/);
  return w.length > 1 ? `${girlKey(w[0])}|${girlKey(w[w.length - 1])}` : "";
};

/** Rapproche les noms de MonClubSportif des filles de la saison ; un nom pas retrouvé est ignoré, jamais deviné. */
export function matchAdvanced(names: string[], population: string[]): string[] {
  const exact = new Set(names.map(girlKey));
  const near = new Set(names.map(loose).filter(Boolean));
  return [...new Set(population.filter((n) => exact.has(girlKey(n)) || (loose(n) !== "" && near.has(loose(n)))).map(girlKey))].filter(Boolean);
}

export function seatSource(projects: ProjectDemand[], advanced: string[]): SeatSource {
  return { advanced, projects: projects.map((p) => ({ key: p.key, label: p.label, girls: p.families.flatMap((f) => f.girls.map(({ key, label, bucket, slots }) => ({ key, label, bucket, slots }))) })) };
}

export function demandOptions(src: SeatSource): { value: string; label: string }[] {
  const back = src.projects.some((p) => p.key === RETURN) && src.advanced.length > 0;
  return [
    ...(back ? [{ value: ADVANCED, label: "Filles des groupes avancés : se réinscrivent ?" }] : []),
    ...src.projects.flatMap((p) => {
      const slots = [...new Set(p.girls.flatMap((g) => g.slots))];
      const cities = CITIES.filter(([c]) => slots.filter((s) => plain(s).includes(c)).length > 1);
      return [
        { value: p.key, label: `${p.label} : toutes les réponses` },
        ...cities.map(([c, name]) => ({ value: `${p.key}|@${c}`, label: `${p.label} : ${name}, toutes les plages` })),
        ...slots.map((s) => ({ value: `${p.key}|${s}`, label: `${p.label} : ${s}` }))
      ];
    })
  ];
}

/** Devine les réponses qui vont avec un programme : Académie = groupes avancés, Roses, camp, sinon même ville et si
 *  possible même jour (toutes les plages de la ville quand le jour ne tranche pas). JP peut toujours changer. */
export function guessDemand(project: { name: string; location: string; days: number[]; format: string }, options: { value: string; label: string }[]): string | null {
  const has = (v: string) => (options.some((o) => o.value === v) ? v : null);
  const name = plain(project.name);
  if (/\broses\b/.test(name)) return has(ROSES);
  if (project.format === "camp") return !/camp/.test(name) ? null : options.find((o) => /camp de jour/i.test(o.label) && !o.value.includes("|"))?.value ?? null;
  if (/^academie\b/.test(name)) return has(ADVANCED);
  const text = plain(`${project.name} ${project.location}`);
  const city = CITIES.find(([c]) => text.includes(c))?.[0];
  if (!city) return null;
  const inCity = options.filter((o) => o.value.includes("|") && !o.value.includes("|@") && plain(o.label).includes(city));
  return (inCity.find((o) => project.days.some((d) => plain(o.label).includes(DAY[d]))) ?? options.find((o) => o.value.endsWith(`|@${city}`)) ?? (inCity.length === 1 ? inCity[0] : null))?.value ?? null;
}

/** Les filles derrière un lien. `split` : un programme Académie existe dans la saison, l'avancé ne compte plus dans l'été. */
function girlsOf(src: SeatSource, link: string, split: boolean): { girls: SeatGirl[]; moved: number; picked: (s: string) => boolean; whole: boolean } {
  const adv = new Set(src.advanced);
  if (link === ADVANCED) return { girls: (src.projects.find((p) => p.key === RETURN)?.girls ?? []).filter((g) => adv.has(g.key)), moved: 0, picked: () => true, whole: true };
  const [key, slot] = link.split("|");
  const picked = !slot ? () => true : slot.startsWith("@") ? (s: string) => plain(s).includes(slot.slice(1)) : (s: string) => s === slot;
  const all = (src.projects.find((p) => p.key === key)?.girls ?? []).filter((g) => !slot || ((g.bucket === "sure" || g.bucket === "probable") && g.slots.some(picked)));
  const girls = split && key === SUMMER ? all.filter((g) => !adv.has(g.key)) : all;
  const live = (l: SeatGirl[]) => l.filter((g) => g.bucket === "sure" || g.bucket === "probable").length;
  return { girls, moved: live(all) - live(girls), picked, whole: !slot };
}

export function seatsFor(src: SeatSource, link: string | null, split: boolean): Seats {
  if (!link) return NO_SEATS;
  const { girls, moved, picked, whole } = girlsOf(src, link, split);
  const of = (b: DemandBucket) => girls.filter((g) => g.bucket === b).map((g) => g.label).sort((a, b2) => a.localeCompare(b2, "fr"));
  return { sure: of("sure"), probable: of("probable"), non: of("non"), silent: of("sans-reponse"), elsewhere: whole ? 0 : girls.filter((g) => g.slots.some((s) => !picked(s))).length, moved };
}

/** Sur qui compter pour la saison : chaque projet du sondage relié compte une fois, au complet (une plage pas encore reliée
 *  ne se perd pas), et une fille de l'avancé ne compte jamais dans l'Académie et dans l'été à la fois. */
export function surveyedFor(src: SeatSource, links: (string | null)[]): { sure: number; probable: number } {
  const split = links.includes(ADVANCED);
  const keys = [...new Set(links.filter((l): l is string => Boolean(l)).map((l) => l.split("|")[0]))];
  return keys.reduce((t, k) => {
    const s = seatsFor(src, k, split);
    return { sure: t.sure + s.sure.length, probable: t.probable + s.probable.length };
  }, { sure: 0, probable: 0 });
}

/** Du plus sûr au moins sûr (JP, 25 déc. 2026) : la part des places déjà sûres, puis celle des « peut-être » ; ce qui ne
 *  compte pas encore dans la saison vient après. */
export function bySurety<T extends { live: boolean; included: boolean; capacity: number; sure: number; probable: number; name: string }>(list: T[]): T[] {
  const share = (n: number, p: T) => (p.capacity ? Math.min(1, n / p.capacity) : 0);
  return [...list].sort((a, b) => Number(b.included) - Number(a.included) || Number(b.live) - Number(a.live) || share(b.sure, b) - share(a.sure, a) || share(b.probable, b) - share(a.probable, a) || a.name.localeCompare(b.name, "fr"));
}

/** Filles sûres et « peut-être » de chaque programme : lien choisi par JP, sinon deviné par le nom. */
export function backedBySurveys(list: { id: string; name: string; location: string; days: number[]; format: string }[], src: SeatSource, choices: Record<string, string>): Record<string, { sure: number; probable: number }> {
  const options = demandOptions(src);
  const links = list.map((p) => (choices[p.id] === undefined ? guessDemand(p, options) : choices[p.id] || null));
  const split = links.includes(ADVANCED);
  return Object.fromEntries(list.map((p, i) => {
    const s = seatsFor(src, links[i], split);
    return [p.id, { sure: s.sure.length, probable: s.probable.length }];
  }));
}

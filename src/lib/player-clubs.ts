/** D'où viennent nos filles (JP, 26 déc. 2026) : le club de chaque inscrite, un seul nom par club, et les soirs pris par
 *  chaque équipe de club, pour bâtir notre horaire sans conflit. Règles pures, testées. */

export const NO_CLUB = "Aucun";
export const CLUBS = ["FC Boréal", "FC Révolution", "FC Laval", "Satellites de Sainte-Anne-des-Plaines", "FC LORO", "Saint-Jérôme", "AS Blainville", "Mirabel", "CS Titans", "CS Sainte-Thérèse", "CS Sainte-Sophie", "CS Lachute", "FC Morin-Heights", "CF Mont-Tremblant", "CS Mont-Laurier", "CSRDP", "ULS"];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ALIASES: [RegExp, string][] = [
  [/boreal/, "FC Boréal"],
  [/\br?evolution\b|\brevo\b/, "FC Révolution"],
  [/satell?ites?|sate?ll?ites?|\bs ?a ?d ?p\b|s(ain)?te? anne( des plaines?)?/, "Satellites de Sainte-Anne-des-Plaines"],
  [/\bloro\b/, "FC LORO"],
  [/titans?\b/, "CS Titans"],
  [/\bcsrdp\b|riviere des prairies/, "CSRDP"],
  [/\buls\b|lanaudiere sud/, "ULS"],
  [/^(cs )?(sainte?|ste) therese$/, "CS Sainte-Thérèse"],
  [/^(cs |cavaliers de )?(sainte?|ste) sophie$/, "CS Sainte-Sophie"],
  [/lachute/, "CS Lachute"],
  [/morin heights?/, "FC Morin-Heights"],
  [/tremblant/, "CF Mont-Tremblant"],
  [/mont laurier/, "CS Mont-Laurier"],
  [/ambassadeurs/, "Saint-Jérôme"],
  [/blainville|\basb\b/, "AS Blainville"],
  [/mirabel|fc challenger/, "Mirabel"],
  [/\blaval\b/, "FC Laval"],
  [/^(fc |as |cs )?(saint|st) jerome$/, "Saint-Jérôme"],
  [/^(aucun|aucune|pas de club|non|0)\b/, NO_CLUB]
];

/** « Boréal FC », « FcBoreal », « fc boréal U10 » → « FC Boréal ». Un club inconnu garde le nom écrit ; vide = null. */
export function clubName(raw: unknown): string | null {
  const text = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  if (!text) return null;
  const p = plain(text);
  return ALIASES.find(([re]) => re.test(p))?.[1] ?? text;
}

/** « partie » = seulement une partie de l'équipe (2e ou 3e pratique selon le niveau). Comptée comme obligatoire : la plupart de nos filles jouent élite. */
export type DayUse = "pratique" | "partie" | "match";
const USES: DayUse[] = ["pratique", "partie", "match"];
export const USE_LABEL: Record<DayUse, string> = { pratique: "Pratique", partie: "Selon le niveau", match: "Match" };

/** Une saison vue par les clubs : l'été ou l'hiver, et l'année qui donne la catégorie (U11 = 11 ans dans cette année-là). */
export interface SeasonRef {
  kind: "ete" | "hiver";
  year: number;
}
/** « Été 2027 » → été 2027 ; « Hiver 2027-2028 », « Automne 2027 » et « automne-hiver-2026 » → l'hiver, année où il finit. */
export function seasonRef(label: string): SeasonRef {
  const p = plain(label);
  const years = (p.match(/20\d{2}/g) ?? []).map(Number);
  const last = years.at(-1) ?? new Date().getFullYear();
  if (/\bete\b/.test(p)) return { kind: "ete", year: last };
  return { kind: "hiver", year: /automne/.test(p) && years.length < 2 ? last + 1 : last };
}
/** Les deux saisons qu'on prépare ensemble, un an d'avance (JP, 26 déc. 2026) : l'été, puis l'hiver qui le suit. */
export function yearSeasons(ref: SeasonRef): [string, string] {
  const summer = ref.kind === "ete" ? ref.year : ref.year - 1;
  return [`Été ${summer}`, `Hiver ${summer}-${summer + 1}`];
}
export const categoryOf = (year: number | null, ref: SeasonRef): string => (year === null ? "?" : `U${ref.year - year}`);
export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;
export interface TeamWeek {
  /** Une case par jour, du lundi au dimanche ; null = libre. */
  days: (DayUse | null)[];
  /** Les heures du même jour, quand on les connaît. */
  hours: ({ start: string; end: string } | null)[];
  note: string;
  /** Pas confirmé par le club : un conflit devient « possible ». */
  guess?: boolean;
  /** Le club n'a pas de programme pour ces filles cette saison : elles sont libres. */
  off?: boolean;
}
/** Ses soirs sont connus, ou il n'en a pas. */
export const isKnown = (w: TeamWeek | undefined): w is TeamWeek => !!w && (w.off === true || w.days.some(Boolean));
export const EMPTY_WEEK: TeamWeek = { days: DAYS.map(() => null), hours: DAYS.map(() => null), note: "" };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Les soirs vont avec la catégorie, pas avec les filles : l'an prochain, les 2016 auront l'horaire des U11. */
export const teamKey = (club: string, year: number | null, ref: SeasonRef) => `${club}|${categoryOf(year, ref)}|${ref.kind}`;

const TEST = (t: unknown) => typeof t === "string" && TIME.test(t);

export function readWeeks(raw: unknown): Record<string, TeamWeek> {
  let v: unknown = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  const out: Record<string, TeamWeek> = {};
  for (const [k, w] of Object.entries((v && typeof v === "object" ? v : {}) as Record<string, any>)) {
    const days = DAYS.map((_, i) => (USES.includes(w?.days?.[i]) ? (w.days[i] as DayUse) : null));
    const hours = DAYS.map((_, i) => {
      const h = w?.hours?.[i];
      return days[i] && TEST(h?.start) && TEST(h?.end) && h.end > h.start ? { start: String(h.start), end: String(h.end) } : null;
    });
    const note = typeof w?.note === "string" ? w.note.trim().slice(0, 200) : "";
    const off = w?.off === true && !days.some(Boolean);
    if (days.some(Boolean) || note || off) out[k] = { days, hours, note, ...(w?.guess === true ? { guess: true } : {}), ...(off ? { off } : {}) };
  }
  return out;
}

export interface ClubGirl {
  playerId: string;
  name: string;
  year: number | null;
  city: string | null;
  club: string | null;
  /** Ses équipes chez nous, d'après MonClubSportif. */
  groups: string[];
  /** Plages d'été choisies par ses parents dans le sondage ; absent = pas de réponse. */
  votes?: string[];
  /** Son lien avec nous ; absent = inscrite cette saison. */
  link?: "ancienne" | "essai" | "contact";
  /** Sa famille a répondu au sondage, ou JP a noté sa réponse. */
  answered?: boolean;
  /** Joue au plus haut niveau (P1) dans son club : à essayer avec l'élite. */
  p1?: boolean;
  /** Groupe choisi par JP ou Christine : il passe avant le calcul. */
  tier?: Tier;
}
export type Tier = "elite-petites" | "elite-grandes" | "petites" | "grandes";
export const TIER_LABEL: Record<Tier, string> = { "elite-petites": "Élite 2016-2017", "elite-grandes": "Élite 2014-2015", petites: "Groupe 2016 et après", grandes: "Groupe 2015 et avant" };
/** Les clubs de Soccer Laurentides (liste officielle, lue le 26 déc. 2026), notre terrain de jeu : pour le calendrier des clubs seulement. */
export const LAURENTIDES = ["FC Boréal", "FC Révolution", "Saint-Jérôme", "Mirabel", "AS Blainville", "CS Titans", "FC LORO", "Satellites de Sainte-Anne-des-Plaines", "CS Sainte-Thérèse", "CS Sainte-Sophie", "CS Lachute", "FC Morin-Heights", "CF Mont-Tremblant", "CS Mont-Laurier"];
export const LINK_LABEL = { ancienne: "déjà venue", essai: "essai", contact: "formulaire ou contact" } as const;

/** Même fille écrite deux façons (« Clara Untel », « Clara-Rose Untel ») : même prénom (3 lettres et plus) et même nom de famille,
 *  ou même famille et même début de prénom. Deux sœurs ne se confondent jamais. */
export function sameGirl(a: { name: string; email?: string }, b: { name: string; email?: string }): boolean {
  const [x, y] = [plain(a.name).split(" "), plain(b.name).split(" ")];
  if (!x[0] || !y[0]) return false;
  if (x.join("") === y.join("")) return true;
  // Nom écrit à l'envers ou en partie : deux mots communs, dont le prénom de l'une des deux (jamais deux sœurs au même nom).
  const shared = x.filter((w) => w.length > 2 && y.includes(w));
  if (shared.length >= 2 && (shared.includes(x[0]) || shared.includes(y[0]))) return true;
  const n = Math.min(x[0].length, y[0].length, 5);
  if (n < 3 || x[0].slice(0, n) !== y[0].slice(0, n)) return false;
  return Boolean(a.email && a.email === b.email) || x.slice(1).some((w) => w.length > 2 && y.slice(1).includes(w));
}
export interface ClubTeam {
  key: string;
  year: number | null;
  /** « U11 » dans la saison regardée. */
  category: string;
  girls: ClubGirl[];
}
export interface ClubGroup {
  club: string;
  count: number;
  teams: ClubTeam[];
}

/** Clubs du plus grand au plus petit (« Aucun » à la fin), puis une équipe par année de naissance. */
export function groupByClub(girls: ClubGirl[], ref: SeasonRef): { clubs: ClubGroup[]; missing: ClubGirl[] } {
  const by = new Map<string, ClubGirl[]>();
  for (const g of girls) if (g.club) by.set(g.club, [...(by.get(g.club) ?? []), g]);
  const clubs = [...by].map(([club, list]) => {
    const years = [...new Set(list.map((g) => g.year))].sort((a, b) => (a ?? 9999) - (b ?? 9999));
    return { club, count: list.length, teams: years.map((year) => ({ key: teamKey(club, year, ref), year, category: categoryOf(year, ref), girls: list.filter((g) => g.year === year).sort((a, b) => a.name.localeCompare(b.name, "fr")) })) };
  });
  clubs.sort((a, b) => Number(a.club === NO_CLUB) - Number(b.club === NO_CLUB) || b.count - a.count || a.club.localeCompare(b.club, "fr"));
  return { clubs, missing: girls.filter((g) => !g.club).sort((a, b) => a.name.localeCompare(b.name, "fr")) };
}

/** Pour chaque jour : combien de filles sont libres, prises par leur club, ou inconnues (soirs du club pas notés). */
export function freeByDay(girls: ClubGirl[], weeks: Record<string, TeamWeek>, ref: SeasonRef): { day: string; free: number; busy: number; unknown: number }[] {
  return DAYS.map((day, i) => {
    const n = { free: 0, busy: 0, unknown: 0 };
    for (const g of girls) {
      const w = g.club ? weeks[teamKey(g.club, g.year, ref)] : undefined;
      if (g.club === NO_CLUB) n.free += 1;
      else if (!isKnown(w)) n.unknown += 1;
      else n[w.days[i] ? "busy" : "free"] += 1;
    }
    return { day, ...n };
  });
}

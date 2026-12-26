/** D'où viennent nos filles (JP, 26 déc. 2026) : le club de chaque inscrite, un seul nom par club, et les soirs pris par
 *  chaque équipe de club, pour bâtir notre horaire sans conflit. Règles pures, testées. */

export const NO_CLUB = "Aucun";
export const CLUBS = ["FC Boréal", "FC Révolution", "FC Laval", "Satellites de Sainte-Anne-des-Plaines", "FC LORO", "Saint-Jérôme", "AS Blainville", "Mirabel", "CS Titans", "CSRDP", "ULS"];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ALIASES: [RegExp, string][] = [
  [/boreal/, "FC Boréal"],
  [/\br?evolution\b|\brevo\b/, "FC Révolution"],
  [/satell?ites?|sate?ll?ites?|\bs ?a ?d ?p\b|s(ain)?te? anne( des plaines?)?/, "Satellites de Sainte-Anne-des-Plaines"],
  [/\bloro\b/, "FC LORO"],
  [/titans?\b/, "CS Titans"],
  [/\bcsrdp\b|riviere des prairies/, "CSRDP"],
  [/\buls\b/, "ULS"],
  [/blainville|\basb\b/, "AS Blainville"],
  [/mirabel/, "Mirabel"],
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

export type DayUse = "pratique" | "match";
export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;
export interface TeamWeek {
  /** Une case par jour, du lundi au dimanche ; null = libre. */
  days: (DayUse | null)[];
  /** Les heures du même jour, quand on les connaît. */
  hours: ({ start: string; end: string } | null)[];
  note: string;
}
export const EMPTY_WEEK: TeamWeek = { days: DAYS.map(() => null), hours: DAYS.map(() => null), note: "" };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const teamKey = (club: string, year: number | null) => `${club}|${year ?? "?"}`;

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
    const days = DAYS.map((_, i) => (w?.days?.[i] === "pratique" || w?.days?.[i] === "match" ? (w.days[i] as DayUse) : null));
    const hours = DAYS.map((_, i) => {
      const h = w?.hours?.[i];
      return days[i] && TEST(h?.start) && TEST(h?.end) && h.end > h.start ? { start: String(h.start), end: String(h.end) } : null;
    });
    const note = typeof w?.note === "string" ? w.note.trim().slice(0, 200) : "";
    if (days.some(Boolean) || note) out[k] = { days, hours, note };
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
}
export interface ClubTeam {
  key: string;
  year: number | null;
  girls: ClubGirl[];
}
export interface ClubGroup {
  club: string;
  count: number;
  teams: ClubTeam[];
}

/** Clubs du plus grand au plus petit (« Aucun » à la fin), puis une équipe par année de naissance. */
export function groupByClub(girls: ClubGirl[]): { clubs: ClubGroup[]; missing: ClubGirl[] } {
  const by = new Map<string, ClubGirl[]>();
  for (const g of girls) if (g.club) by.set(g.club, [...(by.get(g.club) ?? []), g]);
  const clubs = [...by].map(([club, list]) => {
    const years = [...new Set(list.map((g) => g.year))].sort((a, b) => (a ?? 9999) - (b ?? 9999));
    return { club, count: list.length, teams: years.map((year) => ({ key: teamKey(club, year), year, girls: list.filter((g) => g.year === year).sort((a, b) => a.name.localeCompare(b.name, "fr")) })) };
  });
  clubs.sort((a, b) => Number(a.club === NO_CLUB) - Number(b.club === NO_CLUB) || b.count - a.count || a.club.localeCompare(b.club, "fr"));
  return { clubs, missing: girls.filter((g) => !g.club).sort((a, b) => a.name.localeCompare(b.name, "fr")) };
}

/** Pour chaque jour : combien de filles sont libres, prises par leur club, ou inconnues (soirs du club pas notés). */
export function freeByDay(girls: ClubGirl[], weeks: Record<string, TeamWeek>): { day: string; free: number; busy: number; unknown: number }[] {
  return DAYS.map((day, i) => {
    const n = { free: 0, busy: 0, unknown: 0 };
    for (const g of girls) {
      const w = g.club ? weeks[teamKey(g.club, g.year)] : undefined;
      if (g.club === NO_CLUB) n.free += 1;
      else if (!w || !w.days.some(Boolean)) n.unknown += 1;
      else n[w.days[i] ? "busy" : "free"] += 1;
    }
    return { day, ...n };
  });
}

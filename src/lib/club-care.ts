import { NOTE_MAX_CITIES, type CityMarket } from "@/lib/market-map";

/** Encadrement des filles, club par club (JP, 26 déc. 2026) : sa note sur 10 et qui entraîne. C'est son avis, pour savoir où il y a de la
 *  place : interne seulement, jamais montré à un club ni à une famille. Les notes vivent en base, jamais dans le code. Pur, testé. */

export type Staff = "benevoles" | "coachs" | null;
export interface ClubCare {
  club: string;
  /** 0 = les filles sont très mal servies, 10 = très bien servies ; null = pas encore notée. */
  note: number | null;
  staff: Staff;
  words: string;
  cities: string[];
}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
export function cleanCare(raw: any): ClubCare | null {
  const club = text(raw?.club, 80);
  if (!club) return null;
  const cities = [...new Set((Array.isArray(raw.cities) ? raw.cities : []).map((c: unknown) => text(c, 80)).filter(Boolean) as string[])].slice(0, NOTE_MAX_CITIES);
  return { club, note: Number.isInteger(raw.note) && raw.note >= 0 && raw.note <= 10 ? raw.note : null, staff: raw.staff === "benevoles" || raw.staff === "coachs" ? raw.staff : null, words: text(raw.words, 200), cities };
}
export function readCare(raw: unknown): ClubCare[] {
  let v: any = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  const by = new Map<string, ClubCare>();
  for (const c of (Array.isArray(v) ? v : []).flatMap((x: unknown) => cleanCare(x) ?? [])) by.set(c.club, c);
  return [...by.values()].sort((a, b) => (a.note ?? 99) - (b.note ?? 99) || a.club.localeCompare(b.club, "fr"));
}
export type Level = "faible" | "moyen" | "bon" | "inconnu";
export const levelOf = (note: number | null): Level => (note === null ? "inconnu" : note <= 4 ? "faible" : note <= 6 ? "moyen" : "bon");
export const LEVELS: Record<Level, { label: string; color: string }> = {
  faible: { label: "Mal servies, 0 à 4", color: "#c2410c" },
  moyen: { label: "Moyen, 5 ou 6", color: "#a16207" },
  bon: { label: "Bien servies, 7 à 10", color: "#15803d" },
  inconnu: { label: "Pas encore noté", color: "#64748b" }
};

const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bst(e?)\b/g, "saint$1").replace(/[^a-z0-9]/g, "");
export interface CityCare {
  clubs: ClubCare[];
  /** Celle du meilleur club de la ville : une famille peut y aller. */
  note: number | null;
}
export function careByCity(cities: CityMarket[], care: ClubCare[]): Map<string, CityCare> {
  const out = new Map<string, CityCare>();
  const by = new Map<string, ClubCare[]>();
  for (const c of care) for (const n of c.cities) by.set(key(n), [...(by.get(key(n)) ?? []), c]);
  for (const c of cities) {
    const clubs = by.get(key(c.name)) ?? [];
    const notes = clubs.flatMap((x) => (x.note === null ? [] : [x.note]));
    out.set(c.name, { clubs, note: notes.length ? Math.max(...notes) : null });
  }
  return out;
}
/** Les villes notées 6 ou moins, de la plus intéressante à la moins : beaucoup de filles et un encadrement faible. Le classement seulement, jamais un nombre de familles promis. */
export const toDevelop = (list: CityMarket[], care: Map<string, CityCare>) =>
  list.flatMap((c) => {
    const x = care.get(c.name);
    return x && x.note !== null && levelOf(x.note) !== "bon" ? [{ city: c, clubs: x.clubs, note: x.note, weight: (c.girls * (10 - x.note)) / 10 }] : [];
  }).sort((a, b) => b.weight - a.weight || a.city.km - b.city.km);
export const unknownCities = (names: string[], cities: CityMarket[]) => {
  const all = new Set(cities.map((c) => key(c.name)));
  return names.filter((n) => !all.has(key(n)));
};

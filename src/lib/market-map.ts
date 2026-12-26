import { HOME_PLACES, kmBetween } from "@/lib/club-map-core";
import { CENSUS_2021, type RegionId } from "@/lib/market-cities";

/** Carte du marché potentiel (JP, 26 déc. 2026) : combien de filles vivent dans chaque ville, et combien sont déjà chez nous.
 *  Source ouverte : recensement de 2021. Seulement des nombres. Pur, testé. */

export const TARGET_YEAR = 2027;
/** Nées de 2013 à 2019 = 8 à 14 ans en 2027. Les 0 à 4 ans du recensement (11 mai 2021) sont nées de mai 2016 à mai 2021, les 5 à 9 ans
 *  de mai 2011 à mai 2016 : on prend la part de chaque tranche. Les déménagements depuis 2021 ne sont pas comptés : c'est une estimation. */
export const estimate = (a04: number, a59: number) => Math.round((a04 * 0.73 + a59 * 0.67) / 10) * 10;

export interface CityMarket {
  name: string;
  lat: number;
  lng: number;
  girls: number;
  region: RegionId;
  km: number;
  near: string;
  /** Inscrites cette saison, et déjà passées chez nous sans être inscrites. */
  enrolled: number;
  known: number;
}
export const NOTE_MAX_CITIES = 40;
export const REGIONS: { id: RegionId; label: string; where: string }[] = [
  { id: "lau", label: "Laurentides", where: "dans les Laurentides" }, { id: "lan", label: "Lanaudière", where: "dans Lanaudière" }, { id: "laval", label: "Laval", where: "à Laval" },
  { id: "mtl", label: "Île de Montréal", where: "sur l'île de Montréal" }, { id: "mtg", label: "Montérégie", where: "en Montérégie" }
];
const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bst(e?)\b/g, "saint$1").replace(/\bmtl\b/g, "montreal").replace(/[^a-z0-9]/g, "");
export const KM_CHOICES = [15, 30, 60, 100] as const;

export function cityMarket(girls: { city: string | null; enrolled: boolean }[]): { cities: CityMarket[]; unplaced: number } {
  const cities = CENSUS_2021.map(([name, lat, lng, a, b, region]) => {
    const home = HOME_PLACES.map((h) => ({ name: h.name, km: kmBetween(h, { lat, lng }) })).sort((x, y) => x.km - y.km)[0];
    return { name, lat, lng, girls: estimate(a, b), region, km: Math.round(home.km), near: home.name, enrolled: 0, known: 0 };
  });
  // Les villes vont de la plus peuplée à la moins peuplée : un nom en double garde la plus grande.
  const by = new Map([...cities].reverse().map((c) => [key(c.name), c]));
  // « Montréal » sans quartier : au centre de l'île, pour compter la fille dans la bonne région.
  const center = by.get("villemarie");
  if (center) by.set("montreal", center);
  let unplaced = 0;
  for (const g of girls) {
    const c = g.city ? by.get(key(g.city)) : undefined;
    if (!c) unplaced += 1;
    else c[g.enrolled ? "enrolled" : "known"] += 1;
  }
  return { cities, unplaced };
}

/** Une région au complet, ou toutes les villes autour de nos terrains ; l'île de Montréal écrase tout, elle se choisit à part. */
export function around(cities: CityMarket[], km: number, region: RegionId | null) {
  const list = cities.filter((c) => (region ? c.region === region : c.km <= km && c.region !== "mtl")).sort((a, b) => b.girls - a.girls || a.name.localeCompare(b.name, "fr"));
  return { list, girls: list.reduce((n, c) => n + c.girls, 0), enrolled: list.reduce((n, c) => n + c.enrolled, 0), empty: list.filter((c) => !c.enrolled) };
}

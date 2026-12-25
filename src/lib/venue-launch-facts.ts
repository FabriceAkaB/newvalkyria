/** Ce que le site sait déjà d'un lieu et de son secteur, pour les livres de lancement. Règles pures, testées. */

import { BOOK_STATUS, type BookFamily, type BookStatus } from "@/lib/client-book";
import { cityByName, kmBetween, QC_CITIES } from "@/lib/club-map-core";
import { samePlace, venueKey } from "@/lib/launch-schedule";

export const VENUE_FILE_GROUPS = ["Entente et contrat", "Rapport", "Devis et factures", "Photos du lieu", "Autre"];
export interface VenueFile {
  id: string;
  name: string;
  group: string;
  addedAt: string;
}

export interface VenueRental {
  id: string;
  venue: string;
  address: string;
  space: string;
  period: string;
  hours: number;
  totalCents: number;
  hourlyCents: number;
  taxIncluded: boolean;
}
export interface OpenVenue {
  name: string;
  city: string;
  address: string;
  firstOn: string | null;
  lastOn: string | null;
  sessions: number;
  rentals: VenueRental[];
}

/** « École Chambéry – 100, rue de Bellevue (Gym) » → « École Chambéry ». */
const shortName = (s: string) => s.split(/[,–—(]| - /)[0].trim().replace(/\s+/g, " ");
/** Première ville de la liste nommée dans l'adresse ; la plus longue d'abord (« Sainte-Thérèse » avant « Thérèse »). */
const CITIES = [...QC_CITIES].sort((a, b) => b.name.length - a.name.length);
const plain = (s: string) => ` ${s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
export const cityIn = (...texts: string[]): string => {
  // La ville est à la fin d'une adresse : « 191, rue Saint-Eustache, Sainte-Thérèse » est à Sainte-Thérèse.
  for (const t of texts) for (const part of t.split(/[,–—()]/).reverse()) {
    if (/\b(rue|boul|boulevard|avenue|av|chemin|montée|montee|rang|route|place)\b/i.test(part)) continue;
    const hit = CITIES.find((c) => plain(part).includes(plain(c.name)));
    if (hit) return hit.name;
  }
  return "";
};

/** Une ligne par lieu : séances déjà données et contrats, reliés par le nom du lieu. */
export function groupVenues(sessions: { date: string; location: string }[], rentals: VenueRental[]): OpenVenue[] {
  const out = new Map<string, OpenVenue>();
  const find = (raw: string) => {
    const key = venueKey(raw);
    if (!key) return null;
    const known = out.get(key) ?? [...out.values()].find((v) => samePlace(v.name, raw));
    if (known) {
      known.city ||= cityIn(raw);
      return known;
    }
    const v: OpenVenue = { name: shortName(raw), city: cityIn(raw), address: "", firstOn: null, lastOn: null, sessions: 0, rentals: [] };
    out.set(key, v);
    return v;
  };
  for (const r of rentals) {
    const v = find(r.venue);
    if (!v) continue;
    v.rentals.push(r);
    v.address ||= r.address;
    v.city ||= cityIn(r.address);
  }
  for (const s of sessions) {
    const v = find(s.location);
    if (!v) continue;
    v.sessions++;
    if (!v.firstOn || s.date < v.firstOn) v.firstOn = s.date;
    if (!v.lastOn || s.date > v.lastOn) v.lastOn = s.date;
  }
  return [...out.values()].sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, "fr"));
}

/** Une famille de notre base près du lieu. Jamais le nom d'un enfant : seulement combien, et leur année de naissance. */
export interface SectorFamily {
  email: string;
  parent: string;
  city: string;
  km: number;
  status: BookStatus;
  statusLabel: string;
  kids: number;
  years: number[];
}
export function familiesAround(book: BookFamily[], city: string, radiusKm: number): SectorFamily[] {
  const here = cityByName(city);
  return book
    .flatMap((f): SectorFamily[] => {
      if (!f.city) return [];
      const at = cityByName(f.city);
      const same = at && here ? at.name === here.name : f.city.toLowerCase() === city.trim().toLowerCase();
      const km = same ? 0 : at && here ? Math.round(kmBetween(here, at)) : null;
      if (km === null || km > radiusKm) return [];
      return [{ email: f.email, parent: f.parent || f.email, city: f.city, km, status: f.status, statusLabel: BOOK_STATUS[f.status], kids: Math.max(1, f.children.length), years: [...new Set(f.children.map((c) => c.year).filter((y) => y !== null))].sort((a, b) => b - a) }];
    })
    .sort((a, b) => a.km - b.km || a.parent.localeCompare(b.parent, "fr"));
}

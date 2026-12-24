/** Carnet des familles (JP, 21 déc. 2026) : toutes les familles depuis le début de l'académie, d'une saison à l'autre,
 *  qui ne se vide jamais. Règles pures : regrouper par courriel de parent, trouver une année de naissance. */

import { normalizeCity } from "@/lib/avatar-core";
import { cityByName } from "@/lib/club-map-core";

export type BookStatus = "inscrite" | "ancienne" | "essai" | "contact";
export const BOOK_STATUS: Record<BookStatus, string> = { inscrite: "Avec nous", ancienne: "Déjà venue", essai: "Essai", contact: "Contact" };
const RANK: BookStatus[] = ["inscrite", "ancienne", "essai", "contact"];

export interface BookEntry {
  email: string | null;
  parent: string | null;
  phone: string | null;
  first: string | null;
  last: string | null;
  /** Date de naissance, ou l'année, ou une catégorie comme « 2016 ». */
  birth: string | null;
  gender: "fille" | "garcon" | null;
  status: BookStatus;
  where: string;
  at: string;
  city?: string | null;
  /** Adresse postale donnée par la famille, jamais devinée. */
  address?: string | null;
}
export interface BookChild {
  key: string;
  name: string;
  year: number | null;
  gender: "fille" | "garcon" | null;
  status: BookStatus;
}
export interface BookFamily {
  email: string;
  parent: string;
  phone: string;
  children: BookChild[];
  status: BookStatus;
  seasons: string[];
  lastAt: string;
  city: string;
  address: string;
}

export function birthYear(v: string | null | undefined): number | null {
  const m = String(v ?? "").match(/\b(20[01]\d|202\d)\b/);
  return m ? Number(m[1]) : null;
}
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const best = (a: BookStatus, b: BookStatus) => (RANK.indexOf(a) <= RANK.indexOf(b) ? a : b);

export function buildBook(entries: BookEntry[]): BookFamily[] {
  const out = new Map<string, BookFamily>();
  for (const e of [...entries].sort((a, b) => b.at.localeCompare(a.at))) {
    const email = String(e.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith(".temp")) continue;
    const f = out.get(email) ?? { email, parent: "", phone: "", children: [], status: e.status, seasons: [], lastAt: e.at, city: "", address: "" };
    // La plus récente d'abord : une vieille fiche ne remplace jamais un renseignement plus frais.
    f.parent ||= String(e.parent ?? "").trim().replace(/\s+/g, " ");
    f.phone ||= String(e.phone ?? "").trim();
    f.city ||= normalizeCity(e.city) ?? "";
    f.address ||= String(e.address ?? "").trim().replace(/\s+/g, " ");
    f.status = best(f.status, e.status);
    if (!f.seasons.includes(e.where)) f.seasons.push(e.where);
    const name = `${String(e.first ?? "").trim()} ${String(e.last ?? "").trim()}`.trim();
    const key = plain(name);
    if (key) {
      const kid = f.children.find((c) => c.key === key);
      if (kid) {
        kid.year ??= birthYear(e.birth);
        kid.gender ??= e.gender;
        kid.status = best(kid.status, e.status);
      } else f.children.push({ key, name, year: birthYear(e.birth), gender: e.gender, status: e.status });
    }
    out.set(email, f);
  }
  return [...out.values()].sort((a, b) => a.parent.localeCompare(b.parent, "fr") || a.email.localeCompare(b.email));
}

export function filterBook(list: BookFamily[], f: { year?: number | null; gender?: string | null; status?: string | null; q?: string }): BookFamily[] {
  const q = plain(f.q ?? "");
  return list.filter(
    (x) =>
      (!f.status || x.status === f.status) &&
      ((!f.year && !f.gender) || x.children.some((c) => (!f.year || c.year === f.year) && (!f.gender || c.gender === f.gender))) &&
      (!q || plain(`${x.parent}${x.email}${x.children.map((c) => c.name).join("")}`).includes(q))
  );
}

/* ── La carte des familles (JP, 23 déc. 2026) : par ville, avec nous et déjà venues. Aucune adresse n'est envoyée à un
   service de cartes : la ville suffit pour voir d'où viennent les familles. ── */

export interface CityGroup {
  city: string;
  at: { lat: number; lng: number } | null;
  families: BookFamily[];
  count: Record<BookStatus, number>;
}

export function familiesByCity(list: BookFamily[]): { cities: CityGroup[]; noCity: BookFamily[]; withAddress: number } {
  const m = new Map<string, CityGroup>();
  const noCity: BookFamily[] = [];
  for (const f of list) {
    if (!f.city) {
      noCity.push(f);
      continue;
    }
    const c = cityByName(f.city);
    const g = m.get(f.city) ?? { city: f.city, at: c ? { lat: c.lat, lng: c.lng } : null, families: [], count: { inscrite: 0, ancienne: 0, essai: 0, contact: 0 } };
    g.families.push(f);
    g.count[f.status]++;
    m.set(f.city, g);
  }
  return { cities: [...m.values()].sort((a, b) => b.count.inscrite - a.count.inscrite || b.families.length - a.families.length || a.city.localeCompare(b.city, "fr")), noCity, withAddress: list.filter((f) => f.address).length };
}

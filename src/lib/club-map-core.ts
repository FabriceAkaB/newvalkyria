/** Carte des clubs (JP, 18 déc. 2026 : « où on se situe, où sont nos adversaires, où sont les clubs qu'on aimerait comme
 *  partenaires, une belle vue d'ensemble »). Fichier PUR (testé) : les villes, nos lieux, les clubs voisins et le
 *  classement de chaque club en une seule couleur. Positions des villes : OpenStreetMap. Aucune adresse de personne. */

import { orgKey } from "@/lib/match-slots-core";

export interface Point {
  lat: number;
  lng: number;
}

export interface City extends Point {
  name: string;
}

export const QC_CITIES: City[] = [
  { name: "Blainville", lat: 45.6793, lng: -73.8762 },
  { name: "Bois-des-Filion", lat: 45.6701, lng: -73.7549 },
  { name: "Boisbriand", lat: 45.613, lng: -73.8386 },
  { name: "Boucherville", lat: 45.605, lng: -73.4526 },
  { name: "Brossard", lat: 45.4555, lng: -73.4679 },
  { name: "Candiac", lat: 45.3868, lng: -73.5164 },
  { name: "Châteauguay", lat: 45.3602, lng: -73.7494 },
  { name: "Deux-Montagnes", lat: 45.5373, lng: -73.9043 },
  { name: "Dollard-des-Ormeaux", lat: 45.4842, lng: -73.8065 },
  { name: "Dorval", lat: 45.4453, lng: -73.7511 },
  { name: "Drummondville", lat: 45.8864, lng: -72.5019 },
  { name: "Gatineau", lat: 45.4278, lng: -75.711 },
  { name: "Granby", lat: 45.399, lng: -72.7218 },
  { name: "Hudson", lat: 45.4645, lng: -74.1508 },
  { name: "Joliette", lat: 46.024, lng: -73.442 },
  { name: "L'Assomption", lat: 45.8307, lng: -73.4222 },
  { name: "Lachute", lat: 45.656, lng: -74.3401 },
  { name: "Laval", lat: 45.5571, lng: -73.7212 },
  { name: "Lévis", lat: 46.8033, lng: -71.1779 },
  { name: "Longueuil", lat: 45.5219, lng: -73.4645 },
  { name: "Lorraine", lat: 45.6705, lng: -73.7888 },
  { name: "Louiseville", lat: 46.2556, lng: -72.9475 },
  { name: "Mascouche", lat: 45.7454, lng: -73.6006 },
  { name: "Mirabel", lat: 45.6323, lng: -73.9838 },
  { name: "Mont-Laurier", lat: 46.5524, lng: -75.4969 },
  { name: "Mont-Tremblant", lat: 46.1159, lng: -74.5891 },
  { name: "Montréal", lat: 45.5032, lng: -73.5698 },
  { name: "Pointe-Claire", lat: 45.4567, lng: -73.8067 },
  { name: "Prévost", lat: 45.8599, lng: -74.07 },
  { name: "Québec", lat: 46.8137, lng: -71.2084 },
  { name: "Rawdon", lat: 46.0454, lng: -73.7108 },
  { name: "Repentigny", lat: 45.7326, lng: -73.4528 },
  { name: "Rosemère", lat: 45.6323, lng: -73.8052 },
  { name: "Saint-Constant", lat: 45.3725, lng: -73.5705 },
  { name: "Saint-Eustache", lat: 45.5646, lng: -73.893 },
  { name: "Saint-Hyacinthe", lat: 45.6275, lng: -72.9406 },
  { name: "Saint-Jean-sur-Richelieu", lat: 45.3057, lng: -73.2533 },
  { name: "Saint-Jérôme", lat: 45.778, lng: -74.0033 },
  { name: "Saint-Lazare", lat: 45.3996, lng: -74.136 },
  { name: "Saint-Lin-Laurentides", lat: 45.8524, lng: -73.7587 },
  { name: "Saint-Sauveur", lat: 45.8943, lng: -74.1581 },
  { name: "Sainte-Adèle", lat: 45.9519, lng: -74.136 },
  { name: "Sainte-Agathe-des-Monts", lat: 46.0461, lng: -74.2799 },
  { name: "Sainte-Anne-des-Plaines", lat: 45.7642, lng: -73.8189 },
  { name: "Sainte-Julie", lat: 45.5931, lng: -73.3396 },
  { name: "Sainte-Marthe-sur-le-Lac", lat: 45.5295, lng: -73.9326 },
  { name: "Sainte-Sophie", lat: 45.8187, lng: -73.8992 },
  { name: "Sainte-Thérèse", lat: 45.6343, lng: -73.8362 },
  { name: "Sherbrooke", lat: 45.4033, lng: -71.889 },
  { name: "Terrebonne", lat: 45.6952, lng: -73.635 },
  { name: "Trois-Rivières", lat: 46.3432, lng: -72.5428 },
  { name: "Varennes", lat: 45.6835, lng: -73.4363 },
  { name: "Vaudreuil-Dorion", lat: 45.3972, lng: -74.0255 },
  { name: "Victoriaville", lat: 46.0555, lng: -71.9599 },
  { name: "Pointe-Calumet", lat: 45.5001, lng: -73.9666 },
  { name: "Saint-Joseph-du-Lac", lat: 45.5334, lng: -74.0001 },
  { name: "Morin-Heights", lat: 45.9002, lng: -74.249 },
  { name: "Saint-Hippolyte", lat: 45.9284, lng: -74.0 },
  { name: "Saint-Colomban", lat: 45.7268, lng: -74.1334 }
];

/** Nos lieux, choisis par JP pour la carte. */
export const HOME_PLACES: (City & { venue: string })[] = [
  { name: "Rosemère", venue: "Centre multisports de Rosemère", lat: 45.6512, lng: -73.7884 },
  { name: "Terrebonne", venue: "Complexe sportif Terrebonne", lat: 45.7185, lng: -73.7101 },
  { name: "Prévost", venue: "École des Falaises", lat: 45.8612, lng: -74.0588 }
];

/** Où sont les clubs déjà au carnet, d'après leur propre site ou leur nom (18 déc. 2026). Une place choisie par JP ou
 *  Christine passe toujours avant. Les clubs sans adresse trouvée restent dans « À placer ». */
export const KNOWN_PLACES: Record<string, City> = {
  esmcanada: { name: "Montréal (Rosemont)", lat: 45.54, lng: -73.5887 },
  studio: { name: "Pierrefonds", lat: 45.4674, lng: -73.8837 },
  atlheticmontreal: { name: "Montréal (Saint-Michel)", lat: 45.5703, lng: -73.6397 },
  footstar: { name: "Laval", lat: 45.5616, lng: -73.7228 },
  laval: { name: "Laval", lat: 45.5571, lng: -73.7212 },
  dollardscf2016: { name: "Dollard-des-Ormeaux", lat: 45.4842, lng: -73.8065 },
  jaguarslouisevilleete: { name: "Louiseville", lat: 46.2556, lng: -72.9475 },
  saintlouisarsenal: { name: "Québec", lat: 46.8137, lng: -71.2084 }
};

/** Clubs de la fédération, à part des académies privées qui sont comme nous (JP, 18 déc. 2026). Les 14 clubs de Soccer
 *  Laurentides (liste officielle de soccerlaurentides.ca, lue le 26 déc. 2026) ont leur groupe, visible sur la carte : « ce sera
 *  surtout là notre terrain de jeu » (JP, 26 déc. 2026). Les autres restent cachés tant qu'on n'ouvre pas leur œil. */
export const FEDERATION_CLUBS: { name: string; city: string; at?: Point; laurentides?: true }[] = [
  { name: "FC Boréal", city: "Prévost", at: { lat: 45.829, lng: -74.0458 }, laurentides: true },
  { name: "Ambassadeurs de Saint-Jérôme", city: "Saint-Jérôme", laurentides: true },
  { name: "FC Challenger", city: "Mirabel", laurentides: true },
  { name: "AS Blainville", city: "Blainville", laurentides: true },
  { name: "CS Titans", city: "Bois-des-Filion", laurentides: true },
  { name: "FC LORO", city: "Lorraine", laurentides: true },
  { name: "CS Sainte-Thérèse", city: "Sainte-Thérèse", laurentides: true },
  { name: "CS Sainte-Anne-des-Plaines", city: "Sainte-Anne-des-Plaines", laurentides: true },
  { name: "Revolution FC", city: "Saint-Eustache", laurentides: true },
  { name: "CS Lachute", city: "Lachute", laurentides: true },
  { name: "CS Sainte-Sophie", city: "Sainte-Sophie", laurentides: true },
  { name: "FC Morin-Heights", city: "Morin-Heights", laurentides: true },
  { name: "CF Mont-Tremblant", city: "Mont-Tremblant", laurentides: true },
  { name: "CS Mont-Laurier", city: "Mont-Laurier", laurentides: true },
  { name: "Union Lanaudière Sud", city: "Repentigny", at: { lat: 45.7567, lng: -73.4525 } },
  { name: "CS Lanaudière-Nord", city: "Joliette" },
  { name: "AS Stars", city: "Rawdon" },
  { name: "École D.H. Soccer Élite", city: "Laval", at: { lat: 45.5616, lng: -73.7228 } },
  { name: "Express de Boucherville", city: "Boucherville" },
  { name: "CS Longueuil", city: "Longueuil" }
];

export type MapGroup = "nous" | "joue" | "discussion" | "partenaire" | "potentiel" | "ferme" | "laurentides" | "federation";
export const MAP_GROUPS: { id: MapGroup; label: string; hint: string; color: string }[] = [
  { id: "nous", label: "Nous", hint: "Nos terrains", color: "#6d28d9" },
  { id: "joue", label: "Ont joué contre nous", hint: "Adversaires", color: "#c2410c" },
  { id: "discussion", label: "Match prévu ou en discussion", hint: "Pas encore joué contre nous", color: "#b7791f" },
  { id: "partenaire", label: "Partenaires", hint: "Ils nous réfèrent leurs filles", color: "#15803d" },
  { id: "potentiel", label: "Partenaires potentiels", hint: "Offre à faire ou envoyée", color: "#1d6fd1" },
  { id: "ferme", label: "Ont refusé", hint: "Ou à ne plus inviter", color: "#475569" },
  { id: "laurentides", label: "Clubs des Laurentides", hint: "Les clubs de Soccer Laurentides", color: "#0e7490" },
  { id: "federation", label: "Autres clubs de la fédération", hint: "Pas des académies privées", color: "#64748b" }
];

export type ClubKind = "academie" | "federation";

/** A-t-il des filles ? (JP, 18 déc. 2026 : « mettre des infos, genre ont quelques filles »). « Quelques filles » = pas
 *  assez pour un groupe : le meilleur candidat au partenariat. */
export type GirlsLevel = "groupe" | "quelques" | "aucune";
export const GIRLS_LEVELS: { id: GirlsLevel; label: string }[] = [
  { id: "quelques", label: "Quelques filles" },
  { id: "groupe", label: "Assez pour un groupe" },
  { id: "aucune", label: "Aucune fille" }
];
export const girlsLabel = (g: GirlsLevel | null | undefined) => GIRLS_LEVELS.find((x) => x.id === g)?.label ?? null;

/** Une équipe du club, ramenée à ce qui se filtre. */
export interface MapTeam {
  gender: "filles" | "garcons" | "mixte" | null;
  from: number | null;
  to: number | null;
  /** AV, INT, REC, ou le calibre tel quel. */
  tier: string | null;
}

/** Ce que la fiche du club dit de lui : la carte et le carnet montrent exactement la même chose. */
export interface MapFacts {
  teams: MapTeam[];
  /** « Filles · 2015 AV », « Garçons · 2015 AV × 2 ». */
  chips: string[];
  girls: GirlsLevel | null;
  info: string | null;
  lastNote: string | null;
}
const NO_FACTS: MapFacts = { teams: [], chips: [], girls: null, info: null, lastNote: null };

export interface MapClub extends MapFacts {
  id: string;
  /** Clé du carnet ; null = nous, ou un club voisin pas encore ajouté. */
  key: string | null;
  name: string;
  group: MapGroup;
  city: string | null;
  at: Point | null;
  logo: string | null;
  /** Une ligne sur ce club. */
  line: string;
  /** Une offre de partenariat existe déjà pour lui. */
  hasPartner: boolean;
  /** Distance à vol d'oiseau jusqu'à notre lieu le plus proche. */
  km: number | null;
  near: string | null;
}

/** Ce qu'il faut savoir d'un club du carnet pour le placer. */
export interface MapClubInput extends MapFacts {
  key: string;
  name: string;
  logo: string | null;
  played: boolean;
  blocked: boolean;
  partnerStatus: string | null;
  partnerOnly: boolean;
  /** Club de la fédération avec qui on n'a encore rien commencé (ni match, ni discussion). */
  federationOnly: boolean;
  lastMatch: string | null;
  nextMatch: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bst(e?)\b/g, "saint$1")
    .replace(/[^a-z0-9]/g, "");

export function cityByName(name: string): City | null {
  const p = plain(name);
  return p ? QC_CITIES.find((c) => plain(c.name) === p) ?? null : null;
}

export function kmBetween(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const closest = <T extends Point>(list: T[], at: Point): T => list.reduce((best, c) => (kmBetween(c, at) < kmBetween(best, at) ? c : best));
/** La ville la plus proche, à 15 km au plus : sinon son nom tromperait. */
export const nearestCity = (at: Point): City | null => {
  const c = closest(QC_CITIES, at);
  return kmBetween(c, at) <= 15 ? c : null;
};

/** Un club de fédération, d'ici ou d'ailleurs. */
export const isFederation = (g: MapGroup) => g === "laurentides" || g === "federation";
const fedGroup = (name: string): MapGroup => (FEDERATION_CLUBS.some((f) => f.laurentides && (orgKey(f.name) === orgKey(name) || plain(f.name) === plain(name))) ? "laurentides" : "federation");

/** Une seule couleur par club. Le partenariat passe avant : c'est ce que JP cherche sur la carte. */
export function groupOf(c: Pick<MapClubInput, "played" | "blocked" | "partnerStatus" | "partnerOnly" | "federationOnly" | "name">): MapGroup {
  if (c.blocked) return "ferme";
  if (c.partnerStatus === "accepte") return "partenaire";
  if (c.partnerStatus === "a-proposer" || c.partnerStatus === "propose") return "potentiel";
  if (c.partnerOnly) return "ferme";
  if (c.played) return "joue";
  return c.federationOnly ? fedGroup(c.name) : "discussion";
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });

function lineOf(c: MapClubInput): string {
  const match = c.nextMatch ? `Prochain match le ${day(c.nextMatch)}` : c.lastMatch ? `Dernier match le ${day(c.lastMatch)}` : c.played ? "A déjà joué contre nous" : "Pas encore joué contre nous";
  const partner = c.partnerStatus ? { "a-proposer": "Partenariat à proposer", propose: "Partenariat proposé, en attente", accepte: "Partenaire", refuse: "A refusé le partenariat", termine: "Partenariat terminé" }[c.partnerStatus] : null;
  return [partner, c.blocked ? "À ne plus inviter" : null, c.partnerOnly ? null : match].filter(Boolean).join(" · ");
}

/** Deux clubs au même endroit : ils s'écartent en petit cercle (environ 900 m) pour rester visibles. */
export function spread<T extends { at: Point | null }>(list: T[]): T[] {
  const groups = new Map<string, number[]>();
  list.forEach((c, i) => {
    if (!c.at) return;
    const k = `${c.at.lat.toFixed(2)},${c.at.lng.toFixed(2)}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const out = [...list];
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    idx.forEach((i, n) => {
      const a = (2 * Math.PI * n) / idx.length;
      const at = out[i].at!;
      out[i] = { ...out[i], at: { lat: at.lat + 0.008 * Math.sin(a), lng: at.lng + 0.0115 * Math.cos(a) } };
    });
  }
  return out;
}

/** Tout ce que la carte montre : nous, les clubs du carnet, puis les clubs de la fédération qui n'y sont pas encore (`known` : toutes
 *  les clés déjà connues, archives comprises, pour ne jamais montrer un club deux fois). */
export function buildMap(clubs: MapClubInput[], known: string[] = [], shieldOf: (name: string) => string | null = () => null): MapClub[] {
  const withDistance = (c: Omit<MapClub, "km" | "near">): MapClub => {
    if (!c.at || c.group === "nous") return { ...c, km: null, near: null };
    const home = closest(HOME_PLACES, c.at);
    return { ...c, km: Math.round(kmBetween(home, c.at)), near: home.name };
  };
  const us = HOME_PLACES.map((h) => withDistance({ id: `nous-${plain(h.name)}`, key: null, name: `New Valkyria, ${h.name}`, group: "nous", city: h.name, at: { lat: h.lat, lng: h.lng }, logo: "/logo-carre.png", line: h.venue, hasPartner: false, ...NO_FACTS }));
  const book = clubs.map((c) => {
    const at = c.lat !== null && c.lng !== null ? { lat: c.lat, lng: c.lng } : null;
    return withDistance({ id: c.key, key: c.key, name: c.name, group: groupOf(c), city: c.city, at, logo: c.logo ?? (c.federationOnly ? shieldOf(c.name) : null), line: lineOf(c), hasPartner: Boolean(c.partnerStatus), teams: c.teams, chips: c.chips, girls: c.girls, info: c.info, lastNote: c.lastNote });
  });
  const keys = new Set([...known, ...clubs.map((c) => c.key)]);
  const names = new Set(clubs.map((c) => plain(c.name)));
  const around = FEDERATION_CLUBS.filter((n) => !keys.has(orgKey(n.name)) && !names.has(plain(n.name))).map((n) => {
    const city = cityByName(n.city)!;
    return withDistance({ id: `federation-${plain(n.name)}`, key: null, name: n.name, group: n.laurentides ? "laurentides" : "federation", city: n.city, at: n.at ?? { lat: city.lat, lng: city.lng }, logo: shieldOf(n.name), line: "Pas encore dans notre carnet", hasPartner: false, ...NO_FACTS });
  });
  return [...us, ...spread([...book, ...around])];
}

export interface MapFilter {
  /** Mots cherchés : nom, ville, catégorie (« filles 2015 »), info notée. */
  query: string;
  gender: "filles" | "garcons" | null;
  year: number | null;
  tier: string | null;
  /** « inconnu » : on ne sait pas encore s'il a des filles. */
  girls: GirlsLevel | "inconnu" | null;
}
export const NO_FILTER: MapFilter = { query: "", gender: null, year: null, tier: null, girls: null };
const byTeam = (f: MapFilter) => Boolean(f.gender || f.year || f.tier);
export const isFiltered = (f: MapFilter) => byTeam(f) || Boolean(f.girls);

const TIER_WORD: Record<string, string> = { AV: "AV avancé", INT: "INT intermédiaire", REC: "REC récréatif" };
function yearsOf(t: MapTeam): number[] {
  if (!t.from) return [];
  const a = Math.min(t.from, t.to ?? t.from);
  return Array.from({ length: Math.max(t.from, t.to ?? t.from) - a + 1 }, (_, i) => a + i);
}

/** Chaque mot cherché doit se trouver dans la fiche du club. */
function hasWords(c: MapClub, query: string): boolean {
  const teams = c.teams.map((t) => `${t.gender ?? ""} ${yearsOf(t).join(" ")} ${t.tier ? TIER_WORD[t.tier] ?? t.tier : ""}`);
  const text = [c.name, c.city, c.info, girlsLabel(c.girls), ...c.chips, ...teams].filter(Boolean).join(" ");
  const hay = [plain(c.name), ...text.split(/\s+/).map(plain)].join("|");
  return query.split(/\s+/).map(plain).filter(Boolean).every((w) => hay.includes(w));
}

/** Une même équipe doit répondre au genre, à l'année et au calibre demandés. Une équipe mixte compte des deux côtés. */
function hasTeam(c: MapClub, f: MapFilter): boolean {
  if (!byTeam(f)) return true;
  if (f.gender === "filles" && !f.year && !f.tier && (c.girls === "groupe" || c.girls === "quelques")) return true;
  return c.teams.some((t) => (!f.gender || t.gender === f.gender || t.gender === "mixte") && (!f.year || yearsOf(t).includes(f.year)) && (!f.tier || t.tier === f.tier));
}

function hasGirls(c: MapClub, f: MapFilter): boolean {
  if (!f.girls) return true;
  if (f.girls === "inconnu") return !c.girls && !c.teams.some((t) => t.gender === "filles" || t.gender === "mixte");
  return c.girls === f.girls;
}

/** Les années qu'on peut choisir : celles des équipes notées, de la plus jeune à la plus vieille. */
export const filterYears = (list: MapClub[]): number[] => [...new Set(list.flatMap((c) => c.teams.flatMap(yearsOf)))].sort((a, b) => b - a);

/** L'index : chaque groupe, le plus proche d'abord ; les clubs sans place sont à part. Les filtres ne cachent jamais nos
 *  propres lieux, pour garder le repère. `unknown` : clubs cachés seulement parce que leur catégorie n'est pas notée. */
export function mapIndex(list: MapClub[], f: MapFilter): { groups: { id: MapGroup; clubs: MapClub[] }[]; unplaced: MapClub[]; unknown: number } {
  const named = list.filter((c) => hasWords(c, f.query));
  const found = named.filter((c) => c.group === "nous" || (hasTeam(c, f) && hasGirls(c, f)));
  const unknown = byTeam(f) ? named.filter((c) => c.group !== "nous" && !hasTeam(c, f) && !c.teams.some((t) => t.from)).length : 0;
  const groups = MAP_GROUPS.map((g) => ({ id: g.id, clubs: found.filter((c) => c.group === g.id && c.at).sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.name.localeCompare(b.name, "fr")) })).filter((g) => g.clubs.length);
  return { groups, unplaced: found.filter((c) => !c.at), unknown };
}

export const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, "")
    .split(/[\s/.-]+/)
    .filter((w) => w && !/^(de|du|des|la|le|les|au|et|à)$/i.test(w))
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join("");

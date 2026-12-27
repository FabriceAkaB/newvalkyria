import type { ClubCare } from "@/lib/club-care";
import type { CityMarket } from "@/lib/market-map";

/** Les filles de 8 à 14 ans qui jouent déjà au soccer (JP, 26 déc. 2026 : « pas la population, le marché qui pratique déjà ce sport »).
 *  Base : le relevé par club que JP a fourni (`readReport`, rangé en base, **jamais dans le code** : le dépôt est public). Ce qu'il n'a pas
 *  est estimé d'après les clubs bien comptés, et toujours dit : un âge manquant, puis un club sans compte (ses inscriptions publiées dans un
 *  rapport annuel, ci-dessous), puis une région sans rien (les filles qui y vivent). Pur, testé. */

export const SOURCES = {
  lau: { label: "Soccer Laurentides, rapport annuel 2025, annexe A (page 35)", url: "https://media.publicationsports.com/1129/1f109e74-c494-6d48-9619-0242ac120003" },
  laval: { label: "Soccer Laval, rapport annuel 2025 (page 14 du fichier)", url: "https://www.soccer-laval.qc.ca/wp-content/uploads/2026/01/Rapport-annuel-2025-5.pdf" },
  mtl: { label: "Soccer Montréal, rapport annuel 2025 (page 15)", url: "https://soccermtl.ca/wp-content/uploads/2026/02/SoccerMontreal_RapportAnnuel2025.pdf" },
  uls: { label: "Union Lanaudière Sud, rapport annuel 2024-2025, été 2025 (page 8 du fichier)", url: "https://socceruls.com/wp-content/uploads/2026/07/ULS-RAPPORT-ANNUEL-2024-2025.pdf" },
  longueuil: { label: "Club de soccer de Longueuil, rapport annuel 2024-2025, été 2025 (page 11)", url: "https://www.soccerlongueuil.com/wp-content/uploads/2026/03/Rapport-Annuel-2024-2025.pdf" }
} as const;
export type SourceId = keyof typeof SOURCES;
export interface PlayerClub {
  name: string;
  region: string;
  /** Filles et femmes inscrites, publié ; null = le rapport ne sépare pas les filles. */
  girls: number | null;
  /** Garçons et filles ensemble. */
  members: number | null;
  /** Où le mettre sur la carte : une ville ou un quartier du recensement. */
  at: string | null;
  /** Ses noms dans les notes d'encadrement. */
  care: string[];
  source: SourceId;
}
const lau = (name: string, members: number, at: string, care: string): PlayerClub => ({ name, region: "Laurentides", girls: null, members, at, care: [care], source: "lau" });
const mtl = (name: string, girls: number, at: string | null, care: string[] = []): PlayerClub => ({ name, region: "Montréal", girls, members: null, at, care, source: "mtl" });
export const PLAYER_CLUBS: PlayerClub[] = [
  lau("FC Révolution", 3595, "Saint-Eustache", "FC Révolution"), lau("Saint-Jérôme", 1830, "Saint-Jérôme", "Saint-Jérôme"), lau("AS Blainville", 1621, "Blainville", "AS Blainville"), lau("FC Boréal", 1572, "Prévost", "FC Boréal"),
  lau("Mirabel", 1229, "Mirabel", "Mirabel"), lau("FC LORO", 876, "Lorraine", "FC LORO"), lau("Bois-des-Filion", 829, "Bois-des-Filion", "CS Titans"), lau("Sainte-Anne-des-Plaines", 652, "Sainte-Anne-des-Plaines", "Satellites de Sainte-Anne-des-Plaines"),
  lau("Sainte-Thérèse", 514, "Sainte-Thérèse", "CS Sainte-Thérèse"), lau("Lachute", 488, "Lachute", "CS Lachute"), lau("Mont-Laurier", 461, "Mont-Laurier", "CS Mont-Laurier"), lau("Sainte-Sophie", 453, "Sainte-Sophie", "CS Sainte-Sophie"),
  lau("Mont-Tremblant", 419, "Mont-Tremblant", "CF Mont-Tremblant"), lau("Morin-Heights", 311, "Morin-Heights", "FC Morin-Heights"),
  { name: "Laval", region: "Laval", girls: 1763, members: 6339, at: "Laval", care: ["AS Laval", "FC Laval"], source: "laval" },
  { name: "Union Lanaudière Sud", region: "Lanaudière Sud", girls: 1544, members: 5403, at: "Repentigny", care: ["ULS"], source: "uls" },
  { name: "Longueuil", region: "Longueuil", girls: 535, members: 2409, at: "Longueuil", care: ["CS Longueuil"], source: "longueuil" },
  mtl("CSRDP", 614, "Rivière-des-Prairies", ["CSRDP"]), mtl("CS Montréal Centre", 439, "Rosemont-La Petite-Patrie", ["CS Montréal Centre"]), mtl("Notre-Dame-de-Grâce", 403, "Notre-Dame-de-Grâce", ["AS Notre-Dame-de-Grâce"]), mtl("Hochelaga-Maisonneuve", 278, "Mercier-Hochelaga-Maisonneuve", ["CS Mercier-Hochelaga-Maisonneuve"]), mtl("Braves d'Ahuntsic", 233, "Ahuntsic-Cartierville", ["Braves d'Ahuntsic"]),
  mtl("Panellinios", 159, "Villeray-Saint-Michel-Parc-Extension", ["Panellinios St-Michel FC"]), mtl("Pointe-aux-Trembles", 99, "Pointe-aux-Trembles", ["AS Pointe-aux-Trembles"]), mtl("Sud-Ouest de Montréal", 51, "Le Sud-Ouest", ["CS du Sud-Ouest de Montréal"]), mtl("Fédération sportive Salaberry", 45, null, ["Fédération sportive Salaberry"])
];
/** Rien de compté club par club : l'ébauche plus bas. */
export const UNKNOWN_REGIONS = ["la Rive-Sud", "Vaudreuil et l'île Perrot", "le reste de la Montérégie"];

export type Range = [number, number];
/** Un club du relevé. `by` : filles par catégorie de 2027 (« U10 ») ou par groupe de deux âges (« U10-U11 »). `total` : filles différentes. */
export interface ReportClub {
  name: string;
  region: string;
  at: string | null;
  care: string[];
  /** Son nom dans `PLAYER_CLUBS`, quand ses inscriptions sont publiées. */
  official: string | null;
  total: number | null;
  /** À confirmer : doublons ou saison pas vérifiés. */
  raw: boolean;
  by: Record<string, number>;
}
export interface PlayerReport {
  readOn: string;
  title: string;
  /** Les PDF que JP a fournis, un par partie. */
  documents: { id: string; label: string }[];
  clubs: ReportClub[];
}
const whole = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 20000 ? (v as number) : null);
const words = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
export function readReport(raw: unknown): PlayerReport | null {
  let v: any = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || !/^20\d{2}-\d{2}-\d{2}$/.test(v.readOn) || !Array.isArray(v.clubs)) return null;
  const clubs: ReportClub[] = v.clubs.flatMap((c: any) => {
    if (!words(c?.name) || !words(c.region)) return [];
    const by = Object.fromEntries(Object.entries(c.by ?? {}).filter(([k, n]) => /^U\d{1,2}(-U\d{1,2})?$/.test(k) && whole(n) !== null)) as Record<string, number>;
    return [{ name: words(c.name), region: words(c.region), at: words(c.at) || null, care: (Array.isArray(c.care) ? c.care : []).map(words).filter(Boolean), official: words(c.official) || null, total: whole(c.total), raw: c.raw === true, by }];
  });
  return clubs.length ? { readOn: v.readOn, title: words(v.title), documents: (Array.isArray(v.documents) ? v.documents : []).flatMap((d: any) => (words(d?.id) && words(d.label) ? [{ id: words(d.id), label: words(d.label) }] : [])), clubs } : null;
}

const sumOf = (c: ReportClub, keys: string[]) => keys.reduce((n, k) => n + (c.by[k] ?? 0), 0);
/** Par paires d'années, comme nos groupes : un groupe de deux âges du relevé y entre sans être coupé en deux. */
export const PAIRS = [
  { id: "petites", born: "2018 et 2019", label: "U8 et U9", keys: ["U8", "U9", "U8-U9"] },
  { id: "moyennes", born: "2016 et 2017", label: "U10 et U11", keys: ["U10", "U11", "U10-U11"] },
  { id: "grandes", born: "2014 et 2015", label: "U12 et U13", keys: ["U12", "U13", "U12-U13"] },
  { id: "u14", born: "2013", label: "U14", keys: ["U14"] }
] as const;
export const pairsOf = (c: ReportClub | null) => PAIRS.map((p) => (c ? sumOf(c, [...p.keys]) : 0));
const firstAge = (k: string) => Number(k.slice(1).split("-")[0]);
/** Comptées, de 8 à 14 ans : le total du club moins les plus petites. Un groupe U7-U8 est enlevé au complet : on compte au plus bas. */
export const countedOf = (c: ReportClub) => (c.total === null ? null : Math.max(0, c.total - sumOf(c, Object.keys(c.by).filter((k) => firstAge(k) <= 7))));
/** Groupes à cheval sur deux de nos paires (U9-U10, U10-U12) : montrés tels quels, jamais coupés. */
export const acrossOf = (c: ReportClub) => Object.entries(c.by).filter(([k]) => firstAge(k) >= 8 && !PAIRS.some((p) => (p.keys as readonly string[]).includes(k))).map(([k, n]) => `${k} : ${n}`);
/** Le cœur : U10 à U13, les âges que presque tous les clubs affichent. */
const parts = (c: ReportClub) => {
  const [small, , , old] = pairsOf(c);
  const counted = countedOf(c) ?? 0;
  return { counted, small, old, core: Math.max(0, counted - small - old) };
};
/** La moitié du milieu : un club qui sort du lot ne tire pas toute l'estimation. */
export function middle(l: number[]): Range {
  if (!l.length) return [0, 0];
  const a = [...l].sort((x, y) => x - y);
  const at = (q: number) => {
    const i = (a.length - 1) * q;
    const low = Math.floor(i);
    return a[low] + ((a[low + 1] ?? a[low]) - a[low]) * (i - low);
  };
  return [at(0.25), at(0.75)];
}
const BIG = 40;
/** Pour 100 filles de U10 à U13, combien en U8-U9 et en U14, dans les clubs assez gros qui comptent ces âges. Un club qui affiche seulement
 *  U9 y met souvent ses deux années : on le tient pour compté, sans rien ajouter. */
export function ageShape(r: PlayerReport): { small: Range; old: Range } {
  const l = r.clubs.filter((c) => c.total !== null && !c.raw).map((c) => ({ ...parts(c), both: Boolean(c.by["U8-U9"] || (c.by.U8 && c.by.U9)) })).filter((p) => p.core >= BIG);
  return { small: middle(l.filter((p) => p.both).map((p) => p.small / p.core)), old: middle(l.filter((p) => p.old).map((p) => p.old / p.core)) };
}
const five = (n: number) => Math.round(n / 5) * 5;
const add = (l: Range[]): Range => l.reduce<Range>((t, r) => [t[0] + r[0], t[1] + r[1]], [0, 0]);
/** compte : tous les âges comptés ; ages : un âge manquait ; membres (aussi quand le compte est visiblement partiel) : d'après ses inscriptions publiées ; population : d'après les filles de sa ville. */
export type How = "compte" | "ages" | "membres" | "population";
function fromReport(c: ReportClub, shape: ReturnType<typeof ageShape>): { range: Range; how: How } | null {
  if (countedOf(c) === null) return null;
  const { counted, small, old, core } = parts(c);
  if (small && old && !c.raw) return { range: [counted, counted], how: "compte" };
  const at = (i: 0 | 1) => counted + (small ? 0 : core * shape.small[i]) + (old ? 0 : core * shape.old[i]);
  return { range: [Math.max(counted, five(at(0))), Math.max(counted, five(at(1)))], how: "ages" };
}
const official = (name: string | null) => PLAYER_CLUBS.find((c) => c.name === name) ?? null;
/** Part des 8 à 14 ans dans les inscriptions publiées, là où on a les deux : filles et femmes, ou membres garçons et filles. */
export function publishedShare(r: PlayerReport, kind: "girls" | "members"): Range {
  const shape = ageShape(r);
  const l = PLAYER_CLUBS.flatMap((o) => {
    const base = kind === "girls" ? o.girls : o.girls === null ? o.members : null;
    const mine = r.clubs.filter((c) => c.official === o.name && !c.raw).flatMap((c) => { const x = fromReport(c, shape); return x ? [x.range] : []; });
    return base && mine.length ? [{ base, range: add(mine) }] : [];
  });
  if (kind === "girls") return [middle(l.map((x) => x.range[0] / x.base))[0], middle(l.map((x) => x.range[1] / x.base))[1]];
  const base = l.reduce((n, x) => n + x.base, 0);
  const sum = add(l.map((x) => x.range));
  return base ? [sum[0] / base, sum[1] / base] : [0, 0];
}

export interface ClubRow {
  name: string;
  region: string;
  at: string | null;
  care: string[];
  /** Comptées dans le relevé, 8 à 14 ans ; null = aucun compte. */
  counted: number | null;
  raw: boolean;
  pairs: number[];
  /** Groupes à cheval sur deux paires. */
  across: string[];
  /** Le compte, plus ce qui manque : estimé. */
  range: Range;
  how: How;
  note: number | null;
}
/** Deux noms pour un même club : la moyenne, pour ne pas cacher le plus faible. */
const noteOf = (names: string[], care: ClubCare[]) => {
  const l = care.filter((c) => names.includes(c.club) && c.note !== null).map((c) => c.note!);
  return l.length ? Math.round((l.reduce((n, x) => n + x, 0) / l.length) * 10) / 10 : null;
};
const plainName = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function playerRows(r: PlayerReport, cities: CityMarket[], care: ClubCare[]): ClubRow[] {
  const shape = ageShape(r);
  const byGirls = publishedShare(r, "girls");
  const byMembers = publishedShare(r, "members");
  const byCity = playRate(r, cities);
  // Sans aucun autre chiffre : au rythme de son propre territoire s'il est déjà bien compté, sinon celui des autres territoires.
  const localRate = (region: string): Range => {
    const mine = r.clubs.filter((c) => c.region === region);
    const read = mine.flatMap((c) => { const x = fromReport(c, shape); return x ? [x.range] : []; });
    const blank = new Set(mine.filter((c) => c.total === null).map((c) => c.at));
    const girls = cities.filter((c) => (REGION_OF[region] ?? (() => false))(c) && !blank.has(c.name)).reduce((n, c) => n + c.girls, 0);
    const sum = add(read);
    return read.length >= 2 && girls ? [sum[0] / girls, sum[1] / girls] : byCity;
  };
  const guess = (o: PlayerClub | null, at: string | null, region: string): { range: Range; how: How } => {
    const share = o?.girls ? byGirls : byMembers;
    const base = o?.girls ?? o?.members;
    if (base) return { range: [five(base * share[0]), five(base * share[1])], how: "membres" };
    const girls = cities.find((c) => c.name === at)?.girls ?? 0;
    const rate = localRate(region);
    return { range: [five(girls * rate[0]), five(girls * rate[1])], how: "population" };
  };
  const known = r.clubs.map((c): ClubRow => {
    const o = official(c.official);
    const read = fromReport(c, shape);
    const other = guess(o, c.at, c.region);
    // Moins de la moitié de ce que ses inscriptions publiées laissent attendre : le compte ne montre qu'une partie du club.
    const partial = Boolean(read && o?.girls && read.range[1] < (other.range[0] + other.range[1]) / 4);
    return { name: c.name, region: c.region, at: c.at, care: c.care, counted: countedOf(c), raw: c.raw, pairs: pairsOf(c), across: acrossOf(c), ...(read && !partial ? read : other), note: noteOf(c.care, care) };
  });
  const listed = new Set(r.clubs.map((c) => c.official));
  const others = PLAYER_CLUBS.filter((o) => !listed.has(o.name)).map((o): ClubRow => ({ name: o.name, region: o.region, at: o.at, care: o.care, counted: null, raw: false, pairs: pairsOf(null), across: [], ...guess(o, o.at, o.region), note: noteOf(o.care, care) }));
  return [...known, ...others].sort((a, b) => b.range[1] - a.range[1] || a.name.localeCompare(b.name, "fr"));
}

export const FULL = 40;
export const HALF = 20;
export type MarketLevel = "ouvrir" | "tester" | "attendre";
export interface PlayerMarket {
  region: string;
  range: Range;
  /** Comptées une par une dans ce territoire, et par paires d'années. */
  counted: number;
  pairs: number[];
  /** Filles de 8 à 14 ans qui y vivent, qu'elles jouent ou pas. */
  girls: number;
  /** Nos inscrites qui y vivent aujourd'hui. */
  enrolled: number;
  /** Inscrites attendues, au même rythme que dans les Laurentides. */
  expected: Range;
  level: MarketLevel;
  /** Note moyenne de l'encadrement, pesée par le nombre de joueuses ; null = pas noté. */
  note: number | null;
  clubs: ClubRow[];
}
const BOURASSA = ["Montréal-Nord", "Saint-Léonard", "Anjou"];
const WEST = ["Saint-Laurent", "Mont-Royal", "Outremont", "LaSalle", "Lachine", "Verdun", "Westmount", "Dorval", "Pointe-Claire", "Kirkland-Beaconsfield", "Pierrefonds-Roxboro", "Dollard-Des Ormeaux", "L'Île-Bizard", "Sainte-Anne-de-Bellevue", "Saint-Lazare", "Hudson"];
const SOUTH = ["Terrebonne", "Mascouche", "Repentigny", "Charlemagne"];
export const REGION_OF: Record<string, (c: CityMarket) => boolean> = {
  Laurentides: (c) => c.region === "lau",
  Laval: (c) => c.region === "laval",
  Montréal: (c) => c.region === "mtl" && !WEST.includes(c.name) && !BOURASSA.includes(c.name),
  Bourassa: (c) => BOURASSA.includes(c.name),
  "Lac-Saint-Louis": (c) => WEST.includes(c.name),
  "Lanaudière Sud": (c) => SOUTH.includes(c.name),
  "Lanaudière Nord": (c) => c.region === "lan" && !SOUTH.includes(c.name),
  Longueuil: (c) => c.name === "Longueuil"
};
/** Notre part chez nous, dans les Laurentides : nos inscrites sur les filles qui y jouent. La plus prudente d'abord. */
export function ourPace(rows: ClubRow[], cities: CityMarket[]): { enrolled: number; players: Range; pace: Range } {
  const enrolled = cities.filter(REGION_OF.Laurentides).reduce((n, c) => n + c.enrolled, 0);
  const players = add(rows.filter((c) => c.region === "Laurentides").map((c) => c.range));
  return { enrolled, players, pace: players[0] ? [enrolled / players[1], enrolled / players[0]] : [0, 0] };
}
export function playerMarkets(rows: ClubRow[], cities: CityMarket[]): PlayerMarket[] {
  const { pace } = ourPace(rows, cities);
  return [...new Set(rows.map((c) => c.region))].map((region) => {
    const clubs = rows.filter((c) => c.region === region);
    const zone = cities.filter(REGION_OF[region] ?? (() => false));
    const range = add(clubs.map((c) => c.range));
    const expected: Range = [Math.round(range[0] * pace[0]), Math.round(range[1] * pace[1])];
    const noted = clubs.filter((c) => c.note !== null);
    const weight = noted.reduce((n, c) => n + c.range[1], 0);
    // Le niveau suit le bas de la fourchette : on ne promet jamais sur le meilleur cas.
    const level: MarketLevel = expected[0] >= FULL ? "ouvrir" : expected[0] >= HALF ? "tester" : "attendre";
    return { region, range, counted: clubs.reduce((n, c) => n + (c.counted ?? 0), 0), pairs: PAIRS.map((_, i) => clubs.reduce((n, c) => n + c.pairs[i], 0)), girls: zone.reduce((n, c) => n + c.girls, 0), enrolled: zone.reduce((n, c) => n + c.enrolled, 0), expected, level, note: weight ? Math.round((noted.reduce((n, c) => n + c.note! * c.range[1], 0) / weight) * 10) / 10 : null, clubs };
  }).sort((a, b) => b.expected[0] - a.expected[0]);
}

/** Les quatre signes qu'on croise, et leur poids sur 100. L'encadrement pèse le plus : c'est ce que JP cherche. */
export const WEIGHTS = { encadrement: 40, joueuses: 35, place: 15, filles: 10 } as const;
export type Sign = keyof typeof WEIGHTS;
export const SIGN_LABEL: Record<Sign, string> = { encadrement: "Encadrement faible", joueuses: "Joueuses déjà là", place: "Place qui reste pour nous", filles: "Filles du même âge" };
/** Priorité : assez haut ET pas bien servi. Un gros marché déjà bien encadré, ou un club pas encore noté, n'est jamais dit « priorité ». */
export type Call = "priorite" | "verifier" | "bien-servi" | "plus-tard";
export const CALLS: Call[] = ["priorite", "verifier", "bien-servi", "plus-tard"];
export const CUT = 45;
/** Sous 100 joueuses, même un club mal encadré ne nous amène qu'une poignée de filles : jamais une priorité. */
export const MIN_PLAYERS = 100;
export interface Priority {
  name: string;
  region: string;
  at: CityMarket;
  players: Range;
  note: number | null;
  /** Filles de 8 à 14 ans dans ses villes, qu'elles jouent ou pas. */
  girls: number;
  enrolled: number;
  parts: Record<Sign, number>;
  score: number;
  /** À 15 km ou moins d'un de nos terrains, sans traverser vers l'île ni la Rive-Sud. */
  served: boolean;
  call: Call;
}
/** Croise les vrais chiffres de chaque club : combien jouent, comment elles sont encadrées, combien sont déjà chez nous, combien de filles
 *  vivent là. Un club pas noté compte comme 5 sur 10, et on le dit. Un club sans place sur la carte n'est pas classé. */
export function triangulate(rows: ClubRow[], cities: CityMarket[], care: ClubCare[]): Priority[] {
  const { pace } = ourPace(rows, cities);
  const full = FULL / ((pace[0] + pace[1]) / 2 || 1);
  return rows.flatMap((c) => {
    const at = c.at ? cities.find((x) => x.name === c.at) : undefined;
    if (!at) return [];
    const served = new Set([at.name, ...care.filter((x) => c.care.includes(x.club)).flatMap((x) => x.cities)].map(plainName));
    const zone = cities.filter((x) => served.has(plainName(x.name)));
    const girls = zone.reduce((n, x) => n + x.girls, 0);
    const enrolled = zone.reduce((n, x) => n + x.enrolled, 0);
    const mid = (c.range[0] + c.range[1]) / 2;
    const cap = (x: number) => Math.max(0, Math.min(1, x));
    const parts: Record<Sign, number> = {
      encadrement: ((10 - (c.note ?? 5)) / 10) * WEIGHTS.encadrement,
      // Plein = assez de joueuses pour remplir 40 places au rythme d'ici.
      joueuses: cap(mid / full) * WEIGHTS.joueuses,
      // Une joueuse de 8 à 14 ans sur neuf déjà chez nous : on a fait le tour.
      place: cap(1 - (mid ? enrolled / mid : 0) / 0.11) * WEIGHTS.place,
      filles: cap(girls / 10000) * WEIGHTS.filles
    };
    const score = Math.round(Object.values(parts).reduce((n, x) => n + x, 0));
    const call: Call = score < CUT || c.range[1] < MIN_PLAYERS ? "plus-tard" : c.note === null ? "verifier" : c.note >= 7 ? "bien-servi" : "priorite";
    return [{ name: c.name, region: c.region, at, players: c.range, note: c.note, girls, enrolled, parts, score, served: at.region !== "mtl" && at.region !== "mtg" && Math.min(at.km, ...zone.map((x) => x.km)) <= 15, call }];
  }).sort((a, b) => CALLS.indexOf(a.call) - CALLS.indexOf(b.call) || b.score - a.score || b.players[1] - a.players[1]);
}
/** Des filles mal encadrées d'après JP, mais aucun nombre de joueuses publié : un signe à vérifier, pas un classement. */
export function toCheck(rows: ClubRow[], cities: CityMarket[], care: ClubCare[]): { club: string; note: number; girls: number }[] {
  const counted = new Set(rows.flatMap((c) => c.care));
  return care.filter((c) => c.note !== null && c.note <= 4 && !counted.has(c.club) && c.cities.length).map((c) => {
    const names = new Set(c.cities.map(plainName));
    return { club: c.club, note: c.note!, girls: cities.filter((x) => names.has(plainName(x.name))).reduce((n, x) => n + x.girls, 0) };
  }).sort((a, b) => b.girls * (10 - b.note) - a.girls * (10 - a.note));
}

/** Régions sans aucun chiffre publié : une ébauche (JP, 26 déc. 2026 : « à deux ou trois joueuses près, juste une ébauche »). Les villes sont
 *  notre découpage, pas le territoire officiel des associations. */
export const DRAFT_ZONES: { region: string; cities: string[] }[] = [
  { region: "Rive-Sud, de Varennes à Saint-Constant", cities: ["Longueuil", "Brossard", "Boucherville", "Saint-Bruno-de-Montarville", "Saint-Lambert", "La Prairie", "Candiac", "Saint-Constant", "Sainte-Catherine", "Delson", "Sainte-Julie", "Varennes"] },
  { region: "Vaudreuil et l'île Perrot", cities: ["Vaudreuil-Dorion", "Pincourt", "Notre-Dame-de-l'Île-Perrot", "L'Île-Perrot", "Les Cèdres", "Saint-Zotique"] }
];
/** Joueuses de 8 à 14 ans pour 100 filles de cet âge, dans les régions comptées au complet. */
const RATE_REGIONS = ["Laurentides", "Laval", "Lanaudière Sud", "Lac-Saint-Louis"];
export function playRate(r: PlayerReport, cities: CityMarket[]): Range {
  const shape = ageShape(r);
  const l = RATE_REGIONS.flatMap((region) => {
    const girls = cities.filter(REGION_OF[region]).reduce((n, c) => n + c.girls, 0);
    const players = add(r.clubs.filter((c) => c.region === region).flatMap((c) => { const x = fromReport(c, shape); return x ? [x.range] : []; }));
    return girls && players[0] ? [[players[0] / girls, players[1] / girls]] : [];
  });
  return l.length ? [Math.min(...l.map((x) => x[0])), Math.max(...l.map((x) => x[1]))] : [0, 0];
}
export interface DraftMarket {
  region: string;
  girls: number;
  players: Range;
  expected: Range;
  level: MarketLevel;
}
export function draftMarkets(r: PlayerReport, rows: ClubRow[], cities: CityMarket[]): DraftMarket[] {
  const [lo, hi] = playRate(r, cities);
  const { pace } = ourPace(rows, cities);
  return DRAFT_ZONES.map((z) => {
    const girls = cities.filter((c) => z.cities.includes(c.name)).reduce((n, c) => n + c.girls, 0);
    const players: Range = [Math.round((girls * lo) / 10) * 10, Math.round((girls * hi) / 10) * 10];
    const expected: Range = [Math.round(players[0] * pace[0]), Math.round(players[1] * pace[1])];
    const level: MarketLevel = expected[0] >= FULL ? "ouvrir" : expected[0] >= HALF ? "tester" : "attendre";
    return { region: z.region, girls, players, expected, level };
  }).sort((a, b) => b.players[0] - a.players[0]);
}

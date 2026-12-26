import type { ClubCare } from "@/lib/club-care";
import type { CityMarket } from "@/lib/market-map";

/** Les filles qui jouent déjà au soccer (JP, 26 déc. 2026 : « pas la population, le marché qui pratique déjà ce sport »). Seulement des
 *  chiffres publiés dans les rapports annuels officiels, lus le 26 déc. 2026 ; un chiffre pas publié reste inconnu et se nomme. Tous les
 *  âges : les rapports ne donnent pas les 8 à 14 ans à part. Pur, testé. */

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
/** Le total écrit dans le rapport ; ses neuf clubs donnent 2 321, et le rapport n'explique pas l'écart de 70. */
const PRINTED: Record<string, { girls: number; share: number }> = { Montréal: { girls: 2391, share: 0.24 } };
/** Rien de publié qu'on ait pu lire : à demander, jamais à deviner. */
export const UNKNOWN_REGIONS = ["Lac-Saint-Louis (Ouest-de-l'Île)", "le reste de la Rive-Sud", "Lanaudière Nord (Joliette, L'Assomption)", "Richelieu-Yamaska", "Sud-Ouest"];

/** Part de filles chez nos voisins qui la publient : la plus basse et la plus haute. Sert de fourchette là où elle manque. */
export function shareRange(): [number, number] {
  const near = [PRINTED["Montréal"].share, ...PLAYER_CLUBS.filter((c) => (c.region === "Laval" || c.region === "Lanaudière Sud") && c.girls && c.members).map((c) => c.girls! / c.members!)];
  return [Math.min(...near), Math.max(...near)];
}
export type Range = [number, number];
export const girlsOf = (c: PlayerClub): Range => {
  if (c.girls !== null) return [c.girls, c.girls];
  const [a, b] = shareRange();
  return [Math.round((c.members! * a) / 10) * 10, Math.round((c.members! * b) / 10) * 10];
};
const add = (l: Range[]): Range => l.reduce<Range>((t, r) => [t[0] + r[0], t[1] + r[1]], [0, 0]);

export interface ClubRow extends PlayerClub {
  range: Range;
  note: number | null;
}
/** Deux clubs comptés ensemble (Laval) : la moyenne, pour ne pas cacher le plus faible. */
const noteOf = (names: string[], care: ClubCare[]) => {
  const l = care.filter((c) => names.includes(c.club) && c.note !== null).map((c) => c.note!);
  return l.length ? Math.round((l.reduce((n, x) => n + x, 0) / l.length) * 10) / 10 : null;
};
export function playerRows(care: ClubCare[]): ClubRow[] {
  return PLAYER_CLUBS.map((c) => ({ ...c, range: girlsOf(c), note: noteOf(c.care, care) })).sort((a, b) => b.range[1] - a.range[1]);
}

export const FULL = 40;
export const HALF = 20;
export type MarketLevel = "ouvrir" | "tester" | "attendre";
export interface PlayerMarket {
  region: string;
  range: Range;
  published: boolean;
  /** Nos inscrites qui y vivent aujourd'hui. */
  enrolled: number;
  /** Inscrites attendues, au même rythme que dans les Laurentides. */
  expected: Range;
  level: MarketLevel;
  /** Note moyenne de l'encadrement, pesée par le nombre de joueuses ; null = pas noté. */
  note: number | null;
  clubs: ClubRow[];
}
const REGION_OF: Record<string, (c: CityMarket) => boolean> = {
  Laurentides: (c) => c.region === "lau",
  Laval: (c) => c.region === "laval",
  Montréal: (c) => c.region === "mtl",
  "Lanaudière Sud": (c) => ["Terrebonne", "Mascouche", "Repentigny", "Charlemagne"].includes(c.name),
  Longueuil: (c) => c.name === "Longueuil"
};
/** Notre part chez nous, dans les Laurentides : nos inscrites sur les filles qui y jouent. La plus prudente d'abord. */
export function ourPace(cities: CityMarket[]): { enrolled: number; players: Range; pace: Range } {
  const enrolled = cities.filter(REGION_OF.Laurentides).reduce((n, c) => n + c.enrolled, 0);
  const players = add(PLAYER_CLUBS.filter((c) => c.region === "Laurentides").map(girlsOf));
  return { enrolled, players, pace: [enrolled / players[1], enrolled / players[0]] };
}
export function playerMarkets(cities: CityMarket[], care: ClubCare[]): PlayerMarket[] {
  const { pace } = ourPace(cities);
  const rows = playerRows(care);
  return [...new Set(PLAYER_CLUBS.map((c) => c.region))].map((region) => {
    const clubs = rows.filter((c) => c.region === region);
    const printed = PRINTED[region]?.girls;
    const range: Range = printed ? [printed, printed] : add(clubs.map((c) => c.range));
    const expected: Range = [Math.round(range[0] * pace[0]), Math.round(range[1] * pace[1])];
    const noted = clubs.filter((c) => c.note !== null);
    const weight = noted.reduce((n, c) => n + c.range[1], 0);
    // Le niveau suit le bas de la fourchette : on ne promet jamais sur le meilleur cas.
    const level: MarketLevel = expected[0] >= FULL ? "ouvrir" : expected[0] >= HALF ? "tester" : "attendre";
    return { region, range, published: clubs.every((c) => c.girls !== null), enrolled: cities.filter(REGION_OF[region]).reduce((n, c) => n + c.enrolled, 0), expected, level, note: weight ? Math.round((noted.reduce((n, c) => n + c.note! * c.range[1], 0) / weight) * 10) / 10 : null, clubs };
  }).sort((a, b) => b.expected[0] - a.expected[0]);
}

/** Part des U8 à U14 parmi toutes les joueuses : le seul rapport qui publie les filles par âge (Soccer Estrie, 2024, page 21) en compte
 *  974 sur 2 198. Appliquée aux autres régions, c'est une estimation, toujours dite. */
export const AGE_SHARE = 974 / 2198;
export const AGE_SOURCE = { label: "Soccer Estrie, rapport annuel 2024 (page 21)", url: "https://soccer-estrie.qc.ca/download/rapport-annuel/RapportAnnuel_2024.pdf" };
export const youngOf = ([a, b]: Range): Range => [Math.round((a * AGE_SHARE) / 10) * 10, Math.round((b * AGE_SHARE) / 10) * 10];

/** Les quatre signes qu'on croise, et leur poids sur 100. L'encadrement pèse le plus : c'est ce que JP cherche. */
export const WEIGHTS = { encadrement: 40, joueuses: 35, place: 15, filles: 10 } as const;
export type Sign = keyof typeof WEIGHTS;
export const SIGN_LABEL: Record<Sign, string> = { encadrement: "Encadrement faible", joueuses: "Joueuses déjà là", place: "Place qui reste pour nous", filles: "Filles du même âge" };
/** Priorité : assez haut ET pas bien servi. Un gros marché déjà bien encadré, ou un club pas encore noté, n'est jamais dit « priorité ». */
export type Call = "priorite" | "verifier" | "bien-servi" | "plus-tard";
export const CALLS: Call[] = ["priorite", "verifier", "bien-servi", "plus-tard"];
export const CUT = 45;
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
const plainName = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** Croise les vrais chiffres de chaque club : combien jouent, comment elles sont encadrées, combien sont déjà chez nous, combien de filles
 *  vivent là. Un club pas noté compte comme 5 sur 10, et on le dit. Un club sans place sur la carte n'est pas classé. */
export function triangulate(cities: CityMarket[], care: ClubCare[]): Priority[] {
  const { pace } = ourPace(cities);
  const full = FULL / ((pace[0] + pace[1]) / 2 || 1);
  return playerRows(care).flatMap((c) => {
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
      // 5 % des joueuses déjà chez nous : on a fait le tour.
      place: cap(1 - (mid ? enrolled / mid : 0) / 0.05) * WEIGHTS.place,
      filles: cap(girls / 10000) * WEIGHTS.filles
    };
    const score = Math.round(Object.values(parts).reduce((n, x) => n + x, 0));
    const call: Call = score < CUT ? "plus-tard" : c.note === null ? "verifier" : c.note >= 7 ? "bien-servi" : "priorite";
    return [{ name: c.name, region: c.region, at, players: c.range, note: c.note, girls, enrolled, parts, score, served: at.region !== "mtl" && at.region !== "mtg" && Math.min(at.km, ...zone.map((x) => x.km)) <= 15, call }];
  }).sort((a, b) => CALLS.indexOf(a.call) - CALLS.indexOf(b.call) || b.score - a.score || b.players[1] - a.players[1]);
}
/** Des filles mal encadrées d'après JP, mais aucun nombre de joueuses publié : un signe à vérifier, pas un classement. */
export function toCheck(cities: CityMarket[], care: ClubCare[]): { club: string; note: number; girls: number }[] {
  const counted = new Set(PLAYER_CLUBS.flatMap((c) => c.care));
  return care.filter((c) => c.note !== null && c.note <= 4 && !counted.has(c.club) && c.cities.length).map((c) => {
    const names = new Set(c.cities.map(plainName));
    return { club: c.club, note: c.note!, girls: cities.filter((x) => names.has(plainName(x.name))).reduce((n, x) => n + x.girls, 0) };
  }).sort((a, b) => b.girls * (10 - b.note) - a.girls * (10 - a.note));
}

/** Régions sans aucun chiffre publié : une ébauche (JP, 26 déc. 2026 : « à deux ou trois joueuses près, juste une ébauche »). Les villes sont
 *  notre découpage, pas le territoire officiel des associations. */
export const DRAFT_ZONES: { region: string; cities: string[] }[] = [
  { region: "Rive-Sud, de Varennes à Saint-Constant", cities: ["Longueuil", "Brossard", "Boucherville", "Saint-Bruno-de-Montarville", "Saint-Lambert", "La Prairie", "Candiac", "Saint-Constant", "Sainte-Catherine", "Delson", "Sainte-Julie", "Varennes"] },
  { region: "Ouest-de-l'Île, de LaSalle à Sainte-Anne-de-Bellevue", cities: ["Pierrefonds-Roxboro", "Kirkland-Beaconsfield", "Dollard-Des Ormeaux", "Pointe-Claire", "Dorval", "L'Île-Bizard", "Sainte-Anne-de-Bellevue", "Lachine", "LaSalle"] },
  { region: "Vaudreuil et l'île Perrot", cities: ["Vaudreuil-Dorion", "Saint-Lazare", "Pincourt", "Notre-Dame-de-l'Île-Perrot", "L'Île-Perrot", "Les Cèdres", "Saint-Zotique"] },
  { region: "Lanaudière Nord, Joliette et L'Assomption", cities: ["Joliette", "Saint-Charles-Borromée", "Notre-Dame-des-Prairies", "L'Assomption", "L'Épiphanie", "Saint-Sulpice", "Saint-Ambroise-de-Kildare", "Saint-Paul", "Saint-Thomas", "Crabtree"] }
];
/** Joueuses de tous les âges pour 100 filles de 8 à 14 ans, là où les deux nombres sont officiels : Laval et Lanaudière Sud. */
export function playRate(cities: CityMarket[]): Range {
  const rate = (region: string) => {
    const girls = cities.filter(REGION_OF[region]).reduce((n, c) => n + c.girls, 0);
    const players = PLAYER_CLUBS.filter((c) => c.region === region).reduce((n, c) => n + (c.girls ?? 0), 0);
    return girls ? players / girls : 0;
  };
  const l = [rate("Laval"), rate("Lanaudière Sud")];
  return [Math.min(...l), Math.max(...l)];
}
export interface DraftMarket {
  region: string;
  girls: number;
  players: Range;
  expected: Range;
  level: MarketLevel;
}
export function draftMarkets(cities: CityMarket[]): DraftMarket[] {
  const [lo, hi] = playRate(cities);
  const { pace } = ourPace(cities);
  return DRAFT_ZONES.map((z) => {
    const girls = cities.filter((c) => z.cities.includes(c.name)).reduce((n, c) => n + c.girls, 0);
    const players: Range = [Math.round((girls * lo) / 50) * 50, Math.round((girls * hi) / 50) * 50];
    const expected: Range = [Math.round(players[0] * pace[0]), Math.round(players[1] * pace[1])];
    const level: MarketLevel = expected[0] >= FULL ? "ouvrir" : expected[0] >= HALF ? "tester" : "attendre";
    return { region: z.region, girls, players, expected, level };
  }).sort((a, b) => b.players[0] - a.players[0]);
}

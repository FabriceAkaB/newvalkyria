/** Les deux bulles d'un match (JP, 1er déc. 2026) : notre écusson et celui du club adverse. Retrouver le logo d'un club
 *  à partir du nom écrit n'importe où (MonClubSportif, fiche du match, réservation), même avec une petite faute.
 *  Règles pures (match-faces-core.test.ts). */

export interface ClubLogo {
  key: string;
  logo: string | null;
}

/** Un nom qui ne désigne pas un club : match pas encore vendu, annulé, case vide de la borne. */
export const isUnknownOpponent = (name: string | null | undefined): boolean => {
  const s = String(name ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  return !s || /^adversaire\b|a determiner|a confirmer|equipe exterieure|annule|pas de match/.test(s);
};

/** « FC Laval · U11 féminin D1 » → « FC Laval ». */
export const clubPart = (name: string | null | undefined) => String(name ?? "").split(/\s+[·|]\s+/)[0].trim();

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Le logo du club dont la clé ressemble à `key` : la même, une faute de frappe (2 lettres sur un nom long), ou le
 *  début de l'autre. Jamais deux clubs possibles : dans le doute, pas de logo. */
export function findLogo(key: string, clubs: ClubLogo[]): string | null {
  if (!key) return null;
  const pick = (list: ClubLogo[]) => {
    const keys = new Set(list.map((c) => c.key));
    // Deux équipes d'un même club (« Dollard SC F2016 », « Dollard dragons ») : leur logo commun.
    if (keys.size > 1) return list.every((c) => c.logo && c.logo === list[0].logo) ? list[0].logo : null;
    return list.find((c) => c.logo)?.logo ?? null;
  };
  const same = clubs.filter((c) => c.key === key);
  if (same.length) return pick(same);
  const typo = key.length >= 8 ? clubs.filter((c) => c.key.length >= 8 && distance(c.key, key) <= 2) : [];
  if (typo.length) return pick(typo);
  const start = key.length >= 5 ? clubs.filter((c) => c.key.length >= 5 && (c.key.startsWith(key) || key.startsWith(c.key))) : [];
  return start.length ? pick(start) : null;
}

/** Un sigle de 3 ou 4 lettres qui commence la clé d'un seul club (« esm » = « esmcanada »), sinon rien. */
export function clubByInitials(key: string, clubs: ClubLogo[]): string {
  if (key.length < 3 || key.length > 4) return "";
  const keys = [...new Set(clubs.map((c) => c.key))].filter((k) => k.startsWith(key));
  return keys.length === 1 ? keys[0] : "";
}

/** Notre équipe, écrite pareil partout : « Équipe 2015 avancé (filles) » = « Équipe 2015 AV ». */
export const teamKey = (s: string | null | undefined) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*(equipe|programme intensif( special)?)\s+/, "")
    .replace(/\bavancee?\b/g, "av")
    .replace(/\bintermediaire\b/g, "int")
    .replace(/[^a-z0-9]+/g, "");

/** Mots trop courants pour reconnaître un club à eux seuls. */
const COMMON_WORDS = new Set(["sportive", "sportif", "sport", "sports", "canada", "quebec", "elite", "united", "international", "ecole", "association", "centre", "center", "feminin", "feminine", "filles", "garcons", "girls", "boys", "3v3", "prepa", "pro", "junior", "jeunesse"]);
const STOP = /\b(academie|academy|club|soccer|football|fc|cf|sc|as|ac|cs|de|du|des|la|le|les|et|of|the|u\d+)\b/g;

/** Les mots qui distinguent un club : « Académie E.S.M. Canada » → ["esm", "canada"]. */
export function clubTokens(name: string): string[] {
  return String(name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b([a-z])\.(?=[a-z]\.?)/g, "$1") // E.S.M. → esm
    .replace(/\./g, "")
    .replace(STOP, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
}

export interface KnownClub {
  key: string;
  name: string;
}

/** Le club déjà connu qu'un nom désigne (formulaire d'un club, ajout à la main), JP 8 déc. 2026 : la même clé, une faute
 *  de frappe, le début de l'autre (« esm » = « esmcanada »), ou un mot distinctif commun (« Académie sportive ESM » =
 *  « E.S.M. Canada »). Un seul club possible, sinon null : dans le doute on crée un nouveau club. */
export function resolveClubKey(key: string, name: string, clubs: KnownClub[]): string | null {
  if (!key) return null;
  const keys = [...new Set(clubs.map((c) => c.key).filter(Boolean))];
  const one = (list: string[]) => (list.length === 1 ? list[0] : null);
  if (keys.includes(key)) return key;
  const typo = key.length >= 8 ? keys.filter((k) => k.length >= 8 && distance(k, key) <= 2) : [];
  if (typo.length) return one(typo);
  const start = key.length >= 3 ? keys.filter((k) => k.length >= 3 && (k.startsWith(key) || key.startsWith(k))) : [];
  if (start.length) return one(start);
  const mine = clubTokens(name).filter((w) => w.length >= 3 && !COMMON_WORDS.has(w));
  if (!mine.length) return null;
  const shared = [...new Set(clubs.filter((c) => clubTokens(c.name).some((w) => mine.includes(w))).map((c) => c.key))];
  return one(shared);
}

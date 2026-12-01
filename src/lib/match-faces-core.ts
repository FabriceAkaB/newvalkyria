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

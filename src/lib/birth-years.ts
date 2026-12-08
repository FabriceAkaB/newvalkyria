/** Années de naissance des filles d'une saison (JP, 8 déc. 2026) : les catégories d'inscription regroupent parfois
 *  deux années (« 2017-2018 »), mais l'académie veut savoir, d'après la vraie date de naissance, combien de filles
 *  sont nées chaque année (rétention et rotation par année). Les catégories d'inscription ne changent pas. Pur. */

export interface BirthYearInput {
  id: string;
  player_dob: string | null;
  category_label: string | null;
}

/** Année de naissance plausible (5 à 19 ans dans l'année de la saison), sinon null. */
export function birthYearOf(dob: string | null | undefined, seasonYear: number): number | null {
  const y = Number(String(dob ?? "").slice(0, 4));
  if (!Number.isInteger(y)) return null;
  return y >= seasonYear - 19 && y <= seasonYear - 4 ? y : null;
}

/** Années couvertes par une catégorie : « 2017-2018 » → [2017, 2018], « 2013–2012 » → [2012, 2013]. */
export function categoryYears(label: string | null | undefined): number[] {
  return [...new Set((String(label ?? "").match(/\b(19|20)\d{2}\b/g) ?? []).map(Number))].sort((a, b) => a - b);
}

export interface BirthYearBreakdown {
  /** Du plus jeune au plus vieux : année et inscriptions. */
  years: { year: number; ids: string[] }[];
  /** Pas de date de naissance. */
  missing: string[];
  /** Date de naissance impossible (ex. 2026) : à corriger. */
  invalid: string[];
  /** Née hors des années de sa catégorie (ex. née en 2017 inscrite en 2016) : elle joue avec un groupe plus vieux ou plus jeune. */
  outside: { id: string; year: number; category: string }[];
}

export function birthYearBreakdown(rows: BirthYearInput[], seasonYear: number): BirthYearBreakdown {
  const by = new Map<number, string[]>();
  const missing: string[] = [];
  const invalid: string[] = [];
  const outside: BirthYearBreakdown["outside"] = [];
  for (const r of rows) {
    if (!r.player_dob) {
      missing.push(r.id);
      continue;
    }
    const year = birthYearOf(r.player_dob, seasonYear);
    if (year == null) {
      invalid.push(r.id);
      continue;
    }
    by.set(year, [...(by.get(year) ?? []), r.id]);
    const span = categoryYears(r.category_label);
    if (span.length && !span.includes(year)) outside.push({ id: r.id, year, category: r.category_label ?? "" });
  }
  return { years: [...by.entries()].sort(([a], [b]) => b - a).map(([year, ids]) => ({ year, ids })), missing, invalid, outside };
}

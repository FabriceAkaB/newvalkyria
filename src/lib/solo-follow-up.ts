/**
 * Suivi des programmes solo (JP, 9 déc. 2026) : toutes les joueuses (et joueurs) qui ont un programme solo au même
 * endroit, avec les séances promises, les dates déjà placées dans MonClubSportif (données, à venir, annulées), ce qui
 * reste à placer et ce qui reste à payer. Sert aussi à voir s'il reste de la place pour en offrir à d'autres.
 * Calculs purs, testés ; les données viennent de `solo-follow-up-repo.ts`.
 */

export interface SoloSession {
  date: string | null;
  title: string;
  cancelled: boolean;
}

export interface SoloPersonInput {
  name: string;
  /** Programme acheté (« Solo Valkyria (SV) », « Solo vendredi et samedi 18 h »…). */
  program: string;
  /** Séances promises ; null = à préciser. */
  promised: number | null;
  sessions: SoloSession[];
  paidCents: number;
  /** Prix total ; null = inconnu (à préciser). */
  totalCents: number | null;
  note?: string | null;
}

export interface SoloPerson extends SoloPersonInput {
  given: number;
  upcoming: number;
  cancelled: number;
  /** Séances promises pas encore placées dans l'horaire (> 0 = des dates à trouver). */
  toPlace: number | null;
  /** Reste à payer, en cents (null = prix total inconnu). */
  balanceCents: number | null;
  nextDate: string | null;
}

export function soloPerson(p: SoloPersonInput, today: string): SoloPerson {
  const live = p.sessions.filter((s) => !s.cancelled);
  const given = live.filter((s) => !s.date || s.date < today).length;
  const future = live.filter((s) => s.date && s.date >= today).map((s) => s.date as string).sort();
  const toPlace = p.promised == null ? null : Math.max(0, p.promised - given - future.length);
  return {
    ...p,
    given,
    upcoming: future.length,
    cancelled: p.sessions.length - live.length,
    toPlace,
    balanceCents: p.totalCents == null ? null : Math.max(0, p.totalCents - p.paidCents),
    nextDate: future[0] ?? null
  };
}

export interface SoloSummary {
  people: SoloPerson[];
  promised: number;
  given: number;
  upcoming: number;
  toPlace: number;
  balanceCents: number;
  /** Personnes dont le prix total ou le nombre de séances reste à préciser. */
  unknown: number;
}

export function soloSummary(inputs: SoloPersonInput[], today: string): SoloSummary {
  const people = inputs.map((p) => soloPerson(p, today)).sort((a, b) => (a.nextDate ?? "9999").localeCompare(b.nextDate ?? "9999") || a.name.localeCompare(b.name, "fr"));
  return {
    people,
    promised: people.reduce((t, p) => t + (p.promised ?? 0), 0),
    given: people.reduce((t, p) => t + p.given, 0),
    upcoming: people.reduce((t, p) => t + p.upcoming, 0),
    toPlace: people.reduce((t, p) => t + (p.toPlace ?? 0), 0),
    balanceCents: people.reduce((t, p) => t + (p.balanceCents ?? 0), 0),
    unknown: people.filter((p) => p.promised == null || p.totalCents == null).length
  };
}

/** Une activité de l'équipe solo appartient à la joueuse si elle y est assignée et que c'est une séance solo ou à son nom
 *  (« Pratique finition (45 min) – Anaïs Selhi ») ; jamais les autres activités rangées dans la même équipe (coaching
 *  futsal, FC Elevate, matchs). */
export function isPersonSoloSession(title: string, firstName: string): boolean {
  const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const t = plain(title);
  if (/\b(match|tournoi|regroupement|futsal des cadets|elevate)\b/.test(t)) return false;
  return /\b(solo|one-on-one|one-o|individuel|finition|45 min)/.test(t) || (firstName.trim().length > 1 && t.includes(plain(firstName.trim())));
}

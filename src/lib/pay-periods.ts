/** Calendrier de paie des éducateurs (par club) : une paie toutes les `everyDays` jours à partir de `firstPayDate` ;
 *  chaque paie couvre les `everyDays` jours qui finissent `periodEndsDaysBefore` jours avant (ex. paie du vendredi
 *  13 novembre = du dimanche 25 octobre au samedi 7 novembre). Règles pures, testées. */

export interface PaySchedule {
  firstPayDate: string;
  everyDays: number;
  periodEndsDaysBefore: number;
  /** Paies regroupées avec la suivante : date prévue → date où elles sont vraiment versées. */
  merged?: Record<string, string>;
}

/** New Valkyria : aux 2 semaines, première paie le vendredi 13 novembre 2026 (contrats : périodes du dimanche au samedi). */
export const DEFAULT_PAY_SCHEDULE: PaySchedule = { firstPayDate: "2026-11-13", everyDays: 14, periodEndsDaysBefore: 6, merged: { "2026-12-25": "2027-01-08" } };

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000);

export interface PayPeriod {
  payDate: string;
  from: string;
  to: string;
}

/** Une paie regroupée (JP, 24 déc. 2026 : celle du 25 décembre versée le 8 janvier) couvre aussi la période d'avant. */
export function periodFor(date: string, s: PaySchedule = DEFAULT_PAY_SCHEDULE): PayPeriod {
  const payDate = s.merged?.[date] ?? date;
  const to = addDays(payDate, -s.periodEndsDaysBefore);
  let first = payDate;
  while (s.merged?.[addDays(first, -s.everyDays)] === payDate) first = addDays(first, -s.everyDays);
  return { payDate, from: addDays(addDays(first, -s.periodEndsDaysBefore), -(s.everyDays - 1)), to };
}
/** La paie prévue ce jour-là qui a été regroupée avec celle-ci ; null = aucune. */
export const mergedInto = (payDate: string, s: PaySchedule = DEFAULT_PAY_SCHEDULE): string | null => Object.entries(s.merged ?? {}).find(([, to]) => to === payDate)?.[0] ?? null;

/** La prochaine paie (aujourd'hui compris) et la période qu'elle couvre. */
export function nextPayPeriod(today: string, s: PaySchedule = DEFAULT_PAY_SCHEDULE): PayPeriod {
  const d = diffDays(today, s.firstPayDate);
  const n = d <= 0 ? 0 : Math.ceil(d / s.everyDays);
  return periodFor(addDays(s.firstPayDate, n * s.everyDays), s);
}

/** La paie qui couvre un jour d'activité. */
export function payPeriodOf(activityDate: string, s: PaySchedule = DEFAULT_PAY_SCHEDULE): PayPeriod {
  const first = periodFor(s.firstPayDate, s);
  const n = Math.floor(diffDays(activityDate, first.from) / s.everyDays);
  return periodFor(addDays(s.firstPayDate, n * s.everyDays), s);
}

/* ── Rapport fini en retard : payé à la paie suivante (JP, 10 déc. 2026) ──────────────────────────────
 * Une paie se ferme le mercredi soir avant le vendredi de paie (`PAY_CLOSE_DAYS_BEFORE` jours avant). Ce qui est
 * compté après la fermeture (rapport fini ou heures approuvées en retard), ou encore en attente une fois la paie
 * fermée, passe à la paie suivante, même si la pratique tombe dans la période de la paie fermée. */

/** La paie se ferme ce nombre de jours avant la date de paie (vendredi → mercredi soir, 23 h 59). */
export const PAY_CLOSE_DAYS_BEFORE = 2;

/** Dernier jour (heure de Montréal) où ce qui est compté entre encore dans cette paie. */
export function payCloseDay(payDate: string): string {
  return addDays(payDate, -PAY_CLOSE_DAYS_BEFORE);
}

/** Le jour, à Montréal, d'un horodatage. */
export function montrealDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
}

/** Première paie, à partir de `payDate`, encore ouverte le jour `day`. */
function firstOpenPay(payDate: string, day: string, s: PaySchedule): string {
  let p = payDate;
  while (day > payCloseDay(p)) p = addDays(p, s.everyDays);
  return s.merged?.[p] ?? p;
}

/** La paie où entre une ligne de paie :
 *  - déjà versée ou prévue : la paie de la période de la pratique ;
 *  - comptée : celle de la pratique, sauf si elle a été comptée (`earnedAt`) après la fermeture de cette paie ;
 *  - en attente : celle de la pratique tant qu'elle est ouverte, sinon la prochaine paie encore ouverte. */
export function payDateForLine(line: { date: string; state: string; earnedAt?: string | null; paid?: boolean | null }, today: string, s: PaySchedule = DEFAULT_PAY_SCHEDULE): string {
  const natural = payPeriodOf(line.date, s).payDate;
  if (line.paid || line.state === "prevu") return natural;
  if (line.state === "compte") return line.earnedAt ? firstOpenPay(natural, montrealDay(line.earnedAt), s) : natural;
  return firstOpenPay(natural, today, s);
}

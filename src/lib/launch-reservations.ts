/** Suivi des vraies réservations d'une saison (JP, 26 déc. 2026). Ses règles : Rosemère, Saint-Jérôme et l'élite sont la base ; un nouveau
 *  lieu, un camp ou une clinique s'annonce d'avance et ouvre seulement quand il y a assez de monde, avant ou pendant la saison (« mieux vaut
 *  lancer un lieu quand c'est prêt »). Une réservation = une famille qui s'est engagée, jamais un « oui » de sondage. Pur, testé. */

/** Un nouveau point part à 8 filles par plage, deux plages de suite (JP, 26 déc. 2026) ; 10 et 10, c'est largement suffisant. */
export const START = 16;
export interface Tracker {
  /** Réservations qu'il faut pour ouvrir ; null = pas encore choisi par JP. */
  goal: number | null;
  /** Jour où on décide. */
  decideOn: string | null;
  /** Total des réservations, noté jour après jour. */
  log: { on: string; count: number }[];
}
export const EMPTY_TRACKER: Tracker = { goal: null, decideOn: null, log: [] };
const isDay = (v: unknown): v is string => typeof v === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const whole = (v: unknown, min: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= 5000 ? (v as number) : null);
export function cleanTracker(raw: any): Tracker {
  const by = new Map<string, number>();
  for (const x of Array.isArray(raw?.log) ? raw.log : []) if (isDay(x?.on) && whole(x?.count, 0) !== null) by.set(x.on, x.count);
  return { goal: whole(raw?.goal, 1), decideOn: isDay(raw?.decideOn) ? raw.decideOn : null, log: [...by].map(([on, count]) => ({ on, count })).sort((a, b) => a.on.localeCompare(b.on)).slice(-120) };
}
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const addDays = (d: string, n: number) => new Date(at(d) + n * 86_400_000).toISOString().slice(0, 10);

export type Status = "ouvre" | "bientot" | "avance" | "retard" | "decider";
export const STATUS: Record<Status, { label: string; tone?: "good" | "warn" | "bad" | "info" }> = {
  ouvre: { label: "Assez de réservations", tone: "good" },
  avance: { label: "Dans les temps", tone: "good" },
  retard: { label: "En retard", tone: "warn" },
  decider: { label: "À décider maintenant", tone: "bad" },
  bientot: { label: "Pas encore en vente" }
};
export interface ReservationInput {
  id: string;
  name: string;
  camp: boolean;
  /** Programme de base : il ouvre. Sinon il attend d'être prêt. */
  base: boolean;
  capacity: number;
  sure: number;
  probable: number;
  /** Inscriptions pour ne rien perdre, d'après sa fiche ; null = coûts manquants. */
  breakEven: number | null;
  /** Il manque encore des coûts dans sa fiche : le vrai nombre sera plus haut. */
  provisional: boolean;
  /** Inscriptions vraiment payées dans le site ; null = le programme n'existe pas encore dans le site. */
  paid: number | null;
}
export interface ReservationRow extends ReservationInput {
  goal: number;
  goalGuessed: boolean;
  decideOn: string;
  decideGuessed: boolean;
  count: number;
  /** Combien il devrait y en avoir aujourd'hui pour arriver au but à temps. */
  shouldBe: number;
  toFind: number;
  /** Le nombre pour ouvrir ne couvre pas ses coûts, ou ses coûts ne sont pas connus. */
  costs: "ok" | "trop-peu" | "provisoire" | "inconnus";
  /** Sûres + la moitié des « peut-être » (JP, 26 déc. 2026), jamais plus que les places. */
  expected: number;
  status: Status;
  log: Tracker["log"];
}
export const expectedOf = (p: { sure: number; probable: number; capacity: number }) => Math.min(p.capacity, p.sure + Math.floor(p.probable / 2));

export function reservationRow(p: ReservationInput, t: Tracker, dates: { opensOn: string; startsOn: string }, today: string): ReservationRow {
  // La base vise 70 % des places. Les autres : 16 filles, ou plus si ses coûts l'exigent (« ça doit faire du sens au niveau des coûts »).
  const guess = Math.min(p.capacity || 1, p.base ? Math.ceil(p.capacity * 0.7) : Math.max(START, p.breakEven ?? START));
  const goal = t.goal ?? guess;
  const decideOn = t.decideOn ?? addDays(dates.startsOn, -21);
  const count = Math.max(p.paid ?? 0, t.log.at(-1)?.count ?? 0);
  const span = Math.max(1, at(decideOn) - at(dates.opensOn));
  const shouldBe = Math.ceil(goal * Math.max(0, Math.min(1, (at(today) - at(dates.opensOn)) / span)));
  const status: Status = count >= goal ? "ouvre" : today >= decideOn ? "decider" : today < dates.opensOn ? "bientot" : count >= shouldBe ? "avance" : "retard";
  return { ...p, goal, goalGuessed: t.goal === null, decideOn, decideGuessed: t.decideOn === null, count, shouldBe, toFind: Math.max(0, goal - count), costs: p.breakEven === null ? "inconnus" : goal < p.breakEven ? "trop-peu" : p.provisional ? "provisoire" : "ok", expected: expectedOf(p), status, log: t.log };
}
const URGENT: Status[] = ["decider", "retard", "avance", "bientot", "ouvre"];
export function reservationBoard(list: ReservationInput[], trackers: Record<string, Tracker>, dates: { opensOn: string; startsOn: string }, today: string) {
  const rows = list.map((p) => reservationRow(p, trackers[p.id] ?? EMPTY_TRACKER, dates, today)).sort((a, b) => URGENT.indexOf(a.status) - URGENT.indexOf(b.status) || b.expected / b.goal - a.expected / a.goal || a.name.localeCompare(b.name, "fr"));
  const total = (l: ReservationRow[]) => ({ goal: l.reduce((n, r) => n + r.goal, 0), count: l.reduce((n, r) => n + r.count, 0), expected: l.reduce((n, r) => n + r.expected, 0), toFind: l.reduce((n, r) => n + r.toFind, 0), shouldBe: l.reduce((n, r) => n + r.shouldBe, 0) });
  const base = rows.filter((r) => r.base);
  const waiting = rows.filter((r) => !r.base);
  return { base, waiting, baseTotal: total(base), weeksLeft: Math.max(0, Math.ceil((at(dates.opensOn) - at(today)) / 604_800_000)) };
}

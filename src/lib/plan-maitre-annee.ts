import { BASELINE_PROGRAMS, COACH_FLOOR, computeProgram, indoorRate, keptPrice, SUMMER_RATE_ROSEMERE, type IndoorRateKey, type ProgramDef, type TaxChoice } from "@/lib/plan-maitre-ete-2027";
import { NET_SHARE, nvPay, sideTotals, winterPlan, type ShareKey, type Side, type WinterRow } from "@/lib/plan-maitre-hiver-2027";
import { persoAt, type PersoPlan } from "@/lib/perso-plan";
import { fieldUse, perBlock, type FieldGroup } from "@/lib/venue-dimensions";

/** L'année de JP sur ses deux saisons (JP, 27 déc. 2026) : New Valkyria et ses activités perso, chacune avec son argent,
 *  mais un seul calendrier. Pur, testé. */

export const YEAR_GOAL = 250_000;
export const NET_MARK = 230_000;
export const FILLS = [0.7, 0.85, 1] as const;

/** Activités Perso JP de l'Été 2027 (JP, 27 déc. 2026) : 4 équipes de garçons le jeudi soir. Aucun privé ni semi-privé l'été. */
export const SUMMER_BOYS_PRICE = 650;
export const SUMMER_BOYS_TEAMS = ["2015", "2016", "2017", "2018"] as const;
export interface SummerPersoOptions { rate?: IndoorRateKey; taxMode?: TaxChoice }

export function summerBoys(o: SummerPersoOptions = {}): ProgramDef {
  const base = BASELINE_PROGRAMS.find((p) => p.id === "rosemere")!;
  const def: ProgramDef = {
    ...base,
    id: "garcons-ete",
    name: "Garçons Été · 4 équipes (2015, 2016, 2017, 2018)",
    shortName: "Garçons Été",
    price: SUMMER_BOYS_PRICE,
    cap: SUMMER_BOYS_TEAMS.length * 12,
    blocks: 2,
    coachRates: [35, 25, 25].map((r) => Math.max(COACH_FLOOR, r)),
    fieldRate: indoorRate("rosemere", o.rate ?? "publie") ?? SUMMER_RATE_ROSEMERE,
    uses25Plus25: false,
    formatNote: "Jeudi 18 h 00–19 h 15 : 2017 + 2018 · 19 h 15–20 h 30 : 2015 + 2016 · 4 × 12 = 48 places · 2 blocs de 24 · 3 coachs par bloc (1:8)",
    lancementNote: "Activité Perso JP, hors New Valkyria"
  };
  return keptPrice(def, o.taxMode ?? "ajoutees", false);
}

export function summerPerso(fill: number, o: SummerPersoOptions = {}): WinterRow[] {
  const def = summerBoys(o);
  const r = computeProgram(def, "18x1.25", fill, 0, false);
  const other = r.totalCost - r.fieldCost - r.coachCost - r.stripeCost;
  return [{
    id: def.id, side: "perso", name: def.name,
    price: `${SUMMER_BOYS_PRICE} $ + taxes (≤ 675 $)`,
    format: `${def.formatNote} · ${r.sessionsLabel} · 7v7 intérieur synthétique à ${def.fieldRate} $/h, site à confirmer`,
    cap: def.cap, enrolled: r.players, revenue: r.netRev, visitors: 0,
    venue: r.fieldCost, coach: r.coachCost, other, stripe: r.stripeCost,
    cost: r.totalCost, profit: r.profit, margin: r.margin
  }];
}

/** Le terrain des Garçons Été : un 7v7 intérieur estimé, site encore à confirmer. */
export function summerPersoFields(fill: number): FieldGroup[] {
  const [r] = summerPerso(fill);
  const here = perBlock(r.enrolled, 2);
  return [{
    id: r.id,
    title: "Perso · Garçons Été",
    caption: `${r.enrolled} inscrits sur ${r.cap} · ${here} sur le terrain en même temps`,
    fields: [fieldUse("garcons7", here, 3, "Jeudi · un bloc de 2 équipes à la fois · dimensions estimées d'un 7v7 intérieur")]
  }];
}

export interface YearInput {
  /** Ce que l'été New Valkyria laisse à ce remplissage, avant réserve. */
  summerAt: (fill: number) => { revenue: number; cost: number; profit: number; available: number };
  winterFixed: number;
  winterShare: number;
  share?: ShareKey;
  oppFee?: number;
  keepReserve?: boolean;
  /** Garçons Été, comptés par défaut. */
  withSummerPerso?: boolean;
  summerRate?: IndoorRateKey;
  summerTax?: TaxChoice;
  /** Le plan 300K de JP Coach : il remplace alors les Garçons Été seuls, qui en font partie. */
  persoPlan?: PersoPlan | null;
  withPersoPlan?: boolean;
  /** Programmes d'hiver retirés de la simulation. */
  off?: string[];
}

export function yearAt(fill: number, y: YearInput) {
  const keep = y.keepReserve ?? true;
  const s = y.summerAt(fill);
  const sp = nvPay(s.available, keep);
  const w = winterPlan({ fill, share: y.share, oppFee: y.oppFee, fixed: y.winterFixed, fixedShare: y.winterShare, keepReserve: keep, off: y.off });
  const coach = y.persoPlan && (y.withPersoPlan ?? true) ? persoAt(y.persoPlan, fill) : null;
  const goal = y.persoPlan?.goal ?? YEAR_GOAL;
  const summerRows = !coach && (y.withSummerPerso ?? true) ? summerPerso(fill, { rate: y.summerRate, taxMode: y.summerTax }) : [];
  const summerP = Math.max(0, sideTotals(summerRows).profit);
  const nv = sp.gross + w.pay.gross;
  const perso = (coach?.net ?? summerP) + w.persoGross;
  const gross = nv + perso;
  const net = gross * NET_SHARE;
  return {
    fill, summer: s, summerPay: sp, winter: w, summerPerso: summerP, summerRows, coach, goal,
    nv, perso, gross, net, nvNet: nv * NET_SHARE, persoNet: perso * NET_SHARE,
    reserve: sp.reserve + w.pay.reserve,
    beforeReserve: sp.available + w.pay.available + perso,
    goalShare: gross / goal,
    goalGap: Math.max(0, goal - gross),
    netGap: Math.max(0, NET_MARK - net),
    cautious: gross * 0.6,
    goalNetGap: Math.max(0, goal - net)
  };
}
export const yearTable = (y: YearInput) => FILLS.map((f) => yearAt(f, y));

/* ── Calendrier commun ── */
export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export interface Slot {
  id: string;
  day: number;
  /** Minutes depuis minuit. */
  start: number;
  end: number;
  side: Side;
  title: string;
  place: string;
  /** JP y est en personne. */
  jp: boolean;
  coaches: number;
  /** Heure pas encore figée, ou option. */
  tentative?: boolean;
}
const m = (h: number, min = 0) => h * 60 + min;
export const clock = (x: number) => `${Math.floor(x / 60)} h ${String(x % 60).padStart(2, "0")}`;
let seq = 0;
const slot = (day: number, start: number, end: number, side: Side, title: string, place: string, coaches: number, jp = false, tentative = false): Slot => ({ id: `s${seq++}`, day, start, end, side, title, place, coaches, jp, tentative });

export function summerWeek(withPerso: boolean): Slot[] {
  const list = [
    slot(0, m(18), m(19, 15), "nv", "Pré-académie Rosemère · bloc 1", "CMR Rosemère", 3, true, true),
    slot(0, m(19, 30), m(20, 45), "nv", "Pré-académie Rosemère · bloc 2", "CMR Rosemère", 3, true, true),
    slot(1, m(18), m(19, 15), "nv", "Pré-académie Saint-Jérôme · bloc 1", "Claude-Beaulieu", 3, true, true),
    slot(1, m(19, 30), m(20, 45), "nv", "Pré-académie Saint-Jérôme · bloc 2", "Claude-Beaulieu", 3, true, true),
    ...[0, 1, 2, 3, 4].map((d) => slot(d, m(9), m(12), "nv", "Camp de jour (6 semaines)", "Terrain inconnu", 6, false, true)),
    slot(4, m(18), m(19, 30), "nv", "Clinique de finition · 5v5 extérieur", "Parc Rosemère 5v5", 3, true),
    slot(5, m(17), m(18, 25), "nv", "Élite · bloc 1", "Élite Rosemère", 2, true),
    slot(5, m(18, 30), m(19, 55), "nv", "Élite · bloc 2", "Élite Rosemère", 2, true)
  ];
  if (withPerso) list.push(
    slot(3, m(18), m(19, 15), "perso", "Garçons Été · 2017 + 2018", "7v7 intérieur à confirmer", 3, true),
    slot(3, m(19, 15), m(20, 30), "perso", "Garçons Été · 2015 + 2016", "7v7 intérieur à confirmer", 3, true)
  );
  return list;
}

export function winterWeek(week: "A" | "B"): Slot[] {
  const list = [
    slot(0, m(18), m(19, 30), "nv", "Élite 2016 · futsal", "Voltige", 1, true),
    slot(0, m(18), m(19, 30), "nv", "Pré-académie (dès janvier)", "Chambéry", 1),
    slot(0, m(19, 30), m(21), "nv", "Pré-académie", "Voltige", 1),
    slot(1, m(18), m(19, 30), "perso", "Garçons 2018–2019 · futsal", "Voltige", 1),
    slot(1, m(19, 30), m(21), "perso", "Garçons 2016 · futsal", "Voltige", 1),
    slot(2, m(18), m(19, 30), "nv", "Pré-académie", "Voltige", 1),
    slot(2, m(18), m(19, 30), "nv", "Pré-académie", "Chambéry", 1),
    slot(2, m(19, 30), m(21), "nv", "Élite 2015 · futsal", "Voltige", 1),
    slot(3, m(18, 15), m(19, 20), "nv", "Pré-académie · bloc 1", "Falaises Prévost", 1),
    slot(3, m(19, 20), m(20, 50), "nv", "Pré-académie · bloc 2", "Falaises Prévost", 1),
    slot(4, m(18), m(19, 30), "nv", "Pré-académie", "Voltige", 1),
    slot(5, m(8, 15), m(9, 45), "nv", `Formule 2 · synthétique · cohorte ${week}`, "CMR Rosemère", 3, true),
    week === "A" ? slot(5, m(12), m(14), "perso", "Amical garçons · 1 seule équipe reçoit", "Chambéry", 1) : slot(5, m(12), m(16), "nv", "Ligue interne 5v5 futsal des filles", "Chambéry", 2, true),
    slot(5, m(17), m(19), "perso", "Semi-privé · 2 groupes de 6", "Local 108", 1, true),
    week === "A" ? slot(5, m(19), m(20), "perso", "Clinique solo ciblée", "Local 108", 1) : slot(5, m(19), m(20), "perso", "Privé", "Local 108", 1, true),
    slot(5, m(20), m(21), "perso", "Privés 1 contre 1 et duo", "Local 108", 1, true)
  ];
  if (week === "A") list.push(slot(6, m(16, 30), m(18), "nv", "Élite · pratique 1 h 30", "Terrebonne", 3, true), slot(6, m(18), m(19), "nv", "Élite · match 1 h", "Terrebonne", 2, true));
  else list.push(slot(6, m(16, 30), m(19), "nv", "Élite · journée « Équipes de loin »", "Terrebonne", 3, true));
  return list;
}

/** Temps de route estimé entre deux lieux, en minutes. */
export const TRAVEL_MIN = 30;
export interface Clash { a: Slot; b: Slot; why: string }
export function clashes(slots: Slot[]): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const [a, b] = slots[i].start <= slots[j].start ? [slots[i], slots[j]] : [slots[j], slots[i]];
    if (a.day !== b.day) continue;
    const overlap = b.start < a.end;
    if (overlap && a.place === b.place) out.push({ a, b, why: "Même terrain en même temps" });
    else if (overlap && a.jp && b.jp) out.push({ a, b, why: "Tu es aux deux endroits en même temps" });
    else if (!overlap && a.jp && b.jp && a.place !== b.place && b.start - a.end < TRAVEL_MIN) out.push({ a, b, why: `Moins de ${TRAVEL_MIN} min de route` });
  }
  return out;
}
/** Les déplacements de JP dans la journée. */
export function travels(slots: Slot[]): { day: number; from: string; to: string; gap: number }[] {
  const mine = slots.filter((s) => s.jp).sort((a, b) => a.day - b.day || a.start - b.start);
  return mine.flatMap((s, i) => {
    const n = mine[i + 1];
    return n && n.day === s.day && n.place !== s.place ? [{ day: s.day, from: s.place, to: n.place, gap: n.start - s.end }] : [];
  });
}
/** Le plus de coachs présents en même temps, tous lieux confondus. */
export function peakCoaches(slots: Slot[]): { count: number; day: number; at: number } {
  let best = { count: 0, day: 0, at: 0 };
  for (const s of slots) {
    const count = slots.filter((x) => x.day === s.day && x.start <= s.start && x.end > s.start).reduce((n, x) => n + x.coaches, 0);
    if (count > best.count) best = { count, day: s.day, at: s.start };
  }
  return best;
}

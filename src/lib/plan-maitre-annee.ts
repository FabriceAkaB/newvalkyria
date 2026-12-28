import { NET_SHARE, nvPay, sideTotals, winterPlan, winterRows, type ShareKey, type Side, type WinterRow } from "@/lib/plan-maitre-hiver-2027";

/** L'année de JP sur ses deux saisons (JP, 27 déc. 2026) : New Valkyria et ses activités perso, chacune avec son argent,
 *  mais un seul calendrier. Pur, testé. */

export const YEAR_GOAL = 250_000;
export const NET_MARK = 230_000;
export const FILLS = [0.7, 0.85, 1] as const;

/** Option perso de l'été : le même volume que l'hiver pour les privés, le semi-privé et les cliniques solo. Hypothèse. */
export function summerPerso(fill: number): WinterRow[] {
  return winterRows({ fill }).filter((r) => r.id === "prives" || r.id === "semi-prive" || r.id === "cliniques").map((r) => ({ ...r, format: "Hypothèse d'été · mercredi 18 h–21 h · lieu à confirmer" }));
}

export interface YearInput {
  /** Ce que l'été New Valkyria laisse à ce remplissage, avant réserve. */
  summerAt: (fill: number) => { revenue: number; cost: number; profit: number; available: number };
  winterFixed: number;
  winterShare: number;
  share?: ShareKey;
  oppFee?: number;
  keepReserve?: boolean;
  withSummerPerso?: boolean;
}

export function yearAt(fill: number, y: YearInput) {
  const keep = y.keepReserve ?? true;
  const s = y.summerAt(fill);
  const sp = nvPay(s.available, keep);
  const w = winterPlan({ fill, share: y.share, oppFee: y.oppFee, fixed: y.winterFixed, fixedShare: y.winterShare, keepReserve: keep });
  const summerP = y.withSummerPerso ? Math.max(0, sideTotals(summerPerso(fill)).profit) : 0;
  const nv = sp.gross + w.pay.gross;
  const perso = summerP + w.persoGross;
  const gross = nv + perso;
  const net = gross * NET_SHARE;
  return {
    fill, summer: s, summerPay: sp, winter: w, summerPerso: summerP,
    nv, perso, gross, net, nvNet: nv * NET_SHARE, persoNet: perso * NET_SHARE,
    reserve: sp.reserve + w.pay.reserve,
    beforeReserve: sp.available + w.pay.available + perso,
    goalShare: gross / YEAR_GOAL,
    goalGap: Math.max(0, YEAR_GOAL - gross),
    netGap: Math.max(0, NET_MARK - net)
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
  if (withPerso) list.push(slot(2, m(18), m(21), "perso", "Privés, semi-privé et cliniques solo (option)", "Terrain inconnu", 1, true, true));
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

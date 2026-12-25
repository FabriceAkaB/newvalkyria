/** Budget paie (JP, 24 déc. 2026 : « pas de surprise à la fin de saison, on est sûr de payer tout le monde, ma paye y
 *  compris ») : chaque paie d'ici la fin de la saison, comparée à l'argent mis de côté. Trois sortes de montants, jamais
 *  mélangées : gagné (compté ou en attente), prévu (éducateur déjà assigné) et estimé (pratique au calendrier sans
 *  équipe complète). Un montant que JP n'a pas donné reste inconnu, jamais 0 $. Règles pures, testées. */

import type { PayLine } from "@/lib/coach-pay";
import { MIN_EDUCATORS } from "@/lib/coach-staffing";
import { DEFAULT_PAY_SCHEDULE, montrealDay, nextPayPeriod, payPeriodOf, type PayPeriod, type PaySchedule } from "@/lib/pay-periods";

export interface BudgetSettings {
  /** Argent mis de côté pour la paie, et quand JP l'a noté ; null = pas noté. */
  potCents: number | null;
  potAt: string | null;
  /** La paie de JP à chaque paie (aux 2 semaines) ; null = pas fixée. */
  jpCents: number | null;
  /** Charges de l'employeur en plus de la paie, en % ; null = pas comptées. */
  employerPct: number | null;
}
export const NO_BUDGET: BudgetSettings = { potCents: null, potAt: null, jpCents: null, employerPct: null };

export function normalizeBudget(raw: unknown): BudgetSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : null);
  const cents = (v: unknown) => { const n = num(v, 1_000_000_000); return n === null ? null : Math.round(n); };
  const potCents = cents(r.potCents);
  return { potCents, potAt: potCents !== null && typeof r.potAt === "string" && !Number.isNaN(Date.parse(r.potAt)) ? r.potAt : null, jpCents: cents(r.jpCents), employerPct: num(r.employerPct, 100) };
}

export interface FutureActivity {
  date: string;
  hours: number;
  /** Éducateurs déjà assignés et ce qu'ils coûtent, heure de rapport comprise. */
  coaches: number;
  assignedCents: number;
}

/** Ce que coûte une heure de pratique avec toute l'équipe, d'après les pratiques récentes ; null sans historique. */
export const teamHourCents = (payCents: number, activityHours: number) => (payCents > 0 && activityHours > 0 ? Math.round(payCents / activityHours) : null);

/** Ce qu'il manque pour compter une pratique au complet : rien quand l'équipe y est, sinon la différence avec le coût
 *  habituel, jamais moins que ce qui est déjà assigné. */
export function estimateExtra(a: FutureActivity, hourCents: number | null): number | null {
  if (a.coaches >= MIN_EDUCATORS) return 0;
  if (hourCents === null) return null;
  return Math.max(0, Math.round(a.hours * hourCents) - a.assignedCents);
}

export interface BudgetRow {
  payDate: string;
  from: string;
  to: string;
  earnedCents: number;
  plannedCents: number;
  estimatedCents: number;
  bonusCents: number;
  jpCents: number;
  chargesCents: number;
  totalCents: number;
  /** Ce qui reste de l'argent mis de côté après cette paie ; null = montant pas noté. */
  leftCents: number | null;
}
export interface PayBudget {
  rows: BudgetRow[];
  /** Gagné dans des paies passées et pas encore noté payé. */
  overdueCents: number;
  coachCents: number;
  jpCents: number;
  totalCents: number;
  /** Argent mis de côté, moins ce qui a été payé depuis (coachs, JP, charges). */
  potCents: number | null;
  shortCents: number;
  /** Première paie pas couverte. */
  shortOn: string | null;
  missing: string[];
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function payBudget(i: {
  today: string;
  endsOn: string;
  lines: PayLine[];
  activities: FutureActivity[];
  hourCents: number | null;
  bonus: { payDate: string; cents: number | null } | null;
  settings: BudgetSettings;
  paidSincePotCents: number;
  schedule?: PaySchedule;
}): PayBudget {
  const s = i.schedule ?? DEFAULT_PAY_SCHEDULE;
  const first = nextPayPeriod(i.today, s);
  const last = [payPeriodOf(i.endsOn, s).payDate, i.bonus?.payDate ?? "", first.payDate].sort().at(-1)!;
  const open = i.lines.filter((l) => !l.paid && l.state !== "absent" && l.cents > 0);
  const dateOf = (l: PayLine) => l.payDate ?? payPeriodOf(l.date, s).payDate;
  const overdueCents = open.filter((l) => dateOf(l) < first.payDate).reduce((t, l) => t + l.cents, 0);

  const extra = new Map<string, number>();
  let unknown = false;
  for (const a of i.activities) {
    if (a.date <= i.today || a.date > i.endsOn) continue;
    const cents = estimateExtra(a, i.hourCents);
    if (cents === null) unknown = true;
    const d = payPeriodOf(a.date, s).payDate;
    extra.set(d, (extra.get(d) ?? 0) + (cents ?? 0));
  }

  const charges = (cents: number) => Math.round((cents * (i.settings.employerPct ?? 0)) / 100);
  // Une paie regroupée (25 décembre avec 8 janvier) couvre deux périodes : la paie de JP y compte deux fois.
  const jpFor = (p: PayPeriod) => (p.from <= i.endsOn ? (i.settings.jpCents ?? 0) * Math.round((Date.parse(p.to) - Date.parse(p.from) + 86_400_000) / 86_400_000 / s.everyDays) : 0);
  // La paie de JP n'a rien à cocher : une fois sa date passée, elle est sortie de l'argent mis de côté, comme les paies
  // marquées payées. Les charges de l'employeur suivent.
  let jpGoneCents = 0;
  if (i.settings.potAt && i.settings.jpCents) {
    const noted = montrealDay(i.settings.potAt);
    for (let p = nextPayPeriod(addDays(noted, 1), s); p.payDate < first.payDate; p = nextPayPeriod(addDays(p.payDate, 1), s)) jpGoneCents += jpFor(p);
  }
  const goneCents = i.paidSincePotCents + jpGoneCents;
  const potCents = i.settings.potCents === null ? null : i.settings.potCents - goneCents - charges(goneCents);
  let left = potCents === null ? null : potCents - overdueCents - charges(overdueCents);
  const rows: BudgetRow[] = [];
  for (let p = first; p.payDate <= last; p = nextPayPeriod(addDays(p.payDate, 1), s)) {
    const mine = open.filter((l) => dateOf(l) === p.payDate);
    const sum = (f: (l: PayLine) => boolean) => mine.filter(f).reduce((t, l) => t + l.cents, 0);
    const earnedCents = sum((l) => l.state !== "prevu");
    const plannedCents = sum((l) => l.state === "prevu");
    const estimatedCents = extra.get(p.payDate) ?? 0;
    const bonusCents = i.bonus?.payDate === p.payDate ? (i.bonus.cents ?? 0) : 0;
    // La paie de JP suit la saison : elle s'arrête avec la dernière période de la saison.
    const jpCents = jpFor(p);
    const chargesCents = charges(earnedCents + plannedCents + estimatedCents + bonusCents + jpCents);
    const totalCents = earnedCents + plannedCents + estimatedCents + bonusCents + jpCents + chargesCents;
    if (left !== null) left -= totalCents;
    rows.push({ ...p, earnedCents, plannedCents, estimatedCents, bonusCents, jpCents, chargesCents, totalCents, leftCents: left });
  }
  const totalCents = overdueCents + charges(overdueCents) + rows.reduce((t, r) => t + r.totalCents, 0);
  const jp = rows.reduce((t, r) => t + r.jpCents, 0);
  return {
    rows,
    overdueCents,
    jpCents: jp,
    coachCents: totalCents - jp - charges(overdueCents) - rows.reduce((t, r) => t + r.chargesCents, 0),
    totalCents,
    potCents,
    shortCents: left === null ? 0 : Math.max(0, -left),
    shortOn: rows.find((r) => r.leftCents !== null && r.leftCents < 0)?.payDate ?? null,
    missing: [
      ...(i.settings.potCents === null ? ["l'argent mis de côté"] : []),
      ...(i.settings.jpCents === null ? ["ta paie"] : []),
      ...(i.settings.employerPct === null ? ["les charges de l'employeur"] : []),
      ...(i.bonus && i.bonus.cents === null ? ["le montant du bonus de saison"] : []),
      ...(unknown ? ["le coût des pratiques sans éducateur"] : [])
    ]
  };
}

/** La prochaine saison, avec ce qui reste après celle-ci. */
export interface NextSeason {
  season: string;
  /** Rien n'est encore chiffré dans Lancer un projet. */
  empty: boolean;
  coachCents: number;
  jpCents: number;
}
export function nextSeasonNeed(leftAfterCents: number | null, n: Pick<NextSeason, "coachCents" | "jpCents">): { needCents: number; toFindCents: number | null } {
  const needCents = n.coachCents + n.jpCents;
  return { needCents, toFindCents: leftAfterCents === null ? null : Math.max(0, needCents - Math.max(0, leftAfterCents)) };
}
/** Une saison après l'autre : la deuxième commence avec ce que la première laisse. */
export function seasonNeeds(leftCents: number | null, seasons: NextSeason[]): (NextSeason & ReturnType<typeof nextSeasonNeed>)[] {
  const before = (i: number) => (leftCents === null ? null : seasons.slice(0, i).reduce((left, n) => Math.max(0, left) - nextSeasonNeed(null, n).needCents, leftCents));
  return seasons.map((n, i) => ({ ...n, ...nextSeasonNeed(before(i), n) }));
}

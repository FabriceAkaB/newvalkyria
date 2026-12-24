/** L'argent mois par mois (JP, 23 déc. 2026) : ce qui rentre, ce qui sort, ce qui reste en banque, et le salaire qu'il peut
 *  se verser chaque mois sans jamais vider la compagnie. L'argent gardé d'une saison sert à le payer jusqu'à la suivante.
 *  Règles pures, testées ; rien n'est inventé : une saison suivante sans chiffres ne rapporte rien ici. */

import type { LaunchMoney } from "@/lib/season-launch";

/* ── Les saisons, toujours aux mêmes dates ─────────────────── */

export interface SeasonPeriod {
  label: string;
  startsOn: string;
  endsOn: string;
  /** D'où viennent les dates. */
  source: string;
}
const month = (iso: string) => iso.slice(0, 7);
export const addMonths = (m: string, n: number): string => {
  const [y, k] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, k - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
export const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « 25 mai au 18 septembre 2026 » → « 2026-05-25 » ; null quand la phrase ne dit pas le début. */
export function startOfPeriod(text: string, endsOn: string): string | null {
  const m = text.toLowerCase().match(/^(?:du )?(\d{1,2})(?:er)? ([a-zéû]+)(?: (\d{4}))? au /);
  const k = m ? MONTHS.indexOf(m[2]) + 1 : 0;
  if (!m || !k) return null;
  const y = m[3] ?? (k > Number(endsOn.slice(5, 7)) ? String(Number(endsOn.slice(0, 4)) - 1) : endsOn.slice(0, 4));
  return `${y}-${String(k).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/* ── Les versements des familles ───────────────────────────── */

export interface PlanSettings {
  /** Versements au plus, pour celles qui s'inscrivent le premier mois. */
  max: number;
  /** Frais ajoutés à chaque versement. */
  feeCents: number;
  /** Part des familles qui paient en versements ; null = pas compté. */
  share: number | null;
}
/** Dernier versement au plus tard le mois où la saison commence : en février 4, en mars 3, en avril 2, en mai 1. */
export const paymentsFor = (registeredIn: string, startsOn: string, max: number) => Math.max(1, Math.min(max, monthsBetween(registeredIn, month(startsOn)) + 1));

/** Les montants d'une famille ; les frais s'ajoutent à chaque versement, seulement quand il y en a plus d'un. */
export function familyPlan(priceCents: number, payments: number, feeCents: number): { each: number[]; totalCents: number; feesCents: number } {
  const base = Math.floor(priceCents / payments);
  const fee = payments > 1 ? feeCents : 0;
  const each = Array.from({ length: payments }, (_, i) => base + (i === 0 ? priceCents - base * payments : 0) + fee);
  return { each, totalCents: priceCents + fee * payments, feesCents: fee * payments };
}

/** Rythme des inscriptions, plus fort au début. `before` = part inscrite avant la première pratique (la prévente) ; le
 *  reste arrive le mois du début et le suivant. Sans prévente donnée, tout le monde est inscrit au début. Somme = 1. */
export function signupPace(opensOn: string, startsOn: string, before = 1): { month: string; share: number }[] {
  const [open, start] = [month(opensOn), month(startsOn)];
  const gap = Math.max(0, monthsBetween(open, start));
  const late = before < 1 && gap > 0;
  const n = late ? gap : gap + 1;
  const weights = Array.from({ length: n }, (_, i) => n - i);
  const sum = weights.reduce((a, b) => a + b, 0);
  const early = weights.map((w, i) => ({ month: addMonths(open, i), share: (w / sum) * (late ? before : 1) }));
  return late ? [...early, { month: start, share: (1 - before) * 0.6 }, { month: addMonths(start, 1), share: (1 - before) * 0.4 }] : early;
}

/** Prévente : JP vise une part de toutes les places avant le début ; ramenée aux inscriptions prévues. */
export const presaleShare = (target: number, fill: number) => (fill > 0 ? Math.min(1, target / fill) : 1);

/** Ce que les frais de versement rapportent, avant les frais de carte. */
export function planFees(signups: number, s: PlanSettings, opensOn: string | null, startsOn: string | null, before = 1): { cents: number; payments: number } {
  if (!opensOn || !startsOn || !s.share) return { cents: 0, payments: 0 };
  let payments = 0;
  for (const p of signupPace(opensOn, startsOn, before)) {
    const n = paymentsFor(p.month, startsOn, s.max);
    if (n > 1) payments += signups * s.share * p.share * n;
  }
  return { cents: Math.round(payments * s.feeCents), payments: Math.round(payments) };
}

/* ── Mois par mois ─────────────────────────────────────────── */

export interface CashSettings {
  plan: PlanSettings;
  /** Premier mois de salaire (AAAA-MM) ; null = le mois d'ouverture des inscriptions. */
  payFrom: string | null;
  /** Part des places à remplir avant la première pratique (JP, 23 déc. 2026 : 70 %). */
  presale: number;
  /** Part du prix des camps payée à la réservation, avant le début de la saison (acompte). */
  campAhead: number;
  /** Argent en banque au départ ; null = le dernier solde noté par JP. */
  startCents: number | null;
  /** La saison d'après : ce qui rentre et ce qui sort en tout ; null = pas compté. */
  nextInCents: number | null;
  nextOutCents: number | null;
  /** Marge à garder en plus dans le compte des employés. */
  payrollMargin: number;
  /** Solde du compte des employés, noté par JP. */
  payrollCents: number | null;
}
export const DEFAULT_CASH: CashSettings = { plan: { max: 4, feeCents: 1575, share: null }, payFrom: null, presale: 0.7, campAhead: 0, startCents: null, nextInCents: null, nextOutCents: null, payrollMargin: 0.02, payrollCents: null };

export function normalizeCash(raw: unknown): CashSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const cents = (v: unknown, min = 0) => (typeof v === "number" && Number.isFinite(v) && v >= min ? Math.min(Math.round(v), 1_000_000_000) : null);
  const p = (r.plan && typeof r.plan === "object" ? r.plan : {}) as Record<string, unknown>;
  const share = typeof p.share === "number" && Number.isFinite(p.share) ? Math.min(1, Math.max(0, p.share)) : null;
  return {
    plan: { max: Math.round(typeof p.max === "number" && p.max >= 1 && p.max <= 12 ? p.max : 4), feeCents: cents(p.feeCents) ?? DEFAULT_CASH.plan.feeCents, share },
    payFrom: typeof r.payFrom === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.payFrom) ? r.payFrom : null,
    presale: typeof r.presale === "number" && r.presale > 0 && r.presale <= 1 ? r.presale : DEFAULT_CASH.presale,
    campAhead: typeof r.campAhead === "number" && r.campAhead >= 0 && r.campAhead <= 1 ? r.campAhead : 0,
    startCents: cents(r.startCents, -1_000_000_000),
    nextInCents: cents(r.nextInCents),
    nextOutCents: cents(r.nextOutCents),
    payrollMargin: typeof r.payrollMargin === "number" && r.payrollMargin >= 0 && r.payrollMargin <= 0.5 ? r.payrollMargin : DEFAULT_CASH.payrollMargin,
    payrollCents: cents(r.payrollCents)
  };
}

export interface CashMonth {
  month: string;
  /** Saison en cours ce mois-là ; null = entre deux saisons. */
  season: string | null;
  inCents: number;
  outCents: number;
  /** Dont la paie de l'équipe. */
  teamCents: number;
}

export interface CashInput {
  m: Pick<LaunchMoney, "revenueCents" | "costCents" | "taxOutCents" | "posts"> & { catchUp: { totalCents: number } };
  /** Part des revenus qui vient des camps : payée pendant les camps. */
  campCents: number;
  /** Paie et terrains des camps : dans les deux derniers mois, pas étalés sur la saison. */
  campTeamCents?: number;
  campFieldCents?: number;
  /** Part des inscriptions prévues déjà faites avant la première pratique. */
  before?: number;
  /** Ce que la dernière saison laisse à payer (ou à recevoir, négatif), au mois où c'est dû ; sinon tout à l'ouverture. */
  dues?: { month: string; cents: number }[];
  opensOn: string;
  startsOn: string;
  endsOn: string;
  settings: CashSettings;
  next: SeasonPeriod | null;
  /** Consultants, gérante et bonus : comptés dans la paie de l'équipe, déjà dans les postes. */
  staffExtraCents: number;
  seasonLabel: string;
}

const spread = (into: Map<string, number>, months: string[], cents: number) => {
  if (!months.length || !cents) return;
  const each = Math.floor(cents / months.length);
  months.forEach((k, i) => into.set(k, (into.get(k) ?? 0) + each + (i === 0 ? cents - each * months.length : 0)));
};
const range = (a: string, b: string) => Array.from({ length: Math.max(0, monthsBetween(a, b)) + 1 }, (_, i) => addMonths(a, i));

/** L'argent de la saison réparti sur `count` mois à partir de `from`. La somme retombe exactement sur le résultat. */
export function cashMonths(i: CashInput, from: string, count = 12): CashMonth[] {
  const income = new Map<string, number>();
  const costs = new Map<string, number>();
  const team = new Map<string, number>();
  const [open, start, end] = [month(i.opensOn), month(i.startsOn), month(i.endsOn)];
  const season = range(start, end);
  const lead = addMonths(start, -1);

  // Programmes : chaque famille paie selon son mois d'inscription ; celles qui paient d'un coup paient tout de suite.
  const programs = i.m.revenueCents - i.campCents;
  const share = i.settings.plan.share ?? 0;
  const pace = signupPace(i.opensOn, i.startsOn, i.before ?? 1);
  let left = programs;
  pace.forEach((p, k) => {
    const cents = k === pace.length - 1 ? left : Math.round(programs * p.share);
    left -= cents;
    const later = Math.round(cents * share);
    spread(income, [p.month], cents - later);
    spread(income, range(p.month, addMonths(p.month, paymentsFor(p.month, i.startsOn, i.settings.plan.max) - 1)), later);
  });
  // Camps d'été : en juillet et août quand la saison les couvre, sinon les deux derniers mois.
  const camps = season.slice(-2);
  const ahead = Math.round(i.campCents * i.settings.campAhead);
  spread(income, range(open, start), ahead);
  spread(income, camps, i.campCents - ahead);

  let posted = 0;
  for (const p of i.m.posts) {
    posted += p.cents;
    if (p.key === "coachs" || p.key === "equipe") {
      const camp = p.key === "coachs" ? Math.min(p.cents, i.campTeamCents ?? 0) : 0;
      for (const map of [costs, team]) {
        spread(map, season, p.cents - camp);
        spread(map, camps, camp);
      }
    } else if (p.key === "terrain") {
      const camp = Math.min(p.cents, i.campFieldCents ?? 0);
      spread(costs, season, p.cents - camp);
      spread(costs, camps, camp);
    } else if (["trousse", "livraison", "materiel"].includes(p.key)) spread(costs, [lead < open ? open : lead], p.cents);
    else if (p.key === "pub" || p.key === "commissions") spread(costs, range(open, start), p.cents);
    else if (p.key === "fidelite") spread(costs, [`${end.slice(0, 4)}-12`], p.cents);
    else if (p.key === "experience" || p.key === "mediaday") spread(costs, [end], p.cents);
    else if (p.key === "charges") spread(costs, range(open, end), p.cents);
    else spread(costs, season, p.cents);
  }
  spread(team, season, i.staffExtraCents);
  spread(costs, range(open, start), i.m.costCents - posted + i.m.taxOutCents);
  // Ce que la dernière saison laisse à payer : au mois dû, sinon dès l'ouverture.
  if (i.dues) for (const x of i.dues) spread(x.cents >= 0 ? costs : income, [x.month], Math.abs(x.cents));
  else spread(costs, [open], i.m.catchUp.totalCents);

  if (i.next) {
    const n = range(month(i.next.startsOn), month(i.next.endsOn));
    spread(income, n, i.settings.nextInCents ?? 0);
    spread(costs, n, i.settings.nextOutCents ?? 0);
  }
  // Ce qui tombe avant le premier mois montré compte dans ce premier mois, rien ne se perd.
  const at = (map: Map<string, number>, k: string, first: boolean) => (first ? [...map].filter(([x]) => x <= k).reduce((s, [, v]) => s + v, 0) : (map.get(k) ?? 0));
  return Array.from({ length: count }, (_, k) => {
    const mo = addMonths(from, k);
    return {
      month: mo,
      season: mo >= start && mo <= end ? i.seasonLabel : i.next && mo >= month(i.next.startsOn) && mo <= month(i.next.endsOn) ? i.next.label : null,
      inCents: at(income, mo, k === 0),
      outCents: at(costs, mo, k === 0),
      teamCents: at(team, mo, k === 0)
    };
  });
}

export interface PayPlan {
  rows: (CashMonth & { payCents: number; balanceCents: number })[];
  /** Le mois où l'argent manque en premier avec le salaire voulu ; null = jamais. */
  shortIn: string | null;
  /** Ce qui manque au pire moment, réserve comprise. */
  shortCents: number;
  /** Le pire mois sans aucun salaire : si l'argent manque déjà là, ce n'est pas le salaire qu'il faut changer. */
  hole: { month: string; cents: number } | null;
  /** Le plus gros salaire égal chaque mois, sans jamais passer sous la réserve. */
  safeMonthlyCents: number;
  /** Le meilleur mois pour commencer, et ce que ça donne dans l'année. */
  best: { from: string; monthlyCents: number; yearCents: number };
  /** Ce que ça fait d'ici le 31 décembre de l'année où JP commence : au salaire sûr, et au meilleur départ. */
  calendarYear: { year: string; months: number; safeCents: number; bestCents: number };
}

/** `payFrom` … fin des mois montrés : JP touche `monthlyCents` par mois. */
export function payPlan(months: CashMonth[], startCents: number, reserveCents: number, monthlyCents: number, payFrom: string): PayPlan {
  let balance = startCents;
  let shortIn: string | null = null;
  let worst = 0;
  const rows = months.map((x) => {
    const payCents = x.month >= payFrom ? monthlyCents : 0;
    balance += x.inCents - x.outCents - payCents;
    if (balance < reserveCents) {
      shortIn ??= x.month;
      worst = Math.max(worst, reserveCents - balance);
    }
    return { ...x, payCents, balanceCents: balance };
  });
  let bare = startCents;
  let hole: PayPlan["hole"] = null;
  for (const x of months) {
    bare += x.inCents - x.outCents;
    if (bare < reserveCents && reserveCents - bare > (hole?.cents ?? 0)) hole = { month: x.month, cents: reserveCents - bare };
  }
  const safe = (from: string) => {
    let cash = startCents;
    let n = 0;
    let max = Infinity;
    for (const x of months) {
      cash += x.inCents - x.outCents;
      if (x.month >= from) max = Math.min(max, (cash - reserveCents) / ++n);
    }
    return { monthly: Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 0, n };
  };
  const options = months.map((x) => ({ from: x.month, ...safe(x.month) })).map((o) => ({ from: o.from, monthlyCents: o.monthly, yearCents: o.monthly * o.n }));
  const best = options.reduce((a, b) => (b.yearCents > a.yearCents ? b : a));
  const inYear = (from: string) => months.filter((x) => x.month >= from && x.month.slice(0, 4) === payFrom.slice(0, 4)).length;
  const calendarYear = { year: payFrom.slice(0, 4), months: inYear(payFrom), safeCents: safe(payFrom).monthly * inYear(payFrom), bestCents: best.monthlyCents * inYear(best.from) };
  return { calendarYear, rows, shortIn, shortCents: worst, hole, safeMonthlyCents: safe(payFrom).monthly, best };
}

/* ── Le compte des employés ────────────────────────────────── */

export interface PayrollMonth {
  month: string;
  cents: number;
  /** À virer dans le compte avant le début du mois, marge comprise. */
  transferCents: number;
}
/** Assez d'argent d'avance pour chaque mois de paie. La marge se vire une fois, au premier mois, sur le plus gros mois. */
export function payrollAccount(months: Pick<CashMonth, "month" | "teamCents">[], margin: number, balanceCents: number | null): { rows: PayrollMonth[]; totalCents: number; marginCents: number; nextMissingCents: number | null } {
  const paid = months.filter((x) => x.teamCents > 0);
  const marginCents = Math.ceil(Math.max(0, ...paid.map((x) => x.teamCents)) * margin);
  const rows = paid.map((x, i) => ({ month: x.month, cents: x.teamCents, transferCents: x.teamCents + (i === 0 ? marginCents : 0) }));
  return { rows, totalCents: paid.reduce((s, x) => s + x.teamCents, 0), marginCents, nextMissingCents: balanceCents === null || !rows.length ? null : Math.max(0, rows[0].transferCents - balanceCents) };
}

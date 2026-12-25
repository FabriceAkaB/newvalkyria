import { addYtd, allocate, calculateAnnualPersonalTax, monthlyPay, NO_YTD, simulateCorporateCost, solveCents, sum, type AnnualTax, type PayLine, type PayProfile } from "@/lib/payroll-tax";
import type { PayMode, SalaryPlan } from "@/lib/salary-18";
import { parametersFor } from "@/lib/tax-parameters";

/** Le plan de paie de JP : ce qu'il veut chaque mois (en net, en brut ou en budget) → le salaire brut à verser, ses impôts,
 *  ce que l'académie dépense et l'écart avec son objectif. Pur, testé ; tout l'écran lit ces lignes.
 *
 *  Comment l'impôt de l'année se partage entre les mois : l'impôt du salaire au prorata du brut de chaque mois, l'impôt
 *  des dividendes au prorata des dividendes. La somme des mois est toujours l'impôt de l'année. */

/** Une paie vraiment versée, notée par JP avec sa preuve. Jamais une prévision. */
export interface PaidMonth {
  id: string;
  month: string;
  paidOn: string;
  grossCents: number;
  netCents: number;
  proof: string;
}
export type MonthState = "verse" | "non-verse" | "verrouille" | "modifie" | "plan";
export const isNet = (m: PayMode) => m === "net" || m === "paie";

export interface PayRow {
  month: string;
  year: number;
  state: MonthState;
  line: PayLine;
  /** Déposé sur la paie : le vrai montant s'il est versé, sinon le calcul. */
  depositCents: number;
  /** Salaire qui reste après l'impôt final de l'année. */
  salaryNetCents: number;
  dividendCents: number;
  dividendTaxCents: number;
  /** Tout ce qui reste dans ses poches ce mois-là : salaire net final et dividende après impôt. */
  netCents: number;
  companyTaxCents: number;
  /** Ce qui sort du compte de l'académie ; puis avec l'impôt de la compagnie sur le dividende. */
  cashCents: number;
  costCents: number;
}
export interface PayYear {
  year: number;
  estimated: boolean;
  version: string;
  grossCents: number;
  dividendCents: number;
  tax: AnnualTax;
  /** Retenu sur les paies de l'année. */
  withheldCents: number;
  /** À payer en faisant sa déclaration (négatif = remboursement), dividendes compris. */
  balanceCents: number;
  employerCents: number;
  netCents: number;
}
export interface PayEvaluation {
  rows: PayRow[];
  years: PayYear[];
}
export interface GrossMonth {
  month: string;
  grossCents: number;
  dividendCents: number;
  state: MonthState;
  /** Net visé, pour répartir les cents exactement comme demandé. */
  targetCents?: number;
  realNetCents?: number;
}

const yearOf = (m: string) => Number(m.slice(0, 4));
const yearsOf = (list: { month: string }[]) => [...new Set(list.map((m) => yearOf(m.month)))];

export function evaluatePay(list: GrossMonth[], profile: PayProfile, companyTax: number | null): PayEvaluation {
  const rows: PayRow[] = [];
  const years = yearsOf(list).map((year): PayYear => {
    const months = list.filter((m) => yearOf(m.month) === year);
    const { p, estimated } = parametersFor(year);
    let ytd = NO_YTD;
    const lines = months.map((m) => {
      const x = monthlyPay(p, m.grossCents, ytd, profile);
      ytd = addYtd(ytd, x);
      return x;
    });
    const gross = sum(months, (m) => m.grossCents);
    const dividends = sum(months, (m) => m.dividendCents);
    // Ses autres revenus poussent le taux, mais leur propre impôt ne sort pas de cette paie.
    const other = calculateAnnualPersonalTax(year, 0, 0, profile).totalCents;
    const salaryTax = calculateAnnualPersonalTax(year, gross, 0, profile).totalCents - other;
    const all = calculateAnnualPersonalTax(year, gross, dividends, profile);
    const dividendTax = allocate(all.totalCents - other - salaryTax, months.map((m) => m.dividendCents));
    // Les mois visés se partagent le net selon ce que JP a demandé ; les autres selon leur brut.
    const aimed = months.map((m) => m.targetCents !== undefined);
    const groups = allocate(gross - salaryTax, [sum(months.filter((_, i) => !aimed[i]), (m) => m.grossCents), sum(months.filter((_, i) => aimed[i]), (m) => m.grossCents)]);
    const free = allocate(groups[0], months.map((m, i) => (aimed[i] ? 0 : m.grossCents)));
    const goal = allocate(groups[1], months.map((m) => m.targetCents ?? 0));
    months.forEach((m, i) => {
      const salaryNetCents = free[i] + goal[i];
      const cost = simulateCorporateCost(m.grossCents, lines[i].employer.totalCents, m.dividendCents, companyTax);
      rows.push({ month: m.month, year, state: m.state, line: lines[i], depositCents: m.realNetCents ?? lines[i].depositCents, salaryNetCents, dividendCents: m.dividendCents, dividendTaxCents: dividendTax[i], netCents: salaryNetCents + m.dividendCents - dividendTax[i], companyTaxCents: cost.companyTaxCents, cashCents: cost.cashCents, costCents: cost.totalCents });
    });
    const withheldCents = sum(months, (m) => m.grossCents) - sum(months, (m, ) => m.realNetCents ?? lines[months.indexOf(m)].depositCents);
    return { year, estimated, version: p.version, grossCents: gross, dividendCents: dividends, tax: all, withheldCents, balanceCents: all.totalCents - other - withheldCents, employerCents: sum(lines, (l) => l.employer.totalCents), netCents: gross + dividends - (all.totalCents - other) };
  });
  return { rows, years };
}

export interface PayContext {
  /** Les mois du plan, dans l'ordre. */
  months: string[];
  /** Ce mois-ci : avant, une paie pas notée n'a pas été versée. */
  today: string;
  paid: PaidMonth[];
}
const paidIn = (ctx: PayContext, m: string) => ctx.paid.filter((x) => x.month === m);

export function stateOf(plan: SalaryPlan, ctx: PayContext, m: string): MonthState {
  if (paidIn(ctx, m).length) return "verse";
  if (m < ctx.today.slice(0, 7)) return "non-verse";
  if (plan.locked.includes(m)) return "verrouille";
  return plan.months[m] === undefined ? "plan" : "modifie";
}

/** Ce que JP demande pour chaque mois, dans l'unité de son mode ; null = le plus possible. */
export function askedOf(plan: SalaryPlan, ctx: PayContext): (number | null)[] {
  const states = ctx.months.map((m) => stateOf(plan, ctx, m));
  // « Le plus possible » met les montants de côté sans les effacer : ils reviennent avec l'ancien mode.
  if (plan.mode === "auto") return states.map((s) => (s === "verse" || s === "non-verse" ? 0 : null));
  const last = states.lastIndexOf("plan");
  return ctx.months.map((m, i) => (states[i] === "verse" || states[i] === "non-verse" ? 0 : (plan.months[m] ?? (plan.monthlyCents === null ? null : plan.monthlyCents + (i === last ? plan.extraCents : 0)))));
}

/** Le salaire brut qui donne ce que JP demande, mois par mois. Un mois sans montant (automatique) reste à null. */
export function wantedGross(plan: SalaryPlan, ctx: PayContext): (GrossMonth & { auto: boolean })[] {
  const asked = askedOf(plan, ctx);
  const base = ctx.months.map((month, i) => {
    const paid = paidIn(ctx, month);
    return { month, state: stateOf(plan, ctx, month), dividendCents: plan.dividends[month] ?? 0, grossCents: sum(paid, (x) => x.grossCents), auto: asked[i] === null, ...(paid.length ? { realNetCents: sum(paid, (x) => x.netCents) } : {}) } as GrossMonth & { auto: boolean };
  });
  if (plan.mode === "auto" || plan.mode === "brut") return base.map((m, i) => (m.state === "verse" ? m : { ...m, grossCents: asked[i] ?? 0 }));
  for (const year of yearsOf(base)) {
    const at = base.map((m, i) => ({ m, i })).filter((x) => yearOf(x.m.month) === year);
    if (plan.mode === "net") {
      const open = at.filter((x) => x.m.state !== "verse");
      const paid = sum(at, (x) => (x.m.state === "verse" ? x.m.grossCents : 0));
      const target = sum(open, (x) => asked[x.i] ?? 0);
      const other = calculateAnnualPersonalTax(year, 0, 0, plan.profile).totalCents;
      const total = solveCents((x) => (paid + x ? Math.round(((paid + x + other - calculateAnnualPersonalTax(year, paid + x, 0, plan.profile).totalCents) * x) / (paid + x)) : 0), target);
      const parts = allocate(total, open.map((x) => asked[x.i] ?? 0));
      open.forEach((x, k) => (base[x.i] = { ...x.m, grossCents: parts[k], targetCents: asked[x.i] ?? 0 }));
      continue;
    }
    // Net déposé ou budget de l'employeur : chaque mois se résout après les précédents, à cause des plafonds.
    const { p } = parametersFor(year);
    let ytd = NO_YTD;
    for (const x of at) {
      const of = (g: number) => {
        const l = monthlyPay(p, g, ytd, plan.profile);
        return plan.mode === "paie" ? l.depositCents : g + l.employer.totalCents;
      };
      if (x.m.state !== "verse") base[x.i] = { ...x.m, grossCents: solveCents(of, asked[x.i] ?? 0, 100_000_000) };
      ytd = addYtd(ytd, monthlyPay(p, base[x.i].grossCents, ytd, plan.profile));
    }
  }
  return base;
}

/** Objectif net du plan ; null = JP n'en a pas écrit. */
export const goalOf = (plan: SalaryPlan, count: number): number | null => (plan.mode === "auto" ? null : (plan.goalCents ?? (isNet(plan.mode) && plan.monthlyCents !== null ? plan.monthlyCents * count : null)));
/** Le net que l'objectif mesure : après l'impôt final, sauf si JP vise le montant déposé sur la paie. */
export const netFor = (mode: PayMode, r: PayRow) => (mode === "paie" ? r.depositCents + r.dividendCents - r.dividendTaxCents : r.netCents);
export const wantedPay = (plan: SalaryPlan, ctx: PayContext) => evaluatePay(wantedGross(plan, ctx), plan.profile, plan.companyTax);

export interface Rebalance {
  plan: SalaryPlan;
  changes: { month: string; before: number; after: number }[];
  /** Pourquoi c'est impossible ; null = ça marche. */
  problem: string | null;
}
/** Répartit ce qui manque (ou ce qui dépasse) entre les mois libres, à parts égales. Un mois payé ou verrouillé ne bouge
 *  jamais ; un mois changé à la main non plus, sauf si JP le demande. Rien n'est appliqué ici : l'écran montre d'abord. */
export function solveTarget(plan: SalaryPlan, ctx: PayContext, goal: number, alsoEdited = false): Rebalance {
  const months = alsoEdited ? Object.fromEntries(Object.entries(plan.months).filter(([m]) => plan.locked.includes(m) || !ctx.months.includes(m))) : plan.months;
  const start: SalaryPlan = { ...plan, months, goalCents: goal, extraCents: 0 };
  const free = ctx.months.filter((m) => stateOf(start, ctx, m) === "plan");
  const before = askedOf(plan, ctx);
  const none = (problem: string): Rebalance => ({ plan, changes: [], problem });
  if (!free.length) return none("Tous les mois sont payés, verrouillés ou changés à la main : libère au moins un mois.");
  const net = (p: SalaryPlan) => sum(wantedPay(p, ctx).rows, (r) => netFor(p.mode, r));
  const fixed = net({ ...start, monthlyCents: 0 });
  if (fixed > goal) return none("Les mois que tu gardes dépassent déjà ton objectif.");
  let next: SalaryPlan;
  if (isNet(plan.mode)) {
    const need = goal - fixed;
    const each = Math.floor(need / free.length);
    next = { ...start, monthlyCents: each, extraCents: need - each * free.length };
  } else next = { ...start, mode: plan.mode === "auto" ? "brut" : plan.mode, monthlyCents: solveCents((c) => net({ ...start, mode: plan.mode === "auto" ? "brut" : plan.mode, monthlyCents: c }), goal, 50_000_000) };
  const after = askedOf(next, ctx);
  return { plan: next, changes: ctx.months.flatMap((month, i) => (after[i] !== before[i] ? [{ month, before: before[i] ?? 0, after: after[i] ?? 0 }] : [])), problem: null };
}

/** Le dividende (brut) à prendre dans un mois pour atteindre l'objectif, impôt compris ; 0 = déjà atteint. */
export function dividendForGoal(plan: SalaryPlan, ctx: PayContext, month: string, goal: number): number {
  const net = (c: number) => sum(wantedPay({ ...plan, dividends: { ...plan.dividends, [month]: c } }, ctx).rows, (r) => netFor(plan.mode, r));
  return net(0) >= goal ? 0 : solveCents(net, goal, 100_000_000);
}

/** Verrouiller un mois garde son montant du moment. */
export function toggleLock(plan: SalaryPlan, ctx: PayContext, month: string): SalaryPlan {
  if (plan.locked.includes(month)) return { ...plan, locked: plan.locked.filter((m) => m !== month) };
  const now = askedOf(plan, ctx)[ctx.months.indexOf(month)];
  return { ...plan, locked: [...plan.locked, month].sort(), months: now === null || now === undefined ? plan.months : { ...plan.months, [month]: now } };
}
/** Écrit un montant dans plusieurs mois ; null = revenir au plan. Jamais dans un mois payé, passé ou verrouillé. */
export function setMonths(plan: SalaryPlan, ctx: PayContext, list: string[], cents: number | null): SalaryPlan {
  const months = { ...plan.months };
  for (const m of list) {
    if (["verse", "non-verse", "verrouille"].includes(stateOf(plan, ctx, m))) continue;
    if (cents === null) delete months[m];
    else months[m] = cents;
  }
  return { ...plan, months };
}

/* ── Résumés pour l'écran, l'export et le rapport ─────────── */

export interface PaySummary {
  months: number;
  grossCents: number;
  depositCents: number;
  salaryNetCents: number;
  dividendCents: number;
  netCents: number;
  employerCents: number;
  companyTaxCents: number;
  cashCents: number;
  costCents: number;
}
export const summarize = (rows: PayRow[]): PaySummary => ({
  months: rows.length,
  grossCents: sum(rows, (r) => r.line.grossCents),
  depositCents: sum(rows, (r) => r.depositCents),
  salaryNetCents: sum(rows, (r) => r.salaryNetCents),
  dividendCents: sum(rows, (r) => r.dividendCents),
  netCents: sum(rows, (r) => r.netCents),
  employerCents: sum(rows, (r) => r.line.employer.totalCents),
  companyTaxCents: sum(rows, (r) => r.companyTaxCents),
  cashCents: sum(rows, (r) => r.cashCents),
  costCents: sum(rows, (r) => r.costCents)
});

/** Où va chaque dollar dépensé par l'académie ; les parts font toujours le total. */
export function moneySplit(e: PayEvaluation): { key: string; label: string; cents: number }[] {
  const y = (f: (x: AnnualTax) => number) => sum(e.years, (x) => f(x.tax));
  const s = summarize(e.rows);
  const parts = [
    { key: "net", label: "Dans tes poches", cents: s.netCents },
    { key: "quebec", label: "Impôt du Québec", cents: y((t) => t.quebecCents) },
    { key: "federal", label: "Impôt fédéral", cents: y((t) => t.federalCents) },
    { key: "rrq", label: "Régime de rentes (RRQ)", cents: y((t) => t.rrqCents + t.rrq2Cents) },
    { key: "rqap", label: "Assurance parentale (RQAP)", cents: y((t) => t.rqapCents) },
    { key: "ae", label: "Assurance-emploi", cents: y((t) => t.eiCents) },
    { key: "sante", label: "Santé, sur tes dividendes", cents: y((t) => t.healthCents) },
    { key: "employeur", label: "Charges payées par l'académie", cents: s.employerCents },
    { key: "compagnie", label: "Impôt de la compagnie", cents: s.companyTaxCents }
  ];
  // L'impôt de ses autres revenus n'est pas dans cette paie : l'écart se retire des impôts.
  const gap = s.costCents - sum(parts, (x) => x.cents);
  return parts.map((x) => (x.key === "quebec" ? { ...x, cents: x.cents + gap } : x)).filter((x) => x.cents > 0);
}

export type Step = "mois" | "trimestre" | "annee";
export interface PayBar extends PaySummary {
  key: string;
  label: string;
  rows: PayRow[];
}
const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "short", year: "numeric", timeZone: "UTC" });
export function groupRows(rows: PayRow[], step: Step): PayBar[] {
  const out = new Map<string, { label: string; rows: PayRow[] }>();
  for (const x of rows) {
    const quarter = Math.floor((Number(x.month.slice(5)) - 1) / 3) + 1;
    const [key, label] = step === "mois" ? [x.month, monthLabel(x.month)] : step === "trimestre" ? [`${x.year}-${quarter}`, `${["Janv. à mars", "Avril à juin", "Juill. à sept.", "Oct. à déc."][quarter - 1]} ${x.year}`] : [String(x.year), String(x.year)];
    out.set(key, { label, rows: [...(out.get(key)?.rows ?? []), x] });
  }
  return [...out].map(([key, g]) => ({ key, ...g, ...summarize(g.rows) }));
}

/** Le jour (mois) où l'objectif est atteint ; null = pas dans ce plan. */
export function reachedOn(rows: PayRow[], mode: PayMode, goal: number): string | null {
  let total = 0;
  for (const x of rows) if ((total += netFor(mode, x)) >= goal) return x.month;
  return null;
}

/** Une année civile, prête à lire : reçu, impôts un par un, net. Les parts font toujours le total. */
export interface YearSheet {
  year: number;
  estimated: boolean;
  /** Mois où une paie ou un dividende tombe. */
  paidMonths: number;
  first: string | null;
  last: string | null;
  grossCents: number;
  dividendCents: number;
  receivedCents: number;
  federalCents: number;
  quebecCents: number;
  rrqCents: number;
  rqapCents: number;
  eiCents: number;
  healthCents: number;
  taxCents: number;
  netCents: number;
  balanceCents: number;
  costCents: number;
}
export function yearSheets(e: PayEvaluation): YearSheet[] {
  return e.years.map((y) => {
    const rows = e.rows.filter((r) => r.year === y.year);
    const paid = rows.filter((r) => r.line.grossCents + r.dividendCents > 0);
    const received = y.grossCents + y.dividendCents;
    const t = y.tax;
    const taxCents = received - y.netCents;
    // L'impôt de ses autres revenus n'est pas dans cette fiche : il se retire de l'impôt du Québec.
    const quebecCents = taxCents - t.federalCents - t.rrqCents - t.rrq2Cents - t.rqapCents - t.eiCents - t.healthCents;
    return { year: y.year, estimated: y.estimated, paidMonths: paid.length, first: paid[0]?.month ?? null, last: paid.at(-1)?.month ?? null, grossCents: y.grossCents, dividendCents: y.dividendCents, receivedCents: received, federalCents: t.federalCents, quebecCents, rrqCents: t.rrqCents + t.rrq2Cents, rqapCents: t.rqapCents, eiCents: t.eiCents, healthCents: t.healthCents, taxCents, netCents: y.netCents, balanceCents: y.balanceCents, costCents: sum(rows, (r) => r.costCents) };
  });
}

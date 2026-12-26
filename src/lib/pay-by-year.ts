import { askedOf, netFor, stateOf, wantedPay, yearSheets, type PayContext, type YearSheet } from "@/lib/pay-plan";
import { allocate, solveCents, sum } from "@/lib/payroll-tax";
import type { PayStore } from "@/lib/pay-store";
import { activeOf, MAX_SCENARIOS } from "@/lib/pay-store";
import type { Hypothesis, SalaryBlock, SalaryPlan } from "@/lib/salary-18";
import { computeSalary, programsOf, type SalaryInput, type SalaryView } from "@/lib/salary-season";

/** La paie de JP pour une année civile, du 1er janvier au 31 décembre (JP, 26 déc. 2026 : « une année fiscale en salaire »).
 *  Il écrit ce qu'il veut pour l'année ; le moteur de Ma paie dit ce que l'académie peut vraiment lui verser, avec les mêmes
 *  règles (3 mois après l'ouverture des ventes, terrains et coachs d'abord, jamais plus que la banque). Pur, testé. */

export type YearUnit = "net" | "brut";
export const FIRST_YEAR = 2027;
/** Les deux saisons qu'une année lance : son été, puis l'hiver qui commence à l'automne. */
export const seasonsOfYear = (year: number): [string, string] => [`Été ${year}`, `Hiver ${year}-${year + 1}`];
/** L'année en préparation et les deux suivantes. */
export const launchYears = (today: string): number[] => {
  const from = Math.max(FIRST_YEAR, Number(today.slice(0, 4)));
  return [from, from + 1, from + 2];
};
/** Nombre de saisons à lire, à partir de l'été 2027, pour couvrir une année et l'hiver qui la suit. */
export const seasonsNeeded = (year: number) => Math.max(3, (year - FIRST_YEAR) * 2 + 2);

/** Le plan assez long pour couvrir l'année et la fin de son hiver ; jamais plus court que celui de JP. */
export function coverYear(input: SalaryInput, plan: SalaryPlan, year: number): SalaryPlan {
  const end = plan.payTo ?? computeSalary({ ...input, labels: input.labels.slice(0, 3) }, plan, null).ctx.months.at(-1)!;
  const need = `${year + 1}-04`;
  return { ...plan, payTo: end >= need ? end : need };
}

/** Les projets encore en simulation, jusqu'aux deux saisons de l'année. */
export const simulationsFor = (input: SalaryInput, year: number) => {
  const own = input.labels.slice(0, (year - FIRST_YEAR) * 2 + 2);
  return input.packs.filter((p) => own.includes(p.season)).flatMap(programsOf).filter((p) => !p.counted);
};

/** Et si les programmes étaient remplis à ce taux ? `all` : les projets encore en simulation comptent aussi. */
export function yearHypothesis(input: SalaryInput, fill: number, all: boolean): Hypothesis {
  const extra = all ? input.packs.flatMap(programsOf).filter((p) => !p.counted) : [];
  return { on: true, fill, programs: Object.fromEntries(extra.map((p) => [p.id, fill])) };
}

const inYear = (year: number) => (m: string) => m.startsWith(`${year}-`);

export interface YearTarget {
  plan: SalaryPlan;
  problem: string | null;
}
/** Partage un salaire annuel, à parts égales, entre les mois de l'année qui restent libres. Un mois déjà payé ou verrouillé
 *  ne bouge jamais, et les autres années non plus. */
export function setYearPay(plan: SalaryPlan, ctx: PayContext, year: number, cents: number, unit: YearUnit): YearTarget {
  // « Le plus possible » n'a pas de montant : les autres années y restent, celle-ci prend le montant écrit.
  const base: SalaryPlan = plan.mode === "auto" ? { ...plan, mode: unit, monthlyCents: null, extraCents: 0, months: {} } : plan;
  const at: PayContext = { ...ctx, months: ctx.months.filter(inYear(year)) };
  const open = at.months.filter((m) => ["plan", "modifie"].includes(stateOf(base, at, m)));
  if (!open.length) return { plan, problem: "Aucun mois libre cette année : tout est déjà payé ou verrouillé dans Ma paie." };
  const spread = (total: number): SalaryPlan => {
    const parts = allocate(total, open.map(() => 1));
    return { ...base, months: { ...base.months, ...Object.fromEntries(open.map((m, i) => [m, parts[i]])) } };
  };
  const year$ = (p: SalaryPlan) => sum(wantedPay({ ...p, dividends: {} }, at).rows, (r) => (unit === "brut" ? r.line.grossCents : r.salaryNetCents));
  const kept = year$(spread(0));
  if (kept > cents) return { plan, problem: "Les mois déjà payés ou verrouillés dépassent ce montant." };
  const direct = kept === 0 && base.mode === unit;
  return { plan: spread(direct ? cents : solveCents((x) => year$(spread(x)), cents, 100_000_000)), problem: null };
}

export interface PayMonthRow {
  month: string;
  /** Saison dont l'argent paie ce mois ; null = rien ne paie encore. */
  season: string | null;
  wantCents: number;
  canCents: number;
}
export interface PayOfYear {
  year: number;
  /** Net après tous ses impôts, puis brut. */
  want: Record<YearUnit, number>;
  can: Record<YearUnit, number>;
  /** Ce qui manque en salaire net. */
  missingNet: number;
  months: PayMonthRow[];
  sheet: YearSheet | null;
  /** Argent en banque au 31 décembre, une fois payé. */
  bankCents: number | null;
  /** JP n'a pas écrit de montant : on montre le plus possible. */
  auto: boolean;
}
export function payOfYear(view: SalaryView, plan: SalaryPlan, year: number): PayOfYear {
  const is = inYear(year);
  const all = view.result.blocks.flatMap((b) => b.months);
  const months = Array.from({ length: 12 }, (_, i): PayMonthRow => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    const of = (rows: SalaryView["can"]["rows"]) => rows.find((r) => r.month === month)?.salaryNetCents ?? 0;
    const block = view.result.blocks.find((b) => b.season.source !== "cours" && month >= b.window.from && month <= b.window.to);
    return { month, season: block?.season.label ?? null, wantCents: of(view.want.rows), canCents: of(view.can.rows) };
  });
  const gross = (rows: SalaryView["can"]["rows"]) => sum(rows.filter((r) => is(r.month)), (r) => r.line.grossCents);
  const want = { net: sum(months, (m) => m.wantCents), brut: gross(view.want.rows) };
  const can = { net: sum(months, (m) => m.canCents), brut: gross(view.can.rows) };
  const asked = askedOf(plan, view.ctx);
  return {
    year, want, can, missingNet: Math.max(0, want.net - can.net), months,
    sheet: yearSheets(view.can).find((s) => s.year === year) ?? null,
    bankCents: all.find((m) => m.month === `${year}-12`)?.bankCents ?? null,
    auto: view.ctx.months.some((m, i) => is(m) && asked[i] === null)
  };
}

/** Le plus petit remplissage qui paie toute l'année demandée ; null = même pleins, il manque de l'argent. */
export function fillForYear(input: SalaryInput, plan: SalaryPlan, year: number, all: boolean): number | null {
  for (let pct = 50; pct <= 100; pct += 5) {
    const p = payOfYear(computeSalary(input, plan, yearHypothesis(input, pct / 100, all)), plan, year);
    if (p.want.brut <= p.can.brut) return pct / 100;
  }
  return null;
}

export interface SeasonResult {
  season: string;
  /** « lancement » = ses programmes ; « estimation » = repris d'une autre saison ; « vide » = aucun chiffre. */
  source: SalaryBlock["season"]["source"];
  from: string;
  inCents: number;
  fieldCents: number;
  coachCents: number;
  otherCents: number;
  /** Ce qu'elle laisse avant la paie de JP et avant les factures d'avant. */
  leftCents: number;
  window: { from: string; to: string };
}
/** Le résumé des deux saisons de l'année, chacune au complet, sans la paie de JP. */
export function seasonResults(view: SalaryView, year: number): SeasonResult[] {
  return seasonsOfYear(year).flatMap((label) => {
    const b = view.result.blocks.find((x) => x.season.label === label);
    if (!b) return [];
    const { source, from, inCents, fieldCents, coachCents, otherCents } = b.season;
    return [{ season: label, source, from, inCents, fieldCents, coachCents, otherCents, leftCents: inCents - fieldCents - coachCents - otherCents, window: b.window }];
  });
}

const PREFIX = "annees";
/** Range le salaire de l'année dans Ma paie sans jamais effacer un plan de JP : la première fois, une copie « Mon plan par
 *  année » devient le plan suivi ; ensuite, c'est elle qui change. */
export function storeYearPay(store: PayStore, plan: SalaryPlan, ctx: PayContext): PayStore | null {
  const active = activeOf(store);
  const rows = wantedPay(plan, ctx).rows;
  const auto = askedOf(plan, ctx).some((x) => x === null);
  const next: SalaryPlan = { ...plan, goalCents: auto ? null : sum(rows, (r) => netFor(plan.mode, r)) };
  if (active.id.startsWith(PREFIX)) return { ...store, scenarios: store.scenarios.map((s) => (s.id === active.id ? { ...s, plan: next } : s)) };
  if (store.scenarios.length >= MAX_SCENARIOS) return null;
  const id = `${PREFIX}-${store.rev}`;
  return { ...store, active: id, scenarios: [...store.scenarios, { id, name: "Mon plan par année", plan: next }] };
}

import "server-only";

import { CLUB_ID } from "@/lib/club";
import { chargeForSeason } from "@/lib/season-launch";
import { getPayrollRows, paidCentsOf } from "@/lib/coach-payroll-data";
import { getMoneyItems } from "@/lib/debts-charges-repo";
import { compareMonths, fileChecks, fileScore, hiddenTax, missingCosts, normalizeStore, position, type FileStore } from "@/lib/finance-file";
import { getFinanceOfficer } from "@/lib/finance-officer-repo";
import { SALES_TAX_RATE } from "@/lib/launch-calculator";
import { backedBySurveys } from "@/lib/program-demand";
import { getSeatSource } from "@/lib/program-demand-repo";
import { getDemandOverview } from "@/lib/return-intents-repo";
import { computeRevenueSummary } from "@/lib/revenue-calc";
import { getRevenueExpenses } from "@/lib/revenue-repo";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { breakEvenFill, computeSalary, forecastMonths, stressTests } from "@/lib/salary-season";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getDemandChoices, getLaunchView } from "@/lib/season-launch-repo";
import { AUTO_MARK, bankTrail } from "@/lib/stripe-ledger";
import { getStripeLedger } from "@/lib/stripe-ledger-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le dossier financier, côté base : rien n'est recopié, chaque chiffre vient de sa section. */

const KEY = "dossier_financier";
const db = () => getSupabaseAdminClient() as any;

export async function getFileStore(): Promise<FileStore> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeStore(data?.value);
}
async function writeStore(s: FileStore): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(s), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}
export async function confirmCheck(key: string, on: string | null): Promise<void> {
  const s = await getFileStore();
  const manual = { ...s.manual };
  if (on) manual[key] = on;
  else delete manual[key];
  await writeStore({ ...s, manual });
}
/** Fige la prévision du jour : elle ne bouge plus, même si le plan change. */
export async function freezeForecast(): Promise<void> {
  const [s, input] = await Promise.all([getFileStore(), getSalaryInput()]);
  await writeStore({ ...s, baseline: { on: input.today, months: forecastMonths(input, input.plan) } });
}

export async function getFinanceFile() {
  const [officer, input, launch, items, summary, expenses, payroll, store, seats, choices, ledger] = await Promise.all([
    getFinanceOfficer(),
    getSalaryInput(),
    getLaunchView(DEFAULT_LAUNCH_SEASON, false),
    getMoneyItems(),
    computeRevenueSummary(),
    getRevenueExpenses(),
    getPayrollRows(),
    getFileStore(),
    getDemandOverview().then(getSeatSource).catch((e) => (console.error("sondages du dossier", e), null)),
    getDemandChoices().catch(() => ({}) as Record<string, string>),
    getStripeLedger().catch((e) => (console.error("mouvements Stripe", e), null))
  ]);
  const today = officer.today;
  const plan = input.plan;
  const bank = input.bank.on ? { cents: input.bank.cents, on: input.bank.on } : null;
  const registered = officer.tax.rate > 0;
  const tax = hiddenTax(summary.months, officer.tax.threshold.firstOver, registered, today, SALES_TAX_RATE);
  // Le taux que JP a déjà dans son lancement pour les coachs (retenues de l'employeur et vacances).
  const employer = launch.data.charges.find((c) => c.id === "employeur");
  const coachTotal = payroll.reduce((s, r) => s + r.payCents, 0);
  const employerCents = employer ? (chargeForSeason(employer, launch.data.months, { ventes: 0, coachs: coachTotal, jp: 0 }) ?? 0) : 0;
  const overdue = expenses.filter((e) => e.status === "due" && String(e.due_date ?? e.expense_date).slice(0, 10) < today);
  // Ce que Stripe garde lui-même (frais, remboursements) n'est jamais sorti de la banque ; le comptant et les cartes non plus.
  const noted = expenses.filter((e) => e.status === "paid" && !e.label.endsWith(AUTO_MARK) && !/comptant|personnel|crédit/i.test(e.paid_with) && String(e.expense_date).slice(0, 10) <= today).reduce((s, e) => s + e.amount_cents, 0) + payroll.reduce((s, r) => s + paidCentsOf(r), 0);
  const pack = input.packs[0];
  const backed = seats && pack ? backedBySurveys(pack.list.map((p) => ({ id: p.id, name: p.name, location: p.inputs.location, days: p.inputs.days, format: p.inputs.format })), seats, choices) : {};
  const counted = launch.projects.filter((p) => p.included);
  const big = [...launch.money.posts].sort((a, b) => b.cents - a.cents).slice(0, 3);
  const checks = fileChecks({
    today,
    bank,
    computedCents: officer.dashboard.cashAvailableCents,
    expenseCount: expenses.length,
    missingCosts: missingCosts(expenses.map((e) => e.label)),
    tax: { registered, over: officer.tax.threshold.overThreshold, salesCents: officer.tax.threshold.last4QuartersCents },
    overdue: { count: overdue.length, cents: overdue.reduce((s, e) => s + e.amount_cents, 0) },
    debts: items.filter((x) => x.side === "entreprise").length,
    missingAmounts: launch.money.missing.filter((x) => !/Solde en banque|Réserve/.test(x)),
    unwritten: big.filter((p) => p.cents > 0 && !launch.data.deals[p.key]?.confirmedOn).length,
    reserveCents: plan.reserveCents ?? input.reserveCents,
    planned: launch.totals.signups,
    ...launch.surveyed,
    gaps: counted.filter((p) => p.gaps.length).map((p) => ({ name: p.name, what: p.gaps })),
    manual: store.manual,
    baselineOn: store.baseline?.on ?? null
  });
  const salary = computeSalary(input, plan, null);
  const next = salary.result.blocks.find((b) => b.season.source === "lancement");
  const months = next ? Math.max(1, new Set(next.season.flows.filter((f) => f.outCents > 0).map((f) => f.month)).size) : 1;
  return {
    today,
    bank,
    computedCents: officer.dashboard.cashAvailableCents,
    position: position({
      bank,
      incomingCents: officer.dashboard.parentPaymentsDueCents,
      heldCents: ledger?.heldCents ?? 0,
      billsCents: officer.dashboard.billsDueCents,
      payrollCents: officer.dashboard.payrollDueCents,
      taxCents: tax?.cents ?? 0,
      taxPayMonth: store.taxPayMonth ?? null,
      employerCents,
      debtsCents: items.filter((x) => x.side === "entreprise" && x.kind === "dette").reduce((s, x) => s + (x.balanceCents ?? 0), 0)
    }),
    taxFrom: tax?.from ?? null,
    overdue: overdue.map((e) => ({ id: e.id, label: e.label, cents: e.amount_cents, due: String(e.due_date ?? e.expense_date).slice(0, 10) })).sort((a, b) => a.due.localeCompare(b.due)),
    trail: ledger ? { ...bankTrail(ledger, noted, bank?.cents ?? 0), readAt: ledger.readAt } : null,
    checks,
    score: fileScore(checks),
    stress: stressTests(input, plan, backed),
    breakEven: breakEvenFill(input, plan),
    /** 3 mois de dépenses d'une saison : la réserve conseillée. */
    reserveAdviceCents: next ? Math.round(((next.season.fieldCents + next.season.coachCents + next.season.otherCents) / months) * 3) : null,
    compare: compareMonths(store.baseline?.months ?? forecastMonths(input, plan), summary.months.map((m) => ({ month: m.month, inCents: m.revenueCents, outCents: m.expenseCents })), today),
    baselineOn: store.baseline?.on ?? null
  };
}
export type FinanceFile = Awaited<ReturnType<typeof getFinanceFile>>;

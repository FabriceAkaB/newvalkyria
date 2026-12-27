import { estimateMortgage, homeCost, type MortgageProfile, type MortgageResult } from "@/lib/mortgage";
import { MAX_SCENARIOS, activeOf, type PayStore } from "@/lib/pay-store";
import { calculateAnnualPersonalTax, simulatePayroll, solveCents, sum, type PayProfile } from "@/lib/payroll-tax";
import type { Hypothesis, SalaryPlan } from "@/lib/salary-18";

/** La paie de JP dans le Plan maître (27 déc. 2026 : « reliée aux simulations et au montant que je veux », « en net », « combien
 *  je peux emprunter », « comment faire pour que mon dossier passe »). Aucun nouveau barème ici : les impôts viennent de
 *  payroll-tax, les prêts de mortgage. Pur, testé. */

/** D'où part JP : dans ses poches, avant ses impôts, tout ce qui sort du compte, ou la maison qu'il vise. */
export type PayGoal = "net" | "brut" | "budget" | "maison";
export const PAY_GOALS: { value: PayGoal; label: string }[] = [
  { value: "net", label: "Dans mes poches" }, { value: "brut", label: "Avant impôts" }, { value: "budget", label: "Ce qui sort du compte" }, { value: "maison", label: "La maison que je vise" }
];
/** Année des barèmes pour « une année complète à ce rythme ». */
const RULES = 2027;

export interface PayPace {
  /** Tout par mois, pour une année complète de 12 paies. */
  netCents: number;
  grossCents: number;
  taxCents: number;
  employerCents: number;
  /** Ce qui sort du compte de l'académie. */
  outCents: number;
  yearGrossCents: number;
}
const ownTax = (salary: number, dividends: number, p: PayProfile) => calculateAnnualPersonalTax(RULES, salary, dividends, p).totalCents - calculateAnnualPersonalTax(RULES, 0, 0, p).totalCents;
const employerOf = (year: number, p: PayProfile) => sum(simulatePayroll(RULES, Array.from({ length: 12 }, () => Math.round(year / 12)), p), (l) => l.employer.totalCents);

export function paceOf(yearGrossCents: number, p: PayProfile): PayPace {
  const tax = ownTax(yearGrossCents, 0, p);
  const employer = employerOf(yearGrossCents, p);
  const m = (c: number) => Math.round(c / 12);
  return { netCents: m(yearGrossCents - tax), grossCents: m(yearGrossCents), taxCents: m(tax), employerCents: m(employer), outCents: m(yearGrossCents + employer), yearGrossCents };
}
/** Le salaire brut d'une année qui donne ce montant par mois. Pour la maison, `cents` est son prix ; null = mise de fonds trop petite. */
export function yearGrossFor(goal: PayGoal, cents: number, p: PayProfile, m: MortgageProfile): number | null {
  if (goal === "brut") return cents * 12;
  if (goal === "net") return solveCents((g) => g - ownTax(g, 0, p), cents * 12);
  if (goal === "budget") return solveCents((g) => g + employerOf(g, p), cents * 12);
  const h = homeCost(m, cents);
  return h ? Math.max(0, h.neededCents - m.partnerCents) : null;
}

/** Le plan de JP avec ce qu'il vient de choisir : le reste (profil, paies versées, dates, dividendes) ne bouge pas. */
export function planWith(plan: SalaryPlan, goal: PayGoal, cents: number, m: MortgageProfile): SalaryPlan {
  const gross = goal === "maison" ? yearGrossFor(goal, cents, plan.profile, m) : null;
  return { ...plan, mode: goal === "maison" ? "brut" : goal, monthlyCents: goal === "maison" ? Math.ceil((gross ?? 0) / 12) : cents, goalCents: null, extraCents: 0, months: Object.fromEntries(Object.entries(plan.months).filter(([k]) => plan.locked.includes(k))) };
}

export interface PayWay {
  key: "salaire" | "moitie" | "dividende";
  label: string;
  salaryCents: number;
  dividendCents: number;
  companyTaxCents: number;
  employerCents: number;
  taxCents: number;
  netCents: number;
  /** Salaire seulement : le REER et la rente du Québec se bâtissent avec lui. */
  rrspCents: number;
}
/** Le même argent sorti de l'académie, en salaire, moitié-moitié ou en dividendes : ce qui reste vraiment à JP. Un dividende se
 *  paie avec un profit déjà imposé. */
export function payWays(budgetCents: number, companyTax: number, p: PayProfile): PayWay[] {
  return ([["salaire", "Tout en salaire", 1], ["moitie", "Moitié-moitié", 0.5], ["dividende", "Tout en dividendes", 0]] as const).map(([key, label, part]) => {
    const forSalary = Math.round(budgetCents * part);
    const salaryCents = forSalary ? solveCents((g) => g + employerOf(g, p), forSalary) : 0;
    const profit = budgetCents - forSalary;
    const companyTaxCents = Math.round(profit * companyTax);
    const dividendCents = profit - companyTaxCents;
    const taxCents = ownTax(salaryCents, dividendCents, p);
    return { key, label, salaryCents, dividendCents, companyTaxCents, employerCents: forSalary - salaryCents, taxCents, netCents: salaryCents + dividendCents - taxCents, rrspCents: Math.round(salaryCents * 0.18) };
  });
}

/** Différents salaires nets par mois, et la maison que chacun permet après une année complète. */
export function payLadder(nets: number[], p: PayProfile, m: MortgageProfile): { pace: PayPace; home: MortgageResult | null }[] {
  return [...new Set(nets)].filter((n) => n > 0).sort((a, b) => a - b).map((net) => {
    const pace = paceOf(yearGrossFor("net", net, p, m)!, p);
    return { pace, home: estimateMortgage(m, pace.yearGrossCents) };
  });
}

/* ── Le dossier de prêt ────────────────────────────────────── */

export type FileState = "fait" | "a-faire" | "bloque";
export interface FileStep {
  key: string;
  title: string;
  why: string;
  state: FileState;
  /** JP peut la cocher lui-même ; sinon le site la calcule. */
  manual: boolean;
  source: "SCHL" | "gouvernement" | "conseil";
  link?: { href: string; label: string };
}
export function loanSteps(i: { mortgage: MortgageProfile; done: Record<string, string>; paidMonths: number; firstPayYear: number | null; oldTax: boolean }): FileStep[] {
  const m = i.mortgage;
  const years = i.firstPayYear ? [i.firstPayYear - 1, i.firstPayYear, i.firstPayYear + 1].filter((y) => m.declared[String(y)]) : [];
  const auto = (ok: boolean, blocked = false): FileState => (ok ? "fait" : blocked ? "bloque" : "a-faire");
  const tick = (key: string): FileState => (i.done[key] ? "fait" : "a-faire");
  const steps: FileStep[] = [
    { key: "taxes", title: "Régler la TPS et la TVQ de 2026", why: "Un prêteur peut demander tes déclarations de taxes. Une dette au gouvernement peut faire refuser un dossier : règle-la en premier.", state: i.oldTax ? (i.done.taxes ? "fait" : "bloque") : "fait", manual: i.oldTax, source: "SCHL", link: { href: "#taxes", label: "Voir les taxes" } },
    { key: "paie", title: "Te payer un salaire régulier, avec un talon chaque mois", why: "C'est le revenu le plus facile à prouver : talons de paie, T4 et relevé 1. Un virement sans talon se prouve mal.", state: auto(i.paidMonths > 0), manual: false, source: "conseil", link: { href: "/admin/lancement/salaire", label: "Noter une paie versée" } },
    { key: "avis", title: "Avoir deux avis de cotisation", why: "Pour un travailleur autonome, on demande les avis des deux dernières années. Écris tes revenus déclarés dans Ma paie, Hypothèque.", state: auto(years.length >= 2), manual: false, source: "gouvernement", link: { href: "/admin/lancement/salaire", label: "Écrire mes revenus déclarés" } },
    { key: "etats", title: "Faire préparer les états financiers de l'académie", why: "La SCHL accepte des états vérifiés ou avec examen, les avis, les relevés bancaires et les statuts de la compagnie comme preuves.", state: tick("etats"), manual: true, source: "SCHL" },
    { key: "comptes", title: "Séparer ton compte personnel de celui de l'académie", why: "Tes relevés doivent montrer ta paie qui entre, pas des virements mêlés. L'argent de l'académie n'est pas ta mise de fonds.", state: tick("comptes"), manual: true, source: "conseil" },
    { key: "credit", title: "Vérifier ton dossier de crédit", why: "Il faut au moins 600 pour l'assurance de la SCHL. Vise 680 ou plus : certains assureurs le demandent. Corrige les erreurs avant de magasiner.", state: tick("credit"), manual: true, source: "SCHL" },
    { key: "dettes", title: "Écrire tes dettes par mois", why: "Auto, cartes et prêts réduisent directement ta maison. Sans ce chiffre, le montant affiché est trop haut.", state: auto(m.debtsCents !== null), manual: false, source: "SCHL" },
    { key: "mise", title: "Prévoir ta mise de fonds et ses preuves", why: "Au moins 5 % des premiers 500 000 $, puis 10 %. Tes épargnes, ou un don d'un proche sans remboursement. Garde les relevés.", state: auto(m.downCents !== null), manual: false, source: "SCHL" },
    { key: "celiapp", title: "Ouvrir un CELIAPP", why: "8 000 $ par année, 40 000 $ en tout, déductibles d'impôt, si c'est ta première maison. L'espace commence seulement quand le compte est ouvert.", state: tick("celiapp"), manual: true, source: "gouvernement" },
    { key: "courtier", title: "Parler à un courtier hypothécaire", why: "Moins de 24 mois en affaires : la SCHL recommande 24 mois, avec des exceptions (réserves, revenus prévisibles, bon crédit). Demande aussi comment ta banque compte tes dividendes.", state: tick("courtier"), manual: true, source: "SCHL" }
  ];
  const rank: Record<FileState, number> = { bloque: 0, "a-faire": 1, fait: 2 };
  return steps.map((x, k) => ({ x, k })).sort((a, b) => rank[a.x.state] - rank[b.x.state] || a.k - b.k).map(({ x }) => x);
}

/* ── Garder le choix ───────────────────────────────────────── */

export const MASTER_ID = "plan-maitre";
/** Range le choix dans Ma paie, dans son propre scénario : les autres plans de JP ne changent jamais. null = plus de place. */
export function storeMasterPay(store: PayStore, plan: SalaryPlan, hypothesis: Hypothesis, mortgage: MortgageProfile): PayStore | null {
  const scenario = { id: MASTER_ID, name: "Mon plan maître", plan: { ...plan, hypo: hypothesis } };
  const has = store.scenarios.some((s) => s.id === MASTER_ID);
  if (!has && store.scenarios.length >= MAX_SCENARIOS) return null;
  return { ...store, active: MASTER_ID, mortgage, scenarios: has ? store.scenarios.map((s) => (s.id === MASTER_ID ? scenario : s)) : [...store.scenarios, scenario] };
}
/** Ce que JP a déjà écrit dans Ma paie, pour ouvrir l'écran dessus. */
export function savedGoal(store: PayStore): { goal: PayGoal; cents: number } | null {
  const p = activeOf(store).plan;
  return p.mode === "auto" || p.monthlyCents === null ? null : { goal: p.mode === "paie" ? "net" : p.mode, cents: p.monthlyCents };
}

import { parametersFor, type DividendKind, type TaxParameters } from "@/lib/tax-parameters";

/** Paie et impôt d'un résident du Québec, en cents. Deux nets, jamais mêlés :
 *  - le net déposé : le salaire moins les retenues du mois, comme sur un talon de paie (chaque mois annualisé) ;
 *  - le net après impôt final : ce qui reste une fois la déclaration de l'année faite.
 *  Pur, testé. Une projection, jamais une paie officielle. */

export interface PayProfile {
  /** Assurance-emploi : non pour un actionnaire qui contrôle plus de 40 % des votes. */
  insurable: boolean;
  dividendKind: DividendKind;
  /** Autres revenus imposables de JP dans l'année (hors New Valkyria), et ses déductions. */
  otherIncomeCents: number;
  deductionsCents: number;
  /** Prime de la CNESST par dollar de salaire ; 0 = un dirigeant qui n'a pas pris la protection personnelle. */
  cnesstRate: number;
}
export const DEFAULT_PROFILE: PayProfile = { insurable: false, dividendKind: "ordinaire", otherIncomeCents: 0, deductionsCents: 0, cnesstRate: 0 };

const PERIODS = 12;
const r = Math.round;
export const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0);
const tiered = (brackets: { from: number; rate: number }[], x: number) => brackets.reduce((s, b, i) => s + Math.max(0, Math.min(x, brackets[i + 1]?.from ?? Infinity) - b.from) * b.rate, 0);
/** Comme les tables de l'ARC : le taux de la tranche moins une constante arrondie au dollar. */
const tabled = (brackets: { from: number; rate: number }[], x: number) => {
  const i = brackets.reduce((k, b, j) => (x >= b.from ? j : k), 0);
  const constant = brackets.slice(1, i + 1).reduce((s, b, j) => s + b.from * (b.rate - brackets[j].rate), 0);
  return Math.max(0, x * brackets[i].rate - r(constant / 100) * 100);
};
const federalBasic = (p: TaxParameters, income: number) => {
  const b = p.federal.basic;
  return income <= b.from ? b.max : income >= b.to ? b.min : r(b.max - ((income - b.from) * (b.max - b.min)) / (b.to - b.from));
};

export interface Ytd {
  gross: number;
  rrq: number;
  rrq2: number;
  rqap: number;
  ei: number;
}
export const NO_YTD: Ytd = { gross: 0, rrq: 0, rrq2: 0, rqap: 0, ei: 0 };

export interface PayLine {
  grossCents: number;
  federalCents: number;
  quebecCents: number;
  rrqCents: number;
  rrq2Cents: number;
  rqapCents: number;
  eiCents: number;
  /** Déposé dans le compte de JP. */
  depositCents: number;
  employer: EmployerCost;
}
export interface EmployerCost {
  rrqCents: number;
  rqapCents: number;
  eiCents: number;
  healthCents: number;
  standardsCents: number;
  cnesstCents: number;
  totalCents: number;
}

/** Une paie d'un mois, avec ce qui a déjà été versé dans l'année (plafonds compris). */
export function monthlyPay(p: TaxParameters, gross: number, ytd: Ytd, profile: PayProfile): PayLine {
  const q = p.rrq;
  const maxRrq = r((q.max - q.exemption) * q.rate);
  const maxRrq2 = r((q.secondMax - q.max) * q.secondRate);
  const room = (cap: number, before: number) => Math.max(0, Math.min(cap, before + gross) - Math.min(cap, before));
  const rrq = Math.min(Math.max(0, maxRrq - ytd.rrq), Math.max(0, r((gross - Math.floor(q.exemption / PERIODS)) * q.rate)));
  const rrq2 = Math.min(Math.max(0, maxRrq2 - ytd.rrq2), r(Math.max(0, ytd.gross + gross - Math.max(ytd.gross, q.max)) * q.secondRate));
  const maxRqap = r(p.rqap.max * p.rqap.employee);
  const rqap = Math.min(maxRqap - Math.min(maxRqap, ytd.rqap), r(gross * p.rqap.employee));
  const maxEi = r(p.ei.max * p.ei.employee);
  const ei = profile.insurable ? Math.min(maxEi - Math.min(maxEi, ytd.ei), r(gross * p.ei.employee)) : 0;

  // T4127, option 1 : le mois est ramené à l'année ; un plafond atteint compte au complet dans les crédits.
  const extra = r((rrq * q.extraRate) / q.rate) + rrq2;
  const perYear = (now: number, before: number, max: number) => (now + before >= max ? max : Math.min(max, now * PERIODS));
  const incomeF = Math.max(0, PERIODS * (gross - extra));
  const credits = federalBasic(p, incomeF) + perYear(rrq, ytd.rrq, maxRrq) * (q.baseRate / q.rate) + perYear(rqap, ytd.rqap, maxRqap) + (profile.insurable ? perYear(ei, ytd.ei, maxEi) : 0) + Math.min(p.federal.employmentAmount, gross * PERIODS);
  const federal = r((Math.max(0, tabled(p.federal.brackets, incomeF) - credits * p.federal.creditRate) * (1 - p.federal.abatement)) / PERIODS);
  const incomeQ = Math.max(0, PERIODS * (gross - extra - Math.floor(Math.min(p.quebec.worker.max / PERIODS, gross * p.quebec.worker.rate))));
  const quebec = r(Math.max(0, tiered(p.quebec.brackets, incomeQ) - p.quebec.basic * p.quebec.creditRate) / PERIODS);

  const employer = {
    rrqCents: rrq + rrq2,
    rqapCents: r((rqap * p.rqap.employer) / p.rqap.employee),
    eiCents: profile.insurable ? r(room(p.ei.max, ytd.gross) * p.ei.employer) : 0,
    healthCents: r(gross * p.employer.health),
    standardsCents: r(room(p.employer.standards.max, ytd.gross) * p.employer.standards.rate),
    cnesstCents: r(room(p.rqap.max, ytd.gross) * profile.cnesstRate),
    totalCents: 0
  };
  employer.totalCents = employer.rrqCents + employer.rqapCents + employer.eiCents + employer.healthCents + employer.standardsCents + employer.cnesstCents;
  return { grossCents: gross, federalCents: federal, quebecCents: quebec, rrqCents: rrq, rrq2Cents: rrq2, rqapCents: rqap, eiCents: ei, depositCents: gross - federal - quebec - rrq - rrq2 - rqap - ei, employer };
}
export const addYtd = (y: Ytd, x: PayLine): Ytd => ({ gross: y.gross + x.grossCents, rrq: y.rrq + x.rrqCents, rrq2: y.rrq2 + x.rrq2Cents, rqap: y.rqap + x.rqapCents, ei: y.ei + x.eiCents });

/** Une année de paies, mois après mois. */
export function simulatePayroll(year: number, grosses: number[], profile: PayProfile): PayLine[] {
  const { p } = parametersFor(year);
  let ytd = NO_YTD;
  return grosses.map((g) => {
    const x = monthlyPay(p, g, ytd, profile);
    ytd = addYtd(ytd, x);
    return x;
  });
}

export interface AnnualTax {
  federalCents: number;
  quebecCents: number;
  rrqCents: number;
  rrq2Cents: number;
  rqapCents: number;
  eiCents: number;
  /** Fonds des services de santé payé par JP sur ses dividendes et autres revenus. */
  healthCents: number;
  totalCents: number;
}

/** L'impôt et les cotisations de l'année au complet, dividendes compris. */
export function calculateAnnualPersonalTax(year: number, salary: number, dividends: number, profile: PayProfile): AnnualTax {
  const { p } = parametersFor(year);
  const q = p.rrq;
  const pensionable = Math.max(0, Math.min(salary, q.max) - q.exemption);
  const rrq = pensionable * q.rate;
  const rrq2 = Math.max(0, Math.min(salary, q.secondMax) - q.max) * q.secondRate;
  const rqap = Math.min(salary, p.rqap.max) * p.rqap.employee;
  const ei = profile.insurable ? Math.min(salary, p.ei.max) * p.ei.employee : 0;
  const extra = pensionable * q.extraRate + rrq2;
  const d = p.dividends[profile.dividendKind];
  const income = Math.max(0, salary + profile.otherIncomeCents + dividends * (1 + d.grossUp) - extra - profile.deductionsCents);
  const credits = federalBasic(p, income) + pensionable * q.baseRate + rqap + ei + Math.min(p.federal.employmentAmount, salary);
  const federal = Math.max(0, tiered(p.federal.brackets, income) - credits * p.federal.creditRate - dividends * d.grossUp * d.federalOfGrossUp) * (1 - p.federal.abatement);
  const incomeQ = Math.max(0, income - Math.min(p.quebec.worker.max, salary * p.quebec.worker.rate));
  const quebec = Math.max(0, tiered(p.quebec.brackets, incomeQ) - p.quebec.basic * p.quebec.creditRate - dividends * (1 + d.grossUp) * d.quebec);
  const h = p.quebec.health;
  const other = dividends + profile.otherIncomeCents;
  const health = other <= h.first ? 0 : other <= h.second ? Math.min(h.firstMax, (other - h.first) * h.rate) : Math.min(h.max, h.firstMax + (other - h.second) * h.rate);
  // Un seul arrondi, sur le total : les parties retombent toujours dessus.
  const total = r(federal + quebec + rrq + rrq2 + rqap + ei + health);
  const parts = { federalCents: r(federal), rrqCents: r(rrq), rrq2Cents: r(rrq2), rqapCents: r(rqap), eiCents: r(ei), healthCents: r(health) };
  return { ...parts, quebecCents: total - parts.federalCents - parts.rrqCents - parts.rrq2Cents - parts.rqapCents - parts.eiCents - parts.healthCents, totalCents: total };
}

/** Ce qui sort de la compagnie pour un salaire et un dividende. `companyTax` null = pas encore confirmé, donc pas compté. */
export function simulateCorporateCost(grossCents: number, employerCents: number, dividendCents: number, companyTax: number | null): { cashCents: number; companyTaxCents: number; totalCents: number } {
  const companyTaxCents = companyTax ? r(dividendCents / (1 - companyTax)) - dividendCents : 0;
  const cashCents = grossCents + employerCents + dividendCents;
  return { cashCents, companyTaxCents, totalCents: cashCents + companyTaxCents };
}

/** Le plus petit nombre entier de cents où `f` atteint `target` ; `f` ne baisse jamais. */
export function solveCents(f: (x: number) => number, target: number, max = 1_000_000_000): number {
  if (target <= 0) return 0;
  let [lo, hi] = [0, max];
  if (f(hi) < target) return hi;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (f(mid) >= target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Partage un total entier au prorata, sans perdre un cent. */
export function allocate(total: number, weights: number[]): number[] {
  const all = sum(weights, (w) => w);
  if (!all) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / all);
  const out = raw.map(Math.floor);
  let left = total - sum(out, (x) => x);
  const order = raw.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest || b.i - a.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length) {
    out[order[k].i]++;
    left--;
  }
  return out;
}

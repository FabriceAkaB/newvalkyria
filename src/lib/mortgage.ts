import { addMonths } from "@/lib/launch-cash";

/** Capacité hypothécaire (cahier de JP, 25 déc. 2026) : une estimation à partir de règles qu'il peut changer. Jamais une
 *  préapprobation, et jamais un revenu prévu présenté comme un revenu gagné. Pur, testé. */

export interface MortgageProfile {
  /** Taux de l'hypothèque offert, ex. 0,045 ; null = pas encore connu, donc aucun calcul. */
  rate: number | null;
  years: number;
  downCents: number | null;
  /** Par mois. */
  taxesCents: number | null;
  heatingCents: number | null;
  condoCents: number;
  debtsCents: number | null;
  /** Revenu brut par année d'un coemprunteur. */
  partnerCents: number;
  /** Règles du prêteur. */
  gds: number;
  tds: number;
  floorRate: number;
  addRate: number;
  /** Part de la maison que le prêteur finance au plus. */
  ltv: number;
  /** Nombre de mois de paie que la banque exige ; null = règle inconnue. */
  bankMonths: number | null;
  lender: string;
  countDividends: boolean;
}
export const DEFAULT_MORTGAGE: MortgageProfile = { rate: null, years: 25, downCents: null, taxesCents: null, heatingCents: null, condoCents: 0, debtsCents: null, partnerCents: 0, gds: 0.39, tds: 0.44, floorRate: 0.0525, addRate: 0.02, ltv: 0.8, bankMonths: null, lender: "", countDividends: false };

export function normalizeMortgage(raw: any): MortgageProfile {
  const r = raw && typeof raw === "object" ? raw : {};
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  const maybe = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
  const cents = (v: unknown) => {
    const x = maybe(v, 0, 10_000_000_000);
    return x === null ? null : Math.round(x);
  };
  const D = DEFAULT_MORTGAGE;
  return { rate: maybe(r.rate, 0, 0.25), years: Math.round(num(r.years, 5, 40, D.years)), downCents: cents(r.downCents), taxesCents: cents(r.taxesCents), heatingCents: cents(r.heatingCents), condoCents: cents(r.condoCents) ?? 0, debtsCents: cents(r.debtsCents), partnerCents: cents(r.partnerCents) ?? 0, gds: num(r.gds, 0.1, 0.6, D.gds), tds: num(r.tds, 0.1, 0.7, D.tds), floorRate: num(r.floorRate, 0, 0.2, D.floorRate), addRate: num(r.addRate, 0, 0.1, D.addRate), ltv: num(r.ltv, 0.1, 0.95, D.ltv), bankMonths: maybe(r.bankMonths, 1, 60) === null ? null : Math.round(r.bankMonths), lender: typeof r.lender === "string" ? r.lender.slice(0, 80) : "", countDividends: r.countDividends === true };
}

/** Taux d'un mois au Canada : un taux affiché se compose deux fois par année. */
export const monthlyRate = (rate: number) => (1 + rate / 2) ** (1 / 6) - 1;
export function principalFor(payment: number, rate: number, months: number): number {
  const i = monthlyRate(rate);
  return i === 0 ? payment * months : (payment * (1 - (1 + i) ** -months)) / i;
}
export function paymentFor(principal: number, rate: number, months: number): number {
  const i = monthlyRate(rate);
  return i === 0 ? principal / months : (principal * i) / (1 - (1 + i) ** -months);
}

export interface MortgageResult {
  stressRate: number;
  /** Paiement que les règles permettent, au taux de test. */
  maxPaymentCents: number;
  loanCents: number;
  homeCents: number;
  /** Paiement réel au taux offert. */
  paymentCents: number;
  /** Ce qui limite : le revenu ou la mise de fonds. */
  limit: "revenu" | "mise" | "rien";
}
/** `incomeCents` : revenu admissible d'une année. null = il manque le taux. */
export function estimateMortgage(m: MortgageProfile, incomeCents: number): MortgageResult | null {
  if (m.rate === null) return null;
  const month = (incomeCents + m.partnerCents) / 12;
  const home = (m.taxesCents ?? 0) + (m.heatingCents ?? 0) + m.condoCents / 2;
  const maxPayment = Math.max(0, Math.min(m.gds * month - home, m.tds * month - home - (m.debtsCents ?? 0)));
  const stressRate = Math.max(m.floorRate, m.rate + m.addRate);
  const byIncome = principalFor(maxPayment, stressRate, m.years * 12);
  const down = m.downCents ?? 0;
  const byDown = (down * m.ltv) / (1 - m.ltv);
  const loan = Math.floor(Math.min(byIncome, byDown) / 100) * 100;
  return { stressRate, maxPaymentCents: Math.round(maxPayment), loanCents: loan, homeCents: loan ? loan + down : 0, paymentCents: Math.round(paymentFor(loan, m.rate, m.years * 12)), limit: !loan ? "rien" : byDown < byIncome ? "mise" : "revenu" };
}
/** Ce que JP n'a pas encore écrit. */
export const mortgageGaps = (m: MortgageProfile): string[] => [m.rate === null && "le taux d'intérêt", m.downCents === null && "ta mise de fonds", m.taxesCents === null && "les taxes de la maison", m.heatingCents === null && "le chauffage", m.debtsCents === null && "tes dettes par mois"].filter((x): x is string => Boolean(x));

/** Le délai prudent de JP : deux fois ce que la banque exige. null = règle inconnue. */
export const safeMonths = (m: MortgageProfile): number | null => (m.bankMonths === null ? null : m.bankMonths * 2);

export const HORIZONS = [4, 6, 12, 18, 24, 48];
export interface HorizonRow {
  months: number;
  month: string;
  /** Revenu d'une année au rythme des derniers mois (12 au plus) ; null = le plan ne va pas jusque-là. */
  incomeCents: number | null;
  result: MortgageResult | null;
  enough: boolean | null;
}
/** Après 4, 6, 12… mois de paie : le revenu montré et la maison possible. `pays` : chaque mois du plan, dans l'ordre. */
export function mortgageHorizons(m: MortgageProfile, pays: { month: string; grossCents: number; dividendCents: number }[]): HorizonRow[] {
  const start = pays.findIndex((p) => p.grossCents > 0);
  if (start < 0) return [];
  const list = pays.slice(start);
  const need = safeMonths(m);
  return HORIZONS.map((months) => {
    const month = addMonths(list[0].month, months);
    if (list.length < months) return { months, month, incomeCents: null, result: null, enough: null };
    const last = list.slice(Math.max(0, months - 12), months);
    const incomeCents = Math.round((last.reduce((s, p) => s + p.grossCents + (m.countDividends ? p.dividendCents : 0), 0) / last.length) * 12);
    return { months, month, incomeCents, result: estimateMortgage(m, incomeCents), enough: need === null ? null : months >= need };
  });
}

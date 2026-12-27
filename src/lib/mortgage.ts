import { addMonths } from "@/lib/launch-cash";

/** Capacité hypothécaire (cahier de JP, 25 déc. 2026) : une estimation à partir de règles qu'il peut changer. Jamais une
 *  préapprobation, et jamais un revenu prévu présenté comme un revenu gagné. Pur, testé. */

export interface MortgageProfile {
  /** Taux de l'hypothèque, ex. 0,0485. */
  rate: number;
  years: number;
  /** null = la mise de fonds minimale permise par la loi. */
  downCents: number | null;
  /** Taxes municipales et scolaires, en part du prix par année. */
  taxRate: number;
  /** Par mois. */
  heatingCents: number;
  condoCents: number;
  debtsCents: number | null;
  /** Revenu brut par année d'un coemprunteur. */
  partnerCents: number;
  /** Première maison ou maison neuve : 30 ans permis même avec une petite mise de fonds. */
  firstHome: boolean;
  /** Revenu déjà déclaré avant le plan (ligne 15000), par année civile. */
  declared: Record<string, number>;
  /** Règles du prêteur. */
  gds: number;
  tds: number;
  floorRate: number;
  addRate: number;
  /** Nombre de mois de paie que la banque exige ; null = règle inconnue. */
  bankMonths: number | null;
  lender: string;
  countDividends: boolean;
  /** Étapes du dossier de prêt que JP a cochées, avec la date. */
  file: Record<string, string>;
}
/** Règles lues le 25 déc. 2026, relues le 27. Ce qui est marqué « hypothèse » n'est pas une règle : JP le change. */
export const MORTGAGE_SOURCES = [
  { label: "SCHL, Achat : ABD 39 %, ATD 44 %, mise de fonds, primes, taux de test", url: "https://www.cmhc-schl.gc.ca/en/professionals/project-funding-and-mortgage-financing/mortgage-loan-insurance/mortgage-loan-insurance-homeownership-programs/cmhc-purchase" },
  { label: "SCHL, Travailleurs autonomes et compagnies : 24 mois recommandés", url: "https://www.cmhc-schl.gc.ca/fr/professionnels/financement-de-projets-et-financement-hypothecaire/assurance-pret-hypothecaire/aph-po-et-petits-immeubles-locatifs/schl-travailleurs-autonomes" },
  { label: "BSIF : taux de test sans assurance prêt", url: "https://www.osfi-bsif.gc.ca/en/supervision/financial-institutions/banks/minimum-qualifying-rate-uninsured-mortgages" },
  { label: "Banque Nationale : moyenne de deux ans", url: "https://www.nbc.ca/fr/entreprises/conseils/article/pret-hypothecaire-travailleurs-autonomes.html" }
];
export const DEFAULT_MORTGAGE: MortgageProfile = { rate: 0.0485, years: 25, downCents: null, taxRate: 0.01, heatingCents: 12_500, condoCents: 0, debtsCents: null, partnerCents: 0, firstHome: false, declared: {}, gds: 0.39, tds: 0.44, floorRate: 0.0525, addRate: 0.02, bankMonths: null, lender: "", countDividends: true, file: {} };
export const RATE_NOTE = "4,85 % : taux fixe 5 ans sans assurance vu en ligne le 16 décembre 2026. Mets celui de ta banque.";

export function normalizeMortgage(raw: any): MortgageProfile {
  const r = raw && typeof raw === "object" ? raw : {};
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  const cents = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10_000_000_000 ? Math.round(v) : null);
  const D = DEFAULT_MORTGAGE;
  // Le premier profil (25 déc. 2026) n'avait ni taxes en % ni revenus déclarés : ses cases vides prennent les hypothèses.
  const first = r.taxRate === undefined;
  return {
    rate: num(r.rate, 0, 0.25, D.rate),
    years: Math.round(num(r.years, 5, 40, D.years)),
    downCents: cents(r.downCents),
    taxRate: num(r.taxRate, 0, 0.05, D.taxRate),
    heatingCents: cents(r.heatingCents) ?? D.heatingCents,
    condoCents: cents(r.condoCents) ?? 0,
    debtsCents: cents(r.debtsCents),
    partnerCents: cents(r.partnerCents) ?? 0,
    firstHome: r.firstHome === true,
    declared: Object.fromEntries(Object.entries(r.declared && typeof r.declared === "object" ? r.declared : {}).flatMap(([y, v]) => (/^20\d{2}$/.test(y) && cents(v) !== null ? [[y, cents(v)!]] : [])).slice(0, 10)),
    gds: num(r.gds, 0.1, 0.6, D.gds),
    tds: num(r.tds, 0.1, 0.7, D.tds),
    floorRate: num(r.floorRate, 0, 0.2, D.floorRate),
    addRate: num(r.addRate, 0, 0.1, D.addRate),
    bankMonths: typeof r.bankMonths === "number" && r.bankMonths >= 1 && r.bankMonths <= 60 ? Math.round(r.bankMonths) : null,
    lender: typeof r.lender === "string" ? r.lender.slice(0, 80) : "",
    countDividends: first ? D.countDividends : r.countDividends === true,
    file: Object.fromEntries(Object.entries(r.file && typeof r.file === "object" ? r.file : {}).filter(([k, v]) => k.length <= 30 && typeof v === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v)).slice(0, 20) as [string, string][])
  };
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

/** Au-dessus de ce prix, aucune assurance prêt : 20 % de mise de fonds. */
export const INSURED_CAP = 150_000_000;
/** Mise de fonds minimale : 5 % des premiers 500 000 $, 10 % du reste, 20 % dès 1,5 M$. */
export const minimumDown = (price: number): number => Math.ceil(price >= INSURED_CAP ? price * 0.2 : Math.min(price, 50_000_000) * 0.05 + Math.max(0, price - 50_000_000) * 0.1);
/** Prime de la SCHL selon la part financée ; 0 = 20 % de mise de fonds ou plus. */
export function premiumRate(share: number, years: number): number {
  if (share <= 0.8 + 1e-9) return 0;
  const base = share <= 0.85 + 1e-9 ? 0.028 : share <= 0.9 + 1e-9 ? 0.031 : 0.04;
  return base + (years > 25 ? 0.002 : 0);
}

export interface HomeCost {
  priceCents: number;
  downCents: number;
  /** Emprunté, prime d'assurance comprise. */
  loanCents: number;
  premiumCents: number;
  /** Taxe du Québec sur la prime, à payer comptant chez le notaire. */
  premiumTaxCents: number;
  years: number;
  /** Paiement réel par mois, au taux offert. */
  paymentCents: number;
  /** Paiement, taxes, chauffage et moitié du condo : ce que la maison coûte par mois. */
  monthlyCents: number;
  /** Revenu brut par année que les règles exigent, au taux de test. */
  neededCents: number;
}
/** Ce que coûte une maison de ce prix et le revenu qu'il faut pour que la banque dise oui. null = mise de fonds trop petite. */
export function homeCost(m: MortgageProfile, priceCents: number): HomeCost | null {
  const least = minimumDown(priceCents);
  const downCents = Math.min(priceCents, m.downCents ?? least);
  if (downCents < least) return null;
  const base = priceCents - downCents;
  const share = priceCents ? base / priceCents : 0;
  const years = share > 0.8 + 1e-9 && !m.firstHome ? Math.min(25, m.years) : Math.min(30, m.years);
  const premiumCents = Math.round(base * premiumRate(share, years));
  const loanCents = base + premiumCents;
  const other = (priceCents * m.taxRate) / 12 + m.heatingCents + m.condoCents / 2;
  const test = paymentFor(loanCents, Math.max(m.floorRate, m.rate + m.addRate), years * 12) + other;
  const paymentCents = Math.round(paymentFor(loanCents, m.rate, years * 12));
  return { priceCents, downCents, loanCents, premiumCents, premiumTaxCents: Math.round(premiumCents * 0.09975), years, paymentCents, monthlyCents: Math.round(paymentCents + other), neededCents: Math.ceil(Math.max(test / m.gds, (test + (m.debtsCents ?? 0)) / m.tds) * 12) };
}

export interface MortgageResult extends HomeCost {
  stressRate: number;
  /** Ce qui limite : le revenu ou la mise de fonds. */
  limit: "revenu" | "mise";
}
/** La maison la plus chère permise par ce revenu, au 1 000 $ près ; null = aucune. */
export function estimateMortgage(m: MortgageProfile, incomeCents: number): MortgageResult | null {
  const income = incomeCents + m.partnerCents;
  const step = 100_000;
  const ok = (k: number) => {
    const h = homeCost(m, k * step);
    return h !== null && h.neededCents <= income;
  };
  // Deux tranches : à 1,5 M$, la mise minimale saute à 20 % et le prêt redescend.
  const best = (lo: number, hi: number) => {
    if (!ok(lo)) return 0;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ok(mid)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const cap = INSURED_CAP / step;
  const top = Math.max(best(1, cap - 1), best(cap, 20_000));
  const h = top ? homeCost(m, top * step) : null;
  if (!h || !h.loanCents) return null;
  return { ...h, stressRate: Math.max(m.floorRate, m.rate + m.addRate), limit: homeCost(m, (top + 1) * step) === null ? "mise" : "revenu" };
}

/* ── Le revenu qu'une banque compte, année par année ───────── */

export interface BankYear {
  year: number;
  /** Salaire brut et dividendes de l'année. */
  incomeCents: number;
  /** Moyenne avec l'année d'avant ; si le revenu baisse, l'année la plus basse. null = une seule année connue. */
  averageCents: number | null;
  previousCents: number | null;
}
export function bankYears(m: MortgageProfile, years: { year: number; grossCents: number; dividendCents: number }[], otherIncomeCents = 0): BankYear[] {
  const own = new Map<number, number>(Object.entries(m.declared).map(([y, c]) => [Number(y), c]));
  for (const y of years) own.set(y.year, y.grossCents + (m.countDividends ? y.dividendCents : 0) + otherIncomeCents);
  return years.map(({ year }) => {
    const now = own.get(year)!;
    const before = own.get(year - 1) ?? null;
    return { year, incomeCents: now, previousCents: before, averageCents: before === null ? null : now < before ? now : Math.round((now + before) / 2) };
  });
}

/** Ce que JP n'a pas encore écrit. */
export const mortgageGaps = (m: MortgageProfile): string[] => [m.downCents === null && "ta mise de fonds", m.debtsCents === null && "tes dettes par mois"].filter((x): x is string => Boolean(x));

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

/** Investir sur soi (JP, 22 déc. 2026 : « l'investissement sur soi du PDG : les meilleures formations, les meilleurs
 *  livres, le personal branding, les ads ») : un budget par domaine, des formations précises dedans, et ce que chacune
 *  doit changer dans l'académie. Règles pures, testées ; les montants et les choix vivent en base. */

import type { ChargeLine } from "@/lib/season-launch";

export type TrainingStatus = "option" | "choisie" | "payee" | "finie";
export const TRAINING_STATUSES: { key: TrainingStatus; label: string }[] = [
  { key: "option", label: "Option à regarder" },
  { key: "choisie", label: "Choisie, à payer" },
  { key: "payee", label: "Payée" },
  { key: "finie", label: "Finie" }
];

export interface Training {
  id: string;
  title: string;
  provider: string;
  url: string;
  /** Tout compris en $ CA ; null = prix à trouver. */
  cents: number | null;
  /** D'où vient ce prix. */
  priceNote: string;
  status: TrainingStatus;
  due: string | null;
  paidOn: string | null;
}
export interface InvestDomain {
  id: string;
  title: string;
  /** Ce que ça doit changer dans l'académie : sans ça, c'est une dépense, pas un investissement. */
  goal: string;
  /** Enveloppe de la saison ; null = pas encore décidée. */
  budgetCents: number | null;
  trainings: Training[];
}
export interface InvestPlan {
  /** Saison qui porte cette dépense dans le lancement. */
  season: string;
  domains: InvestDomain[];
}

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const cents = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), 100_000_000) : null);
const iso = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
const list = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max) : []) as Record<string, unknown>[];

export function normalizeInvest(raw: unknown): InvestPlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    season: text(r.season, 40),
    domains: list(r.domains, 15).map((d, i) => ({
      id: text(d.id, 40) || `d${i}`,
      title: text(d.title, 80),
      goal: text(d.goal, 300),
      budgetCents: cents(d.budgetCents),
      trainings: list(d.trainings, 20).map((t, j) => ({
        id: text(t.id, 40) || `t${i}-${j}`,
        title: text(t.title, 120),
        provider: text(t.provider, 80),
        url: /^https?:\/\//i.test(text(t.url, 400)) ? text(t.url, 400) : "",
        cents: cents(t.cents),
        priceNote: text(t.priceNote, 200),
        status: TRAINING_STATUSES.some((s) => s.key === t.status) ? (t.status as TrainingStatus) : "option",
        due: iso(t.due),
        paidOn: iso(t.paidOn)
      }))
    }))
  };
}

const taken = (d: InvestDomain) => d.trainings.filter((t) => t.status !== "option");
const paid = (d: InvestDomain) => d.trainings.filter((t) => t.status === "payee" || t.status === "finie");
const sum = (ts: Training[]) => ts.reduce((s, t) => s + (t.cents ?? 0), 0);

export interface DomainMoney {
  /** Ce que le domaine coûtera : l'enveloppe, ou plus si les formations choisies la dépassent. */
  plannedCents: number;
  chosenCents: number;
  paidCents: number;
  /** Formations choisies au-dessus de l'enveloppe. */
  overCents: number;
}
export function domainMoney(d: InvestDomain): DomainMoney {
  const chosenCents = sum(taken(d));
  return { plannedCents: Math.max(d.budgetCents ?? 0, chosenCents), chosenCents, paidCents: sum(paid(d)), overCents: d.budgetCents === null ? 0 : Math.max(0, chosenCents - d.budgetCents) };
}

export function investTotals(p: InvestPlan) {
  const m = p.domains.map(domainMoney);
  const add = (k: keyof DomainMoney) => m.reduce((s, x) => s + x[k], 0);
  const plannedCents = add("plannedCents");
  const paidCents = add("paidCents");
  const toPay = p.domains.flatMap((d) => d.trainings.filter((t) => t.status === "choisie").map((t) => ({ ...t, domain: d.title }))).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  return { plannedCents, paidCents, leftCents: plannedCents - paidCents, toPay, unbudgeted: p.domains.filter((d) => d.budgetCents === null && !taken(d).length).map((d) => d.title) };
}

/** Du plus gros budget au plus petit (JP veut ses dépenses dans cet ordre). */
export const bySize = (ds: InvestDomain[]) => [...ds].sort((a, b) => domainMoney(b).plannedCents - domainMoney(a).plannedCents);

/** La ligne du lancement : toujours calculée d'après cette section, jamais recopiée à la main. */
export const INVEST_CHARGE_ID = "pdg";
export const withoutInvest = (charges: ChargeLine[]) => charges.filter((c) => c.id !== INVEST_CHARGE_ID);
export function withInvest(charges: ChargeLine[], p: InvestPlan | null, season: string): ChargeLine[] {
  const rest = withoutInvest(charges);
  if (!p || p.season !== season || !p.domains.length) return rest;
  return [...rest, { id: INVEST_CHARGE_ID, label: "Investir sur toi", cents: investTotals(p).plannedCents, estimate: false, url: "", note: "Se change dans la section Investir sur moi", every: "saison" }];
}

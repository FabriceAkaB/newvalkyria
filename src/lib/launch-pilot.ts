/** Piloter la saison (JP, 23 déc. 2026) : le nombre de pratiques à monter, et le mot du responsable financier sur chaque
 *  chapitre. Règles pures, testées ; tout vient des fiches et du résultat, rien n'est recopié. */

import { cashMonths, monthsBetween, payPlan, payrollAccount, presaleShare, type CashInput, type PayPlan, type SeasonPeriod } from "@/lib/launch-cash";
import { commissionCents } from "@/lib/launch-channels";
import type { CatchUpFacts } from "@/lib/season-catch-up";
import { chargeForSeason, fillOf, usualPrice, type LaunchData, type LaunchMoney } from "@/lib/season-launch";
import type { SeasonTotals } from "@/lib/season-budget";
import type { ChapterKey } from "@/lib/launch-budget";
import type { OverviewCategory } from "@/lib/launch-overview";

export interface PracticeProgram {
  id: string;
  name: string;
  camp: boolean;
  /** Séances (camp : jours) écrites dans la fiche. */
  sessions: number;
  /** Dates que donnent vraiment les jours cochés, congés enlevés ; null = jours ou dates pas choisis. */
  dated: number | null;
}
export interface PracticeCount {
  rows: (PracticeProgram & { warning: string | null })[];
  /** Pratiques à donner, toutes les villes ensemble. */
  give: number;
  campDays: number;
  /** Pratiques différentes à préparer : une seule par semaine de saison si elle sert dans toutes les villes. */
  build: number;
  ready: number;
  left: number;
  /** À monter chaque semaine pour être prêt au début ; null = saison commencée ou sans date. */
  perWeek: number | null;
}

export function practiceCount(programs: PracticeProgram[], o: { shared: boolean; ready: number; today: string; startsOn: string | null }): PracticeCount {
  const rows = programs.map((p) => ({
    ...p,
    warning:
      p.camp || !p.sessions ? null
      : p.dated === null ? "Jour à choisir : les dates ne se vérifient pas encore."
      : p.dated < p.sessions ? `La fiche promet ${p.sessions} pratiques, le calendrier n'en permet que ${p.dated}.`
      : null
  }));
  const own = programs.filter((p) => !p.camp).map((p) => p.sessions);
  const give = own.reduce((s, n) => s + n, 0);
  const build = o.shared ? Math.max(0, ...own) : give;
  const left = Math.max(0, build - o.ready);
  const weeks = o.startsOn ? Math.floor((Date.parse(o.startsOn) - Date.parse(o.today)) / (7 * 86_400_000)) : 0;
  return { rows, give, campDays: programs.filter((p) => p.camp).reduce((s, p) => s + p.sessions, 0), build, ready: o.ready, left, perWeek: weeks > 0 ? Math.ceil(left / weeks) : null };
}

/* ── Le responsable financier, dans chaque chapitre ── */

const POSTS: Record<ChapterKey, string[]> = {
  clients: [],
  experience: [],
  programmes: ["terrain", "autres"],
  coachs: ["coachs", "equipe"],
  voyage: [],
  marketing: ["pub", "commissions", "rabais", "fidelite"],
  materiel: ["trousse", "livraison", "experience", "materiel"],
  charges: ["charges", "pdg", "rattrapage"],
  budget: [],
  salaire: [],
  rapport: []
};

export interface OfficerNote {
  /** Ce que le chapitre coûte ; null = rien à compter ici. */
  costCents: number | null;
  /** Montants encore à trouver dans ce chapitre. */
  missing: number;
  /** La meilleure façon chiffrée d'en garder plus, dans ce chapitre (ou partout quand il n'a pas de dépense). */
  best: { title: string; why: string; watch: string; gainCents: number } | null;
}

export function officerNote(chapter: ChapterKey, list: OverviewCategory[]): OfficerNote {
  const keys = POSTS[chapter];
  const mine = list.filter((c) => keys.includes(c.key));
  const pool = keys.length ? mine : chapter === "budget" || chapter === "rapport" ? list.filter((c) => c.key !== "salaire") : [];
  const best = pool.flatMap((c) => c.options).filter((x) => (x.effectCents ?? 0) > 0).sort((a, b) => b.effectCents! - a.effectCents!)[0];
  return {
    costCents: keys.length ? mine.reduce((s, c) => s + (c.side === "out" ? c.cents : -c.cents), 0) : null,
    missing: mine.reduce((s, c) => s + c.rows.filter((r) => r.cents === null).length, 0),
    best: best ? { title: best.title, why: best.why, watch: best.watch, gainCents: best.effectCents! } : null
  };
}

/* ── Le salaire sur l'année, avec l'argent vraiment en banque ── */

export interface SalaryView {
  from: string;
  payFrom: string;
  /** Salaire voulu par mois ; 0 tant que JP n'a pas écrit son montant sur un an. */
  wantMonthlyCents: number;
  startCents: number;
  reserveCents: number;
  /** Argent rentré avant la première pratique : la prévente. */
  presaleCents: number;
  plan: PayPlan;
  payroll: ReturnType<typeof payrollAccount>;
}

/** Après un été, l'hiver du même duo : ses chiffres viennent de son propre lancement dès qu'il est rempli. */
export const nextMoney = (season: string, duo: { empty: boolean; revenueCents: number; costCents: number } | null) => (/été|ete/i.test(season) && duo && !duo.empty ? { inCents: duo.revenueCents, outCents: duo.costCents } : null);

type Dates = { opensOn: string; startsOn: string; endsOn: string };
type CashData = Pick<LaunchData, "cash" | "experience" | "charges" | "months" | "channels">;

/** Ce que la dernière saison laisse à payer (ou à recevoir, négatif), au mois où c'est dû, jamais avant ce mois-ci. */
export function duesOf(d: Pick<LaunchData, "catchUp">, facts: CatchUpFacts | null, today: string): { month: string; cents: number }[] | undefined {
  const lines = d.catchUp.count && facts ? facts.lines.filter((l) => l.cents && !d.catchUp.skip.includes(l.key)) : null;
  return lines?.map((l) => ({ month: [l.due?.slice(0, 7) ?? today.slice(0, 7), today.slice(0, 7)].sort()[1], cents: l.kind === "entree" ? -l.cents! : l.cents! }));
}

/** L'argent d'une saison, prêt à répartir par mois. */
export function seasonCash(d: CashData & Dates, m: LaunchMoney, t: SeasonTotals, season: string, dues: { month: string; cents: number }[] | undefined, next: SeasonPeriod | null = null, auto: { inCents: number; outCents: number } | null = null): CashInput {
  // Bonus, consultant, gérante et charges de l'employeur : de la paie aussi, déjà dans les dépenses.
  const people = ["alex", "gerante", "employeur"];
  const staffExtraCents = d.experience.filter((x) => x.id === "bonus-coachs").reduce((s, x) => s + (x.cents ?? 0), 0) + d.charges.filter((c) => people.includes(c.id)).reduce((s, c) => s + (chargeForSeason(c, d.months, m.chargeBase) ?? 0), 0) + commissionCents(d.channels, usualPrice(t)).employes;
  const camps = t.lines.filter((l) => l.included && l.format === "camp");
  const sumOf = (f: (l: (typeof camps)[number]) => number) => camps.reduce((s, l) => s + f(l), 0);
  return {
    // Le solde en banque est l'argent de départ : il ne s'enlève pas une deuxième fois du rattrapage.
    m: { ...m, catchUp: { totalCents: m.catchUp.owedCents - m.catchUp.incomingCents } },
    dues,
    before: presaleShare(d.cash.presale, fillOf(t)),
    campCents: Math.min(sumOf((l) => l.revenueCents), Math.max(0, m.revenueCents)),
    campTeamCents: sumOf((l) => l.posts?.coaches ?? 0),
    campFieldCents: sumOf((l) => l.posts?.field ?? 0),
    opensOn: d.opensOn,
    startsOn: d.startsOn,
    endsOn: d.endsOn,
    settings: { ...d.cash, nextInCents: d.cash.nextInCents ?? auto?.inCents ?? null, nextOutCents: d.cash.nextOutCents ?? auto?.outCents ?? null },
    next,
    staffExtraCents,
    seasonLabel: season
  };
}

/** null = l'ouverture, le début ou la fin de la saison n'est pas choisi. */
export function salaryView(d: Pick<LaunchData, "opensOn" | "startsOn" | "endsOn" | "cash" | "yearSalaryCents" | "reserveCents" | "experience" | "charges" | "months" | "channels" | "catchUp">, m: LaunchMoney, t: SeasonTotals, season: string, next: SeasonPeriod | null, today: string, facts: CatchUpFacts | null = null, auto: { inCents: number; outCents: number } | null = null): SalaryView | null {
  if (!d.opensOn || !d.startsOn || !d.endsOn || d.opensOn > d.startsOn || d.startsOn >= d.endsOn) return null;
  const payFrom = d.cash.payFrom ?? d.opensOn.slice(0, 7);
  // Dès ce mois-ci : les factures de janvier comptent aussi, même avant l'ouverture.
  const from = [payFrom, d.opensOn.slice(0, 7), today.slice(0, 7)].sort()[0];
  const dues = duesOf(d, facts, today);
  const months = cashMonths(seasonCash({ ...d, opensOn: d.opensOn, startsOn: d.startsOn, endsOn: d.endsOn }, m, t, season, dues, next, auto), from, 12 + Math.max(0, monthsBetween(from, payFrom)));
  const startCents = d.cash.startCents ?? m.catchUp.bankCents;
  const reserveCents = d.reserveCents ?? 0;
  const wantMonthlyCents = d.yearSalaryCents ? Math.round(d.yearSalaryCents / 12) : 0;
  return { from, payFrom, wantMonthlyCents, presaleCents: months.filter((x) => x.month < d.startsOn!.slice(0, 7)).reduce((s, x) => s + x.inCents, 0) - (dues ?? []).filter((x) => x.cents < 0 && x.month < d.startsOn!.slice(0, 7)).reduce((s, x) => s - x.cents, 0), startCents, reserveCents, plan: payPlan(months, startCents, reserveCents, wantMonthlyCents, payFrom), payroll: payrollAccount(months, d.cash.payrollMargin, d.cash.payrollCents) };
}

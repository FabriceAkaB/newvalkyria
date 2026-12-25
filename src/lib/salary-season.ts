import type { LaunchInputs, LaunchResults } from "@/lib/launch-calculator";
import { cashMonths, monthsBetween } from "@/lib/launch-cash";
import { seasonCash } from "@/lib/launch-pilot";
import { defaultStart, dividendPlan, monthsOf, roughFlows, salaryPlan, sameKindBefore, shiftFlows, trimFlows, usualDates, withWritten, type Dividend, type Hypothesis, type SalaryPlan, type SalaryResult, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";
import { seasonTotals, type SeasonSettings } from "@/lib/season-budget";
import { launchMoney, type LaunchData } from "@/lib/season-launch";

/** Les saisons du plan de salaire, calculées à partir des lancements, au remplissage du lancement ou d'une hypothèse de JP.
 *  Pur : le serveur (responsable financier) et l'écran (Ma paie) font exactement le même calcul. */

export interface SalaryProgram {
  id: string;
  name: string;
  inputs: LaunchInputs;
  results: LaunchResults;
}
export interface LaunchPack {
  season: string;
  data: LaunchData;
  settings: SeasonSettings;
  weeks: Record<string, number>;
  list: SalaryProgram[];
}
export interface SalaryInput {
  today: string;
  labels: string[];
  packs: LaunchPack[];
  /** Les vrais chiffres d'une saison déjà vécue, pour estimer la prochaine de la même sorte. */
  past: Record<string, SeasonNumbers & { label: string }>;
  dues: { month: string; cents: number }[];
  bank: { cents: number; on: string | null };
  /** Réserve choisie dans le lancement ; null = pas choisie. */
  reserveCents: number | null;
  plan: SalaryPlan;
}

/** Programmes qu'une hypothèse peut remplir : vivants et avec assez de chiffres. `counted` = compté dans le lancement. */
export const programsOf = (p: LaunchPack) =>
  seasonTotals(p.list, { ...p.settings, jpSalaryCents: 0 }, true).lines.filter((l) => l.live && p.list.find((x) => x.id === l.id)!.results.ready).map((l) => ({ id: l.id, name: l.name, capacity: l.capacity, camp: l.format === "camp", counted: !l.developing && !p.settings.excluded.includes(l.id) }));

export const rateOf = (h: Hypothesis, x: { id: string; counted: boolean }) => h.programs[x.id] ?? (x.counted ? h.fill : 0);

/** Assez gros pour mesurer les charges de l'employeur sur le salaire de JP. */
const PROBE = 10_000_000;

function fromLaunch(p: LaunchPack, h: Hypothesis | null): SalarySeason {
  const d = p.data;
  const own = d.opensOn && d.startsOn && d.endsOn && d.opensOn <= d.startsOn && d.startsOn < d.endsOn;
  const dates = own ? { opensOn: d.opensOn!, startsOn: d.startsOn!, endsOn: d.endsOn! } : usualDates(p.season);
  const settings = { ...p.settings, jpSalaryCents: 0 };
  let totals = seasonTotals(p.list, settings);
  if (h) {
    const rates = Object.fromEntries(programsOf(p).map((x) => [x.id, rateOf(h, x)]));
    // Une simulation à qui JP donne un taux compte dans l'hypothèse ; un programme à 0 % ne coûte rien.
    totals = seasonTotals(p.list, { ...settings, excluded: p.list.filter((x) => !rates[x.id]).map((x) => x.id) }, true, rates);
  }
  // Sans le salaire de JP : c'est ce qu'on cherche. Ses charges d'employeur se comptent sur chaque dollar versé.
  const at = (jp: number) => launchMoney({ ...totals, jpSalaryCents: jp }, d, p.weeks, null);
  const m = at(0);
  const post = (...keys: string[]) => m.posts.filter((x) => keys.includes(x.key)).reduce((s, x) => s + x.cents, 0);
  const fieldCents = post("terrain");
  const coachCents = post("coachs", "equipe");
  // Les camps d'été se paient dans l'été, les boîtes de Noël en décembre : 18 mois couvrent tout.
  const flows = trimFlows(cashMonths(seasonCash({ ...d, ...dates }, m, totals, p.season, []), dates.opensOn.slice(0, 7), 18));
  return { label: p.season, ...dates, source: totals.included ? "lancement" : "vide", from: "", inCents: m.revenueCents, fieldCents, coachCents, otherCents: m.costCents + m.taxOutCents - fieldCents - coachCents, flows, payLoad: Math.max(0, (at(PROBE).costCents - m.costCents) / PROBE) };
}

export function buildSeasons(input: Pick<SalaryInput, "labels" | "packs" | "past">, h: Hypothesis | null): SalarySeason[] {
  const seasons: SalarySeason[] = [];
  for (const label of input.labels) {
    const pack = input.packs.find((p) => p.season === label);
    const own = pack ? fromLaunch(pack, h) : null;
    if (own?.source === "lancement") {
      seasons.push(own);
      continue;
    }
    const dates = own ?? usualDates(label);
    const base = { label, opensOn: dates.opensOn, startsOn: dates.startsOn, endsOn: dates.endsOn, payLoad: own?.payLoad ?? 0 };
    const twin = seasons.find((s) => s.label === sameKindBefore(label) && s.source === "lancement");
    const real = input.past[label];
    if (twin) seasons.push({ ...twin, ...base, payLoad: base.payLoad || twin.payLoad, source: "estimation", from: twin.label, flows: shiftFlows(twin.flows, monthsBetween(twin.opensOn.slice(0, 7), base.opensOn.slice(0, 7))) });
    else if (real) {
      const n = { inCents: real.inCents, fieldCents: real.fieldCents, coachCents: real.coachCents, otherCents: real.otherCents };
      seasons.push({ ...base, ...n, source: "estimation", from: real.label, flows: roughFlows(n, base) });
    } else seasons.push({ ...base, inCents: 0, fieldCents: 0, coachCents: 0, otherCents: 0, source: "vide", from: "", flows: [] });
  }
  return seasons;
}

/** Un coup dur : tout vaut 1 quand rien ne change (`price` 0,9 = 10 % de ventes en moins ; `field` 1,2 = terrains 20 % plus chers). */
export interface Shock {
  price: number;
  field: number;
  coach: number;
}
function shocked(s: SalarySeason, k: Shock): SalarySeason {
  const more = Math.round(s.fieldCents * (k.field - 1) + s.coachCents * (k.coach - 1));
  const months = monthsOf(s.startsOn.slice(0, 7), s.endsOn.slice(0, 7));
  const flows = s.flows.map((f) => ({ ...f, inCents: Math.round(f.inCents * k.price) }));
  return { ...s, inCents: Math.round(s.inCents * k.price), fieldCents: Math.round(s.fieldCents * k.field), coachCents: Math.round(s.coachCents * k.coach), flows: [...flows, ...months.map((month) => ({ month, inCents: 0, outCents: Math.round(more / months.length) }))] };
}

export interface SalaryView {
  result: SalaryResult;
  dividends: Dividend[];
  /** Tout ce qui manque pour le plan demandé, dividendes compris. */
  missingCents: number;
}

/** Le plan au complet. `h` : l'hypothèse à appliquer ; null = le lancement tel quel. */
export function computeSalary(input: SalaryInput, plan: SalaryPlan, h: Hypothesis | null, shock: Shock | null = null): SalaryView {
  const bank = plan.bankCents ?? input.bank.cents;
  const reserve = plan.reserveCents ?? input.reserveCents ?? 0;
  const built = withWritten(buildSeasons(input, h), plan);
  const raw = salaryPlan(shock ? built.map((x) => shocked(x, shock)) : built, plan, input.dues, bank, reserve, plan.start ?? defaultStart(input.today));
  const { list, result } = dividendPlan(raw, plan, reserve);
  return { result, dividends: list, missingCents: result.missingCents + list.reduce((s, d) => s + d.missingCents, 0) };
}

/** À combien remplir les programmes pour que tout le plan passe ; null = même pleins, il manque de l'argent. */
export function neededFill(input: SalaryInput, plan: SalaryPlan): { fill: number | null; missingAtFullCents: number } {
  const at = (fill: number) => computeSalary(input, plan, { on: true, fill, programs: {} }).missingCents;
  for (let pct = 10; pct <= 100; pct += 5) if (at(pct / 100) === 0) return { fill: pct / 100, missingAtFullCents: 0 };
  return { fill: null, missingAtFullCents: at(1) };
}

/* ── Test de résistance ────────────────────────────────────── */

export interface StressRow {
  key: string;
  label: string;
  detail: string;
  signups: number;
  /** Ce que la prochaine saison laisse après tous ses coûts et les factures d'avant, avant la paie de JP. */
  seasonCents: number;
  /** Ce que JP peut se payer en tout dans son plan, et ce qui manque. */
  payCents: number;
  missingCents: number;
  /** Le pire trou en banque, même sans salaire ; 0 = aucun. */
  holeCents: number;
}

/** `backed` : filles sûres et « peut-être » de chaque programme, d'après les sondages. */
export function stressTests(input: SalaryInput, plan: SalaryPlan, backed: Record<string, { sure: number; probable: number }>): StressRow[] {
  const programs = input.packs[0] ? programsOf(input.packs[0]).filter((p) => p.counted) : [];
  const count = (h: Hypothesis | null) => (h ? programs.reduce((s, p) => s + Math.floor(p.capacity * rateOf(h, p) + 1e-9), 0) : 0);
  const by = (f: (x: { sure: number; probable: number }) => number): Hypothesis => ({ on: true, fill: 0.7, programs: Object.fromEntries(programs.map((p) => [p.id, p.capacity ? Math.min(1, f(backed[p.id] ?? { sure: 0, probable: 0 }) / p.capacity) : 0])) });
  const at = (fill: number): Hypothesis => ({ on: true, fill, programs: {} });
  const row = (key: string, label: string, detail: string, h: Hypothesis, shock: Shock | null = null): StressRow => {
    const v = computeSalary(input, plan, h, shock);
    const next = v.result.blocks.find((b) => b.season.source !== "cours")!;
    return { key, label, detail, signups: count(h), seasonCents: next.season.source === "lancement" ? next.availableCents : -next.debtCents, payCents: v.result.totalCents + v.dividends.reduce((s, d) => s + d.payCents, 0), missingCents: v.missingCents, holeCents: v.result.hole?.cents ?? 0 };
  };
  const biggest = [...programs].sort((a, b) => b.capacity - a.capacity)[0];
  return [
    row("sures", "Seulement les filles sûres", "Aucune nouvelle famille. Un programme sans fille sûre n'ouvre pas.", by((x) => x.sure)),
    row("appuyees", "Sûres et la moitié des « peut-être »", "Ce que les sondages appuient. Des camps ouverts presque vides coûtent plus qu'ils rapportent.", by((x) => x.sure + Math.floor(x.probable / 2))),
    row("plan", "Ton plan, 70 % des places", "Il faut de nouvelles familles pour l'atteindre.", at(0.7)),
    row("couts", "70 %, mais terrains et coachs 20 % plus chers", "Une mauvaise surprise sur tes deux plus gros coûts.", at(0.7), { price: 1, field: 1.2, coach: 1.2 }),
    row("rabais", "70 %, mais 10 % de ventes en moins", "Rabais, remboursements ou impayés.", at(0.7), { price: 0.9, field: 1, coach: 1 }),
    ...(biggest ? [row("annule", `70 %, sans « ${biggest.name} »`, "Ton plus gros programme n'ouvre pas.", { on: true, fill: 0.7, programs: { [biggest.id]: 0 } })] : []),
    row("plein", "Tous les programmes pleins", "Le maximum possible avec les places prévues.", at(1))
  ];
}

/** Le plus petit remplissage où la prochaine saison couvre tous ses coûts et les factures d'avant ; null = même pleine, non. */
export function breakEvenFill(input: SalaryInput, plan: SalaryPlan): number | null {
  for (let pct = 5; pct <= 100; pct++) {
    const next = computeSalary(input, plan, { on: true, fill: pct / 100, programs: {} }).result.blocks.find((b) => b.season.source === "lancement");
    if (next && next.availableCents >= 0) return pct / 100;
  }
  return null;
}

/** L'argent prévu mois par mois, paie de JP comprise : ce qu'on fige pour le comparer au réel. */
export function forecastMonths(input: SalaryInput, plan: SalaryPlan): { month: string; inCents: number; outCents: number }[] {
  const { result, dividends } = computeSalary(input, plan, null);
  const all = result.blocks.flatMap((b) => b.months.map((m) => m.month));
  const flows = result.blocks.flatMap((b) => b.season.flows);
  const pay = new Map(result.blocks.flatMap((b) => b.months.map((m) => [m.month, Math.round(m.payCents * (1 + b.season.payLoad))] as const)));
  return all.map((month, i) => {
    // Une facture en retard tombe dans le premier mois du plan.
    const here = (m: string) => m === month || (i === 0 && m < month);
    const dues = input.dues.filter((d) => here(d.month));
    return {
      month,
      inCents: flows.filter((f) => here(f.month)).reduce((s, f) => s + f.inCents, 0) - dues.filter((d) => d.cents < 0).reduce((s, d) => s + d.cents, 0),
      outCents: flows.filter((f) => here(f.month)).reduce((s, f) => s + f.outCents, 0) + dues.filter((d) => d.cents > 0).reduce((s, d) => s + d.cents, 0) + (pay.get(month) ?? 0) + dividends.filter((d) => d.month === month).reduce((s, d) => s + d.costCents, 0)
    };
  });
}

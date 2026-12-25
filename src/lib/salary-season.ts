import type { LaunchInputs, LaunchResults } from "@/lib/launch-calculator";
import { cashMonths, monthsBetween } from "@/lib/launch-cash";
import { seasonCash } from "@/lib/launch-pilot";
import { defaultStart, dividendPlan, roughFlows, salaryPlan, sameKindBefore, shiftFlows, trimFlows, usualDates, withWritten, type Dividend, type Hypothesis, type SalaryPlan, type SalaryResult, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";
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

export interface SalaryView {
  result: SalaryResult;
  dividends: Dividend[];
  /** Tout ce qui manque pour le plan demandé, dividendes compris. */
  missingCents: number;
}

/** Le plan au complet. `h` : l'hypothèse à appliquer ; null = le lancement tel quel. */
export function computeSalary(input: SalaryInput, plan: SalaryPlan, h: Hypothesis | null): SalaryView {
  const bank = plan.bankCents ?? input.bank.cents;
  const reserve = plan.reserveCents ?? input.reserveCents ?? 0;
  const raw = salaryPlan(withWritten(buildSeasons(input, h), plan), plan, input.dues, bank, reserve, plan.start ?? defaultStart(input.today));
  const { list, result } = dividendPlan(raw, plan, reserve);
  return { result, dividends: list, missingCents: result.missingCents + list.reduce((s, d) => s + d.missingCents, 0) };
}

/** À combien remplir les programmes pour que tout le plan passe ; null = même pleins, il manque de l'argent. */
export function neededFill(input: SalaryInput, plan: SalaryPlan): { fill: number | null; missingAtFullCents: number } {
  const at = (fill: number) => computeSalary(input, plan, { on: true, fill, programs: {} }).missingCents;
  for (let pct = 10; pct <= 100; pct += 5) if (at(pct / 100) === 0) return { fill: pct / 100, missingAtFullCents: 0 };
  return { fill: null, missingAtFullCents: at(1) };
}

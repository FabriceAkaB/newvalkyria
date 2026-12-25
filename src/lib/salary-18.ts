import { addMonths, monthsBetween, signupPace, type CashMonth } from "@/lib/launch-cash";
import { DEFAULT_PROFILE, type PayProfile } from "@/lib/payroll-tax";

/** Le salaire de JP sur 18 mois, trois saisons de suite (JP, 24 déc. 2026). Son système : l'été se vend dès février,
 *  l'hiver dès août, et une saison commence à le payer seulement 3 mois après l'ouverture de ses ventes. Pendant ces 3 mois,
 *  il vit sur l'argent de la saison d'avant. Donc l'été paie de mai à octobre, l'hiver de novembre à avril. Terrains, coachs
 *  et tous les autres coûts de la saison sortent d'abord ; il se paie avec ce qui reste. Pur, testé. */

export const SELL_MONTHS = 3;
export const PAY_MONTHS = 6;
const isSummer = (label: string) => /été|ete/i.test(label);
const yearOf = (label: string) => Number(label.match(/20\d\d/)?.[0] ?? 0);

/** « Été 2027 » → Été 2027, Hiver 2027-2028, Été 2028. */
export function seasonChain(first: string, count = 3): string[] {
  const out = [first];
  while (out.length < count) {
    const last = out[out.length - 1];
    const y = yearOf(last);
    out.push(isSummer(last) ? `Hiver ${y}-${y + 1}` : `Été ${y + 1}`);
  }
  return out;
}
export const sameKindBefore = (label: string) => (isSummer(label) ? `Été ${yearOf(label) - 1}` : `Hiver ${yearOf(label) - 1}-${yearOf(label)}`);

/** Dates habituelles d'une saison : ventes le 1er février ou le 1er août, pratiques aux mêmes dates chaque année. */
export function usualDates(label: string): { opensOn: string; startsOn: string; endsOn: string } {
  const y = yearOf(label);
  return isSummer(label) ? { opensOn: `${y}-02-01`, startsOn: `${y}-05-01`, endsOn: `${y}-08-31` } : { opensOn: `${y}-08-01`, startsOn: `${y}-09-01`, endsOn: `${y + 1}-04-18` };
}

/** Les mois que chaque saison paie : 3 mois après son ouverture, jusqu'à ce que la suivante prenne la relève. */
/** `froms` : le premier mois payé, choisi par JP (null = la règle des 3 mois) ; `last` : le dernier mois du plan. Une saison
 *  paie toujours au moins un mois, et jamais avant la précédente. */
export function payWindows(opens: string[], froms: (string | null)[] = [], last: string | null = null): { from: string; to: string }[] {
  const starts: string[] = [];
  opens.forEach((o, i) => {
    const from = froms[i] ?? addMonths(o.slice(0, 7), SELL_MONTHS);
    const min = i ? addMonths(starts[i - 1], 1) : from;
    starts.push(from < min ? min : from);
  });
  const final = starts[starts.length - 1];
  const end = last && last >= final ? last : addMonths(final, PAY_MONTHS - 1);
  return starts.map((from, i) => ({ from, to: i === starts.length - 1 ? end : addMonths(starts[i + 1], -1) }));
}

/** « De juillet à octobre : 5 166 $ » : les mois de suite au même montant, à quelques dollars près. */
export function payRuns(months: { month: string; payCents: number }[]): { from: string; to: string; cents: number }[] {
  const out: { from: string; to: string; cents: number }[] = [];
  for (const m of months) {
    const run = out[out.length - 1];
    if (run && Math.abs(run.cents - m.payCents) <= 500 && (run.cents === 0) === (m.payCents === 0)) run.to = m.month;
    else out.push({ from: m.month, to: m.month, cents: m.payCents });
  }
  return out;
}
export const monthsOf = (a: string, b: string) => Array.from({ length: Math.max(0, monthsBetween(a, b) + 1) }, (_, i) => addMonths(a, i));

export interface Flow {
  month: string;
  inCents: number;
  outCents: number;
}
export interface SeasonNumbers {
  inCents: number;
  fieldCents: number;
  coachCents: number;
  /** Tout le reste : trousse, pub, frais de carte, charges, taxes comprises dans le prix. */
  otherCents: number;
}
export interface SalarySeason extends SeasonNumbers {
  label: string;
  opensOn: string;
  startsOn: string;
  endsOn: string;
  /** « lancement » = ses vrais programmes ; « estimation » = repris d'une autre saison ; « ecrit » = noté par JP. */
  source: "lancement" | "estimation" | "ecrit" | "vide" | "cours";
  from: string;
  flows: Flow[];
  /** Charges de l'employeur sur chaque dollar que JP se paie. */
  payLoad: number;
}

/** Une saison sans calendrier d'argent détaillé : les familles paient à l'inscription, les terrains et les coachs pendant. */
export function roughFlows(n: SeasonNumbers, d: { opensOn: string; startsOn: string; endsOn: string }): Flow[] {
  const map = new Map<string, Flow>();
  const add = (months: string[], key: "inCents" | "outCents", cents: number, share = months.map(() => 1 / months.length)) => {
    let left = cents;
    months.forEach((m, i) => {
      const c = i === months.length - 1 ? left : Math.round(cents * share[i]);
      left -= c;
      const f = map.get(m) ?? { month: m, inCents: 0, outCents: 0 };
      f[key] += c;
      map.set(m, f);
    });
  };
  const pace = signupPace(d.opensOn, d.startsOn, 0.7);
  add(pace.map((p) => p.month), "inCents", n.inCents, pace.map((p) => p.share));
  const during = monthsOf(d.startsOn.slice(0, 7), d.endsOn.slice(0, 7));
  add(during, "outCents", n.fieldCents);
  add(during, "outCents", n.coachCents);
  add(monthsOf(d.opensOn.slice(0, 7), d.endsOn.slice(0, 7)), "outCents", n.otherCents);
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export const shiftFlows = (flows: Flow[], by: number): Flow[] => flows.map((f) => ({ ...f, month: addMonths(f.month, by) }));
export const trimFlows = (rows: CashMonth[]): Flow[] => rows.filter((r) => r.inCents || r.outCents).map(({ month, inCents, outCents }) => ({ month, inCents, outCents }));

/* ── Le plan de JP ─────────────────────────────────────────── */

/** Ce que veut dire un montant du plan (cahier de JP, 25 déc. 2026) :
 *  auto = le plus possible ; net = dans ses poches après tous ses impôts ; paie = déposé sur la paie ; brut = avant ses
 *  impôts ; budget = tout ce que l'académie dépense pour sa paie. */
export type PayMode = "auto" | "net" | "paie" | "brut" | "budget";
export const PAY_MODES: PayMode[] = ["auto", "net", "paie", "brut", "budget"];

export interface SalaryPlan {
  mode: PayMode;
  /** Objectif net du plan au complet ; null = le montant par mois fois le nombre de mois. */
  goalCents: number | null;
  /** Les cents qui restent après un partage égal, ajoutés au dernier mois libre. */
  extraCents: number;
  /** Premier mois où JP veut se payer ; null = le premier mois payé par la prochaine saison. */
  from: string | null;
  /** Mois que rien ne change, sauf JP. */
  locked: string[];
  profile: PayProfile;
  /** Ce qu'il veut par mois ; null = le plus possible. */
  monthlyCents: number | null;
  /** Un mois réglé à la main (0 = rien ce mois-là). */
  months: Record<string, number>;
  bankCents: number | null;
  reserveCents: number | null;
  /** Chiffres écrits à la main pour une saison pas encore montée. */
  seasons: Record<string, SeasonNumbers>;
  /** Premier mois payé par une saison, quand JP ne suit pas la règle des 3 mois. */
  payFrom: Record<string, string>;
  /** Dernier mois du plan ; null = 6 mois après que la dernière saison commence à payer. */
  payTo: string | null;
  /** Premier mois du plan, avant que la prochaine saison paie ; null = le mois qui vient. */
  start: string | null;
  /** Dividendes voulus : un gros montant, une fois, dans le mois écrit. */
  dividends: Record<string, number>;
  /** Impôt de la compagnie sur le profit qui paie un dividende (0 à 0,5) ; null = pas encore confirmé avec le comptable. */
  companyTax: number | null;
  hypo: Hypothesis;
}
/** Mode hypothèse : « et si mes programmes étaient remplis à 70 % ? ». Ne change jamais le lancement. */
export interface Hypothesis {
  on: boolean;
  /** Taux de tous les programmes comptés dans la saison (0,1 à 1). */
  fill: number;
  /** Taux d'un programme en particulier ; 0 = pas compté. Une simulation ne compte que si JP lui met un taux. */
  programs: Record<string, number>;
}
export const EMPTY_PLAN: SalaryPlan = { mode: "auto", goalCents: null, extraCents: 0, from: null, locked: [], profile: DEFAULT_PROFILE, monthlyCents: null, months: {}, bankCents: null, reserveCents: null, seasons: {}, payFrom: {}, payTo: null, start: null, dividends: {}, companyTax: null, hypo: { on: false, fill: 0.7, programs: {} } };
const isMonth = (v: unknown): v is string => typeof v === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);

export function normalizePlan(raw: unknown): SalaryPlan {
  let r: any = raw;
  if (typeof r === "string") {
    try {
      r = JSON.parse(r);
    } catch {
      r = null;
    }
  }
  r = r && typeof r === "object" ? r : {};
  const cents = (v: unknown, min = 0) => (typeof v === "number" && Number.isFinite(v) && v >= min ? Math.min(Math.round(v), 1_000_000_000) : null);
  const entries = (v: unknown) => Object.entries((v && typeof v === "object" ? v : {}) as Record<string, any>);
  const monthlyCents = cents(r.monthlyCents);
  const share = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 0.2 ? v : 0);
  return {
    // Les plans d'avant le 25 déc. 2026 étaient écrits en brut.
    mode: PAY_MODES.includes(r.mode) ? r.mode : monthlyCents !== null || entries(r.months).length ? "brut" : "auto",
    goalCents: cents(r.goalCents),
    extraCents: cents(r.extraCents) ?? 0,
    from: isMonth(r.from) ? r.from : null,
    locked: Array.isArray(r.locked) ? [...new Set((r.locked as unknown[]).filter(isMonth))].sort().slice(0, 60) : [],
    profile: { insurable: r.profile?.insurable === true, dividendKind: r.profile?.dividendKind === "determine" ? "determine" : "ordinaire", otherIncomeCents: cents(r.profile?.otherIncomeCents) ?? 0, deductionsCents: cents(r.profile?.deductionsCents) ?? 0, cnesstRate: share(r.profile?.cnesstRate) },
    monthlyCents,
    months: Object.fromEntries(entries(r.months).flatMap(([k, v]) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(k) && cents(v) !== null ? [[k, cents(v)!]] : [])).slice(0, 60)),
    bankCents: cents(r.bankCents, -1_000_000_000),
    reserveCents: cents(r.reserveCents),
    seasons: Object.fromEntries(entries(r.seasons).slice(0, 12).map(([k, v]) => [k.slice(0, 40), { inCents: cents(v?.inCents) ?? 0, fieldCents: cents(v?.fieldCents) ?? 0, coachCents: cents(v?.coachCents) ?? 0, otherCents: cents(v?.otherCents) ?? 0 }])),
    payFrom: Object.fromEntries(entries(r.payFrom).filter(([, v]) => isMonth(v)).slice(0, 12).map(([k, v]) => [k.slice(0, 40), v as string])),
    payTo: isMonth(r.payTo) ? r.payTo : null,
    start: isMonth(r.start) ? r.start : null,
    dividends: Object.fromEntries(entries(r.dividends).flatMap(([k, v]) => (isMonth(k) && cents(v) ? [[k, cents(v)!]] : [])).slice(0, 12)),
    companyTax: typeof r.companyTax === "number" && r.companyTax >= 0 && r.companyTax <= 0.5 ? r.companyTax : null,
    hypo: {
      on: r.hypo?.on === true,
      fill: typeof r.hypo?.fill === "number" && r.hypo.fill >= 0.1 && r.hypo.fill <= 1 ? r.hypo.fill : 0.7,
      programs: Object.fromEntries(entries(r.hypo?.programs).filter(([, v]) => typeof v === "number" && v >= 0 && v <= 1).slice(0, 60).map(([k, v]) => [k.slice(0, 60), v as number]))
    }
  };
}

export interface SalaryMonth {
  month: string;
  season: string;
  /** Ce que JP demande ; null = automatique. */
  askedCents: number | null;
  payCents: number;
  /** Demandé, mais pas disponible. */
  missingCents: number;
  /** Charges de l'employeur sur cette paie. */
  loadCents: number;
  bankCents: number;
  /** La saison suivante se vend déjà : son argent attend. */
  selling: string | null;
}
export interface SalaryBlock {
  season: SalarySeason;
  window: { from: string; to: string };
  /** Dettes de la saison d'avant, payées par celle-ci. */
  debtCents: number;
  /** Ce que la saison laisse pour JP, après tous ses coûts et les dettes ; négatif = elle ne couvre pas ses coûts. */
  availableCents: number;
  /** Repris des saisons d'avant (ou à combler). */
  carryCents: number;
  months: SalaryMonth[];
  payCents: number;
  /** Charges de l'employeur sur ce salaire. */
  loadCents: number;
  leftCents: number;
}
export interface SalaryResult {
  blocks: SalaryBlock[];
  totalCents: number;
  averageCents: number;
  missingCents: number;
  /** Le pire mois où la banque manque d'argent même sans salaire ; null = jamais. */
  hole: { month: string; cents: number } | null;
  /** Ce qui reste dans la compagnie à la fin, réserve comprise. */
  leftCents: number;
}

/** Le premier mois montré : en décembre, on prépare déjà janvier (JP, 25 déc. 2026 : « la paie commence en janvier »). */
export const defaultStart = (today: string) => (today.slice(5, 7) === "12" ? addMonths(today.slice(0, 7), 1) : today.slice(0, 7));

/** Les mois avant que la prochaine saison paie : l'argent de la saison en cours, rien par défaut. */
const current = (): SalarySeason => ({ label: "Saison en cours", opensOn: "", startsOn: "", endsOn: "", source: "cours", from: "", flows: [], payLoad: 0, inCents: 0, fieldCents: 0, coachCents: 0, otherCents: 0 });

const dollar = (c: number) => Math.floor(c / 100) * 100;

export interface PayRules {
  /** Charges de l'employeur par dollar versé, mois par mois (plafonds compris) ; sinon celles de la saison. */
  loads?: Record<string, number>;
  /** Paies déjà versées : elles comptent telles quelles, même si l'argent manque ensuite. */
  paid?: Record<string, number>;
}

/** `dues` : ce que la saison en cours laisse à payer (ou à recevoir, négatif), au mois où c'est dû. */
export function salaryPlan(seasons: SalarySeason[], plan: SalaryPlan, dues: { month: string; cents: number }[], bankCents: number, reserveCents: number, start: string | null = null, rules: PayRules = {}): SalaryResult {
  const own = payWindows(seasons.map((s) => s.opensOn), seasons.map((s) => plan.payFrom[s.label] ?? null), plan.payTo);
  const early = start !== null && start < own[0].from;
  const list0 = early ? [current(), ...seasons] : seasons;
  const windows = early ? [{ from: start, to: addMonths(own[0].from, -1) }, ...own] : own;
  const end = windows[windows.length - 1].to;
  const all = [...seasons.flatMap((s) => s.flows.map((f) => ({ month: f.month, cents: f.inCents - f.outCents }))), ...dues.map((x) => ({ month: x.month, cents: -x.cents }))];
  // L'argent en banque à la fin d'un mois, sans aucun salaire.
  const bare = (m: string) => bankCents + all.reduce((s, x) => (x.month <= m ? s + x.cents : s), 0);
  const horizon = monthsOf(windows[0].from, end).map((m) => ({ m, cents: bare(m) }));
  // Le plus qu'on peut avoir sorti à la fin d'un mois sans jamais manquer d'argent plus tard.
  const room = (m: string) => Math.min(...horizon.filter((x) => x.m >= m).map((x) => x.cents)) - reserveCents;

  const debt = dues.reduce((s, x) => s + x.cents, 0) - bankCents;
  let pot = Math.max(0, -debt) - reserveCents;
  let spent = 0;
  const blocks = list0.map((season, k): SalaryBlock => {
    const window = windows[k];
    const now = season.source === "cours";
    const debtCents = k === (early ? 1 : 0) ? Math.max(0, debt) : 0;
    const availableCents = season.inCents - season.fieldCents - season.coachCents - season.otherCents - debtCents;
    const carryCents = pot;
    pot += availableCents;
    const loadOf = (m: string) => 1 + (rules.loads?.[m] ?? season.payLoad);
    let loadSum = 0;
    const list = monthsOf(window.from, window.to);
    const months = list.map((month, i): SalaryMonth => {
      const load = loadOf(month);
      const asked = plan.months[month] ?? null;
      const rest = list.slice(i + 1);
      const keep = rest.reduce((s, m) => s + (plan.months[m] ?? 0) * loadOf(m), 0);
      const autos = rest.filter((m) => plan.months[m] === undefined).length + 1;
      const share = (pot - keep) / autos / load;
      const cap = Math.min(pot, room(month) - spent) / load;
      const want = asked ?? (now ? 0 : plan.monthlyCents);
      // Un montant demandé se verse au cent près ; un montant coupé s'arrondit au dollar.
      const payCents = rules.paid?.[month] ?? (want !== null && want <= cap ? want : Math.max(0, dollar(Math.min(cap, want ?? share))));
      pot -= payCents * load;
      spent += payCents * load;
      loadSum += payCents * (load - 1);
      const next = list0[k + 1];
      return { month, season: season.label, askedCents: asked, payCents, missingCents: want === null ? 0 : Math.max(0, want - payCents), loadCents: Math.round(payCents * (load - 1)), bankCents: Math.round(horizon.find((x) => x.m === month)!.cents - spent), selling: next && month >= next.opensOn.slice(0, 7) ? next.label : null };
    });
    const payCents = months.reduce((s, m) => s + m.payCents, 0);
    return { season, window, debtCents, availableCents, carryCents: Math.round(carryCents), months, payCents, loadCents: Math.round(loadSum), leftCents: Math.round(pot) };
  });
  const count = blocks.reduce((s, b) => s + b.months.length, 0);
  const totalCents = blocks.reduce((s, b) => s + b.payCents, 0);
  const low = blocks.flatMap((b) => b.months).reduce<SalaryResult["hole"]>((w, m) => (m.bankCents < (w ? -w.cents : 0) ? { month: m.month, cents: -m.bankCents } : w), null);
  return { blocks, totalCents, hole: low, averageCents: Math.round(totalCents / count), missingCents: blocks.reduce((s, b) => s + b.months.reduce((t, m) => t + m.missingCents, 0), 0), leftCents: Math.round(pot + reserveCents) };
}

/** Les chiffres que JP écrit remplacent l'estimation, jamais un vrai lancement. */
export function withWritten(seasons: SalarySeason[], plan: SalaryPlan): SalarySeason[] {
  return seasons.map((s) => {
    const n = plan.seasons[s.label];
    return !n || s.source === "lancement" ? s : { ...s, ...n, source: "ecrit", from: "", flows: roughFlows(n, s) };
  });
}

/* ── Dividendes ────────────────────────────────────────────── */

export interface Dividend {
  month: string;
  askedCents: number;
  /** Le plus gros dividende possible ce mois-là, une fois tous les salaires du plan payés. */
  maxCents: number;
  payCents: number;
  missingCents: number;
  /** Ce qui sort de la compagnie : le dividende et l'impôt sur le profit qui le paie. */
  costCents: number;
}

/** Un dividende se paie avec le profit qui reste après les salaires, la réserve et l'impôt de la compagnie, jamais avec les
 *  ventes d'une saison qui n'a pas commencé à payer. Proposé chaque mois de décembre et à la fin du plan. */
export function dividendPlan(r: SalaryResult, plan: Pick<SalaryPlan, "dividends" | "companyTax">, reserveCents: number): { list: Dividend[]; result: SalaryResult } {
  const months = r.blocks.flatMap((b, k) => b.months.map((m) => ({ m: m.month, k, bank: m.bankCents })));
  const last = months[months.length - 1].m;
  const dates = [...new Set([...months.filter((x) => x.m.endsWith("-12")).map((x) => x.m), last, ...Object.keys(plan.dividends).filter((m) => months.some((x) => x.m === m))])].sort();
  const keep = 1 - (plan.companyTax ?? 0);
  let spent = 0;
  const list = dates.map((month): Dividend => {
    const k = months.find((x) => x.m === month)!.k;
    const room = Math.min(...r.blocks.slice(k).map((b) => b.leftCents), ...months.filter((x) => x.m >= month).map((x) => x.bank - reserveCents)) - spent;
    const maxCents = Math.max(0, dollar(room * keep));
    const askedCents = plan.dividends[month] ?? 0;
    const payCents = Math.min(askedCents, maxCents);
    const costCents = Math.round(payCents / keep);
    spent += costCents;
    return { month, askedCents, maxCents, payCents, missingCents: askedCents - payCents, costCents };
  });
  const before = (m: string) => list.filter((d) => d.month <= m).reduce((s, d) => s + d.costCents, 0);
  const blocks = r.blocks.map((b) => ({ ...b, carryCents: b.carryCents - list.filter((d) => d.month < b.window.from).reduce((s, d) => s + d.costCents, 0), leftCents: b.leftCents - before(b.window.to), months: b.months.map((m) => ({ ...m, bankCents: m.bankCents - before(m.month) })) }));
  return { list, result: { ...r, blocks, leftCents: r.leftCents - spent } };
}

/** Salaire et dividendes de chaque année civile, pour le comptable. */
export function byYear(r: SalaryResult, dividends: Dividend[]): { year: string; salaryCents: number; dividendCents: number }[] {
  const out = new Map<string, { year: string; salaryCents: number; dividendCents: number }>();
  const at = (m: string) => out.get(m.slice(0, 4)) ?? { year: m.slice(0, 4), salaryCents: 0, dividendCents: 0 };
  for (const m of r.blocks.flatMap((b) => b.months)) out.set(m.month.slice(0, 4), { ...at(m.month), salaryCents: at(m.month).salaryCents + m.payCents });
  for (const d of dividends) out.set(d.month.slice(0, 4), { ...at(d.month), dividendCents: at(d.month).dividendCents + d.payCents });
  return [...out.values()].sort((a, b) => a.year.localeCompare(b.year));
}

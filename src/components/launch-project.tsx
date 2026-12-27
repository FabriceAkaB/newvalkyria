"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, CircleDashed, Copy, MapPin, Plus, X } from "lucide-react";
import { NO_SEASON, seasonOf } from "@/lib/season-budget";
import { useEffect, useMemo, useRef, useState } from "react";

import { BudgetBar, ConflictList, Field, FillGauge, Kpi, LAUNCH_CSS, SignalList, count, hoursLabel, money2, optional, parse, showCents, showNum, toCents } from "@/components/launch-project-parts";
import { Pill } from "@/components/mandalart/ui";
import {
  COST_KEYS,
  COST_PER,
  DECISIONS,
  EMPTY_INPUTS,
  FUNDING_KINDS,
  FUNDING_PER,
  FUNDING_STATUSES,
  INCLUDED_FOR,
  MAX_COACH_LINES,
  MAX_CONTINGENCY,
  MAX_COST_LINES,
  MAX_FUNDING_LINES,
  MAX_INCLUDED_ITEMS,
  MAX_SKIP_DATES,
  METHOD_FILL,
  MIN_WAGE_QC_CENTS,
  MIN_WAGE_QC_SINCE,
  PLAN_WHO,
  PROGRAM_TITLES,
  SALES_TAX_RATE,
  SEASON_CHOICES,
  STRIPE_FIXED_CENTS,
  STRIPE_PERCENT,
  monthlyCents,
  VERDICT_LABEL,
  VERDICT_TONE,
  WAGE_SUBSIDY_SHARE,
  applyProgram,
  applyVenue,
  computeLaunch,
  costKeyLabel,
  dollars,
  gapsSentence,
  GAP_LABEL,
  type GapKey,
  includedForLabel,
  marginLabel,
  normalizeInputs,
  shortDate,
  torontoDay,
  type CoachLine,
  type CostKey,
  type CostPer,
  type DecisionStatus,
  type FieldMode,
  type FundingKind,
  type FundingPer,
  type FundingStatus,
  type IncludedFor,
  type LaunchInputs,
  type PlanWho,
  type PrefillSources,
  type ProgramFormat,
  type ProgramSource
} from "@/lib/launch-calculator";
import { FICHE_STEPS, answerSignals, ficheSteps, launchPlan, nextAction, projectStage, stageLabel, whoPays, type PlanScenario } from "@/lib/launch-plan";
import type { LaunchScenario } from "@/lib/launch-scenarios-repo";
import { DAY_NAMES, DAY_SHORT, dayLabel, findConflicts, groupConflicts, hoursLabelOf, scenarioItems, scheduleInfo, scheduleSuggestion, type BusyItem, type ConflictGroup } from "@/lib/launch-schedule";
import { demandSignups, probableSignups, type Interest } from "@/lib/project-pipeline";
import type { ProjectDemand } from "@/lib/return-intents";
import { ProjectDemandCard } from "@/components/project-demand";

/** La fiche d'un projet (Lancer un projet, JP 4 déc. 2026 : « nécessaire avant le lancement de n'importe quel projet,
 *  clair et concret, structuré »). Huit étapes, de l'idée à la décision, et à droite la réponse : bonne idée ou pas, ce
 *  qui manque, la prochaine chose à faire, puis On y va / Plus tard / On laisse tomber. Le verdict se recalcule à chaque
 *  frappe (fonctions pures) ; l'enregistrement passe par /api/admin/calculateur, qui recalcule lui-même. */

// ── Formulaire (textes tapés) ⇄ entrées du calcul ───────────────

interface CoachRow {
  name: string;
  hours: string;
  hourly: string;
}
interface IncludedRow {
  label: string;
  for: IncludedFor;
  /** Vide = pas encore chiffré. */
  cost: string;
  /** null = inclus dans le prix ; sinon option payante. */
  optionPrice: string | null;
  optionShare: string;
}
interface CostRow {
  label: string;
  amount: string;
  per: CostPer;
}
interface FundingRow {
  id: string;
  kind: FundingKind;
  name: string;
  amount: string;
  per: FundingPer;
  covers: CostKey | null;
  status: FundingStatus;
  deadline: string;
  note: string;
}

interface Form {
  name: string;
  pitch: string;
  audience: string;
  format: ProgramFormat;
  season: string;
  weeks: string;
  perWeek: string;
  daysPerWeek: string;
  price: string;
  capacity: string;
  sessions: string;
  hoursPerSession: string;
  startDate: string;
  endDate: string;
  days: number[];
  startTime: string;
  endTime: string;
  location: string;
  skipDates: string[];
  presales: string;
  fieldMode: FieldMode;
  fieldHours: string;
  fieldHourly: string;
  fieldContract: string;
  coaches: CoachRow[];
  coachBudget: string;
  equipment: string;
  insurance: string;
  marketing: string;
  costs: CostRow[];
  contingency: string;
  payments: string;
  installmentFee: string;
  installmentShare: string;
  newShare: string;
  weeksPerChild: string;
  included: IncludedRow[];
  funding: FundingRow[];
  fundingNone: boolean;
  zeroOk: CostKey[];
  planWho: Record<string, PlanWho>;
  jpHours: string;
}

/** Ce que la fiche garde sans le montrer dans le formulaire : la version, la décision et le bilan (actions à part). */
type Kept = Pick<LaunchInputs, "variantOf" | "developing" | "decision" | "actuals" | "months" | "jpLed">;

function toInputs(f: Form, kept: Kept): LaunchInputs {
  // Un « 0 » tapé dans un coût vaut une confirmation : ce coût n'est plus « à remplir ».
  // (un texte qui n'est pas un nombre, ex. « ? », n'est pas un 0).
  const typedZero = (s: string) => s.trim() !== "" && Number(s.replace(/[\s  $%]/g, "").replace(",", ".")) === 0;
  const zero = new Set<CostKey>(f.zeroOk);
  if (typedZero(f.insurance)) zero.add("insurance");
  if (typedZero(f.marketing)) zero.add("marketing");
  if (typedZero(f.equipment)) zero.add("equipment");
  if (typedZero(f.fieldMode === "hourly" ? f.fieldHourly : f.fieldContract)) zero.add("field");
  if (!f.coaches.length && typedZero(f.coachBudget)) zero.add("coaches");
  return normalizeInputs({
    ...kept,
    pitch: f.pitch,
    audience: f.audience,
    format: f.format,
    season: f.season,
    weeks: parse(f.weeks),
    perWeek: parse(f.perWeek),
    daysPerWeek: f.daysPerWeek.trim() === "" ? 5 : parse(f.daysPerWeek),
    priceCents: toCents(f.price),
    capacity: parse(f.capacity),
    sessions: parse(f.sessions),
    hoursPerSession: parse(f.hoursPerSession),
    fieldMode: f.fieldMode,
    fieldHours: optional(f.fieldHours),
    fieldHourlyCents: toCents(f.fieldHourly),
    fieldContractCents: toCents(f.fieldContract),
    // Les éducateurs sont tous dans la liste : l'ancien « Nombre × taux » reste à 0.
    coachCount: 0,
    coachHours: null,
    coachHourlyCents: 0,
    coachLines: f.coaches.map((c) => ({ name: c.name, hours: optional(c.hours), hourlyCents: toCents(c.hourly) })),
    coachBudgetCents: toCents(f.coachBudget),
    equipmentCents: toCents(f.equipment),
    insuranceCents: toCents(f.insurance),
    marketingCents: toCents(f.marketing),
    costLines: f.costs.map((c) => ({ label: c.label, cents: toCents(c.amount), per: c.per })),
    contingencyPct: parse(f.contingency) / 100,
    // Vide = 1 paiement (le cas courant), pas 0 : sinon les 0,30 $ de Stripe disparaîtraient.
    paymentsPerFamily: f.payments.trim() === "" ? 1 : parse(f.payments),
    installmentFeeCents: toCents(f.installmentFee),
    installmentShare: parse(f.installmentShare) / 100,
    presales: f.presales.trim() === "" ? null : parse(f.presales),
    startDate: f.startDate || null,
    endDate: f.endDate || null,
    days: f.days,
    startTime: f.startTime || null,
    endTime: f.endTime || null,
    location: f.location,
    skipDates: f.skipDates,
    newShare: parse(f.newShare) / 100,
    includedItems: f.included.map((it) => ({
      label: it.label,
      for: it.for,
      costCents: it.cost.trim() === "" ? null : toCents(it.cost),
      optionPriceCents: it.optionPrice === null ? null : toCents(it.optionPrice),
      optionShare: parse(it.optionShare) / 100
    })),
    weeksPerChild: f.weeksPerChild.trim() === "" ? 1 : parse(f.weeksPerChild),
    jpHours: parse(f.jpHours),
    fundingLines: f.funding.map((x) => ({
      id: x.id,
      kind: x.kind,
      name: x.name,
      amountCents: toCents(x.amount),
      per: x.per,
      covers: x.per === "nature" ? x.covers : null,
      status: x.status,
      deadline: x.deadline || null,
      note: x.note
    })),
    fundingNone: f.fundingNone && !f.funding.length,
    zeroOk: [...zero],
    planWho: f.planWho
  });
}

function toForm(i: LaunchInputs, name: string): Form {
  return {
    name,
    pitch: i.pitch,
    audience: i.audience,
    format: i.format,
    season: i.season,
    weeks: i.weeks ? String(i.weeks) : "",
    perWeek: i.perWeek ? String(i.perWeek) : "",
    daysPerWeek: i.daysPerWeek === 5 ? "" : showNum(i.daysPerWeek),
    price: showCents(i.priceCents),
    capacity: i.capacity ? String(i.capacity) : "",
    sessions: i.sessions ? String(i.sessions) : "",
    hoursPerSession: i.hoursPerSession ? showNum(i.hoursPerSession) : "",
    startDate: i.startDate ?? "",
    endDate: i.endDate ?? "",
    days: i.days,
    startTime: i.startTime ?? "",
    endTime: i.endTime ?? "",
    location: i.location,
    skipDates: i.skipDates,
    presales: i.presales === null ? "" : String(i.presales),
    fieldMode: i.fieldMode,
    fieldHours: i.fieldHours === null ? "" : showNum(i.fieldHours),
    fieldHourly: showCents(i.fieldHourlyCents),
    fieldContract: showCents(i.fieldContractCents),
    coaches: coachRowsOf(i),
    coachBudget: showCents(i.coachBudgetCents),
    equipment: showCents(i.equipmentCents),
    insurance: showCents(i.insuranceCents),
    marketing: showCents(i.marketingCents),
    costs: i.costLines.map((c) => ({ label: c.label, amount: showCents(c.cents), per: c.per })),
    contingency: i.contingencyPct ? showNum(i.contingencyPct * 100) : "",
    payments: showNum(i.paymentsPerFamily),
    installmentFee: showCents(i.installmentFeeCents),
    installmentShare: i.installmentShare ? showNum(i.installmentShare * 100) : "",
    newShare: i.newShare ? showNum(i.newShare * 100) : "",
    weeksPerChild: i.weeksPerChild === 1 ? "" : showNum(i.weeksPerChild),
    included: i.includedItems.map((it) => ({
      label: it.label,
      for: it.for,
      cost: it.costCents === null ? "" : it.costCents === 0 ? "0" : showCents(it.costCents),
      optionPrice: it.optionPriceCents === null ? null : showCents(it.optionPriceCents),
      optionShare: it.optionShare ? showNum(it.optionShare * 100) : ""
    })),
    funding: i.fundingLines.map((x) => ({
      id: x.id,
      kind: x.kind,
      name: x.name,
      amount: showCents(x.amountCents),
      per: x.per,
      covers: x.covers,
      status: x.status,
      deadline: x.deadline ?? "",
      note: x.note
    })),
    fundingNone: i.fundingNone,
    zeroOk: i.zeroOk,
    planWho: i.planWho,
    jpHours: i.jpHours ? showNum(i.jpHours) : ""
  };
}

/** Lignes d'éducateurs ; une ancienne fiche (Nombre × heures × taux) devient une ligne par éducateur. */
function coachRowsOf(i: LaunchInputs): CoachRow[] {
  const toRow = (l: CoachLine): CoachRow => ({ name: l.name, hours: l.hours === null ? "" : showNum(l.hours), hourly: showCents(l.hourlyCents) });
  if (i.coachLines.length) return i.coachLines.map(toRow);
  return Array.from({ length: i.coachHourlyCents > 0 ? i.coachCount : 0 }, () => toRow({ name: "", hours: i.coachHours, hourlyCents: i.coachHourlyCents }));
}

/** « Maéva · pratique » → « Maéva » : le nom de l'éducateur d'un taux connu. */
const coachNameOf = (label: string) => label.split(" · ")[0];

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10));

/** Ce qu'on inclut le plus souvent, d'un clic. Le bulletin et la vidéo de progression ne coûtent rien de plus. */
function includedPresets(jerseyCostCents: number | null): { label: string; for: IncludedFor; cost: string }[] {
  return [
    { label: "Maillot de la saison", for: "inscrite", cost: jerseyCostCents === null ? "" : showCents(jerseyCostCents) },
    { label: "Short et bas", for: "nouvelle", cost: "" },
    { label: "Ballon", for: "nouvelle", cost: "" },
    { label: "Sac", for: "nouvelle", cost: "" },
    { label: "Bulletin de progression", for: "inscrite", cost: "0" },
    { label: "Vidéo de progression", for: "inscrite", cost: "0" },
    { label: "Photo d'équipe", for: "groupe", cost: "" },
    { label: "Cadeau de bienvenue", for: "nouvelle", cost: "" }
  ];
}

/** Un projet du sondage d'intérêt, pour relier la fiche (étape 7). */
export interface FicheProject {
  key: string;
  label: string;
  when: string;
  start: string | null;
  market: string | null;
  funding: string | null;
  dropped: string | null;
  interest: Interest | null;
  /** Filles déjà rangées par les sondages (sûres, probables, par plage) : nourrit le verdict (JP, 16 déc. 2026). */
  demand: ProjectDemand | null;
}

interface Source {
  kind: "saison" | "session";
  id: string;
  label: string;
}

class ConflictError extends Error {}

/** Message d'une fiche qui vient d'être créée, gardé une minute le temps que la page la rouvre. Un navigateur qui bloque
 *  le stockage ne fait rien perdre d'autre que ce message. */
function putFlash(id: string, text: string) {
  try {
    window.sessionStorage.setItem(`lc-flash:${id}`, JSON.stringify({ text, at: Date.now() }));
  } catch {
    // stockage bloqué
  }
}
function takeFlash(id: string): string | null {
  try {
    const k = `lc-flash:${id}`;
    const raw = window.sessionStorage.getItem(k);
    if (!raw) return null;
    window.sessionStorage.removeItem(k);
    const flash = JSON.parse(raw) as { text?: unknown; at?: unknown };
    return typeof flash.text === "string" && typeof flash.at === "number" && Date.now() - flash.at < 60_000 ? flash.text : null;
  } catch {
    return null;
  }
}

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/calculateur", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (res.status === 409) throw new ConflictError(json?.error ?? "Cette fiche a changé ailleurs : recharge la page.");
  if (!res.ok) throw new Error(json?.error ?? "Erreur réseau : réessaie.");
  return json;
}

// ── La fiche ─────────────────────────────────────────────────────

export function LaunchProject({
  today,
  sources,
  scenarios,
  scenario,
  versions,
  initialProgramKey,
  initialProjectKey,
  initialSeason,
  loadError,
  academyBusy,
  academyError,
  places,
  projects,
  jerseyCostCents
}: {
  today: string;
  sources: PrefillSources;
  /** Toutes les fiches (conflicts d'horaire, périodes déjà utilisées). */
  scenarios: LaunchScenario[];
  /** La fiche ouverte (null = nouveau projet). */
  scenario: LaunchScenario | null;
  /** Les versions du même projet (la retenue d'abord). */
  versions: LaunchScenario[];
  initialProgramKey: string | null;
  initialProjectKey: string | null;
  /** Simulation ouverte depuis l'aperçu d'une saison : sa période est déjà choisie. */
  initialSeason: string | null;
  loadError: string | null;
  academyBusy: BusyItem[];
  academyError: string | null;
  places: string[];
  projects: FicheProject[];
  jerseyCostCents: number | null;
}) {
  const router = useRouter();
  const programByKey = useMemo(() => new Map(sources.programs.map((p) => [p.key, p])), [sources.programs]);

  const [initial] = useState(() => {
    if (scenario) {
      const o = opened(scenario, programByKey);
      return { form: o.form, source: sourceOf(scenario, programByKey), programKey: scenario.sourceKind && scenario.sourceId ? `${scenario.sourceKind}:${scenario.sourceId}` : "", notice: o.notice, projectKey: scenario.projectKey };
    }
    const p = initialProgramKey ? programByKey.get(initialProgramKey) : undefined;
    if (p) return { form: toForm(applyProgram(EMPTY_INPUTS, p), p.label), source: { kind: p.kind, id: p.id, label: p.label } as Source, programKey: p.key, notice: p.note, projectKey: null as string | null };
    const proj = initialProjectKey ? projects.find((x) => x.key === initialProjectKey) : undefined;
    if (proj) return { form: toForm(normalizeInputs({ ...EMPTY_INPUTS, startDate: proj.start }), proj.label), source: null as Source | null, programKey: "", notice: null as string | null, projectKey: proj.key };
    return { form: toForm(normalizeInputs({ ...EMPTY_INPUTS, season: initialSeason ?? "" }), ""), source: null as Source | null, programKey: "", notice: null as string | null, projectKey: null as string | null };
  });
  const [form, setForm] = useState<Form>(initial.form);
  const [saved, setSaved] = useState<LaunchScenario | null>(scenario);
  /** Projet du sondage à relier au premier enregistrement (nouvelle fiche ouverte depuis « Chiffrer »). */
  const [pendingProjectKey, setPendingProjectKey] = useState<string | null>(scenario ? null : initial.projectKey);
  const [source, setSource] = useState<Source | null>(initial.source);
  const [programKey, setProgramKey] = useState(initial.programKey);
  const [venueId, setVenueId] = useState("");
  const [notice, setNotice] = useState<string | null>(initial.notice);
  const [venueNotice, setVenueNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dropReason, setDropReason] = useState<string | null>(null);
  const [skipDraft, setSkipDraft] = useState("");
  const [active, setActive] = useState(FICHE_STEPS[0].anchor);

  const kept: Kept = useMemo(
    () => ({ variantOf: saved?.inputs.variantOf ?? null, developing: saved?.inputs.developing ?? true, decision: saved?.inputs.decision ?? null, actuals: saved?.inputs.actuals ?? null, months: saved?.inputs.months ?? 0, jpLed: saved?.inputs.jpLed ?? false }),
    [saved]
  );
  const inputs = useMemo(() => toInputs(form, kept), [form, kept]);
  const r = useMemo(() => computeLaunch(inputs, today), [inputs, today]);
  // Repère « rien à enregistrer » : la fiche enregistrée, passée par le même formulaire.
  const baseline = useMemo(() => (saved ? JSON.stringify(toInputs(toForm(saved.inputs, saved.name), kept)) : null), [saved, kept]);
  const dirty =
    !saved ||
    baseline !== JSON.stringify(inputs) ||
    saved.name !== form.name.trim() ||
    (source?.kind ?? null) !== saved.sourceKind ||
    (source?.id ?? null) !== saved.sourceId;
  const projectKey = saved ? saved.projectKey : pendingProjectKey;
  const project = projectKey ? projects.find((p) => p.key === projectKey) ?? null : null;
  const demand0 = project?.demand ?? null;
  // Le prix tapé dans la fiche remplace celui de la grille (la réinscription garde le prix de chaque fille).
  const demand =
    demand0 && inputs.priceCents > 0 && demand0.key !== "saison-2027-2028"
      ? { ...demand0, priceCents: inputs.priceCents, priceNote: "prix de cette fiche", promisedCents: demand0.girls.sure * inputs.priceCents, probableCents: demand0.girls.probable * inputs.priceCents }
      : demand0;
  // Filles rangées par les sondages : une sûre compte entière, une probable pour moitié ; sinon la moitié des « oui ».
  const probable = demand ? demandSignups(demand.girls, inputs.capacity || undefined) : project?.interest ? probableSignups(project.interest, inputs.capacity || undefined) : null;
  const promised = demand ? demand.girls.sure : null;
  const plan: PlanScenario = { id: saved?.id ?? "nouveau", name: form.name.trim(), inputs, results: r, checks: saved?.checks ?? {}, projectKey };
  const steps = ficheSteps(plan);
  const signals = answerSignals(plan, probable, demand ? { sure: demand.girls.sure, probable: demand.girls.probable } : null);
  const stage = projectStage(plan, today);
  const next = nextAction(plan, today);
  const planSteps = launchPlan(plan);
  const decision = inputs.decision;
  const isVariant = Boolean(inputs.variantOf);

  // Une page quittée avec des changements pas enregistrés : le navigateur demande d'abord.
  useEffect(() => {
    if (!dirty || (!saved && form === initial.form)) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saved, form, initial]);

  // L'étape à l'écran : pour la barre des étapes (et « Étape X sur 8 » au téléphone).
  useEffect(() => {
    const els = FICHE_STEPS.map((s) => document.getElementById(s.anchor)).filter((x): x is HTMLElement => !!x);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-80px 0px -55% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setMsg(null);
  };
  function patchRow<K extends "coaches" | "included" | "costs" | "funding">(k: K, idx: number, patch: Partial<Form[K][number]>) {
    setForm((f) => ({ ...f, [k]: (f[k] as Form[K][number][]).map((row, j) => (j === idx ? { ...row, ...patch } : row)) }));
    setMsg(null);
  }
  function addRow<K extends "coaches" | "included" | "costs" | "funding">(k: K, row: Form[K][number], max: number) {
    setForm((f) => ((f[k] as unknown[]).length >= max ? f : { ...f, [k]: [...(f[k] as Form[K][number][]), row], ...(k === "funding" ? { fundingNone: false } : {}) }));
    setMsg(null);
  }
  function removeRow(k: "coaches" | "included" | "costs" | "funding", idx: number) {
    setForm((f) => ({ ...f, [k]: (f[k] as unknown[]).filter((_, j) => j !== idx) }));
    setMsg(null);
  }
  function toggleZero(k: CostKey) {
    setForm((f) => {
      const on = f.zeroOk.includes(k);
      const clear = (s: string) => (on && s.trim() === "0" ? "" : s);
      return {
        ...f,
        zeroOk: on ? f.zeroOk.filter((x) => x !== k) : [...f.zeroOk, k],
        ...(k === "insurance" ? { insurance: clear(f.insurance) } : {}),
        ...(k === "marketing" ? { marketing: clear(f.marketing) } : {})
      };
    });
    setMsg(null);
  }
  function toggleDay(d: number) {
    setForm((f) => ({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort((a, b) => a - b) }));
    setMsg(null);
  }
  function addSkip() {
    if (!skipDraft) return;
    setForm((f) => (f.skipDates.includes(skipDraft) || f.skipDates.length >= MAX_SKIP_DATES ? f : { ...f, skipDates: [...f.skipDates, skipDraft].sort() }));
    setSkipDraft("");
    setMsg(null);
  }

  // Horaire : séances placées, chiffres à reprendre et conflits avec l'académie et les autres projets.
  const info = useMemo(() => scheduleInfo(inputs), [inputs]);
  const suggestion = useMemo(() => scheduleSuggestion(inputs), [inputs]);
  const conflictGroups = useMemo(() => {
    if (!info.complete) return [] as ConflictGroup[];
    const selfId = saved?.id ?? "fiche-en-cours";
    const mine = scenarioItems({ id: selfId, name: form.name.trim() || "Ce projet", inputs }).filter((x) => x.date >= today);
    const others = scenarios.filter((x) => x.id !== saved?.id).flatMap((x) => scenarioItems(x));
    const first = mine[0]?.date ?? "";
    const last = mine[mine.length - 1]?.date ?? "";
    const near = [...academyBusy, ...others].filter((x) => x.date >= first && x.date <= last);
    return groupConflicts(findConflicts([...mine, ...near], { onlyGroup: selfId }));
  }, [info.complete, inputs, saved?.id, form.name, scenarios, academyBusy, today]);

  function applySchedule() {
    if (!suggestion) return;
    setForm((f) => ({
      ...f,
      ...(suggestion.sessions !== undefined ? { sessions: String(suggestion.sessions) } : {}),
      ...(suggestion.weeks !== undefined ? { weeks: String(suggestion.weeks) } : {}),
      ...(suggestion.daysPerWeek !== undefined ? { daysPerWeek: suggestion.daysPerWeek === 5 ? "" : showNum(suggestion.daysPerWeek) } : {}),
      ...(suggestion.hoursPerSession !== undefined ? { hoursPerSession: showNum(suggestion.hoursPerSession) } : {})
    }));
    setMsg(null);
  }

  function chooseProgram(key: string) {
    setProgramKey(key);
    const p = programByKey.get(key);
    if (!p) {
      setNotice(source ? `La fiche n'est plus reliée à ${source.label} : les chiffres restent.` : null);
      setSource(null);
      return;
    }
    const autoName = !form.name.trim() || form.name === source?.label;
    setForm((f) => ({ ...toForm(applyProgram(toInputs(f, kept), p), autoName ? p.label : f.name), pitch: f.pitch, audience: f.audience }));
    setSource({ kind: p.kind, id: p.id, label: p.label });
    setNotice(p.note);
    setMsg(null);
  }

  function chooseVenue(id: string) {
    setVenueId(id);
    const v = sources.venues.find((x) => x.id === id);
    if (!v) {
      setVenueNotice(null);
      return;
    }
    setForm((f) => toForm(applyVenue(toInputs(f, kept), v), f.name));
    setVenueNotice(`${v.label} : ${dollars(v.totalCents)} pour ${hoursLabel(v.hours)}, soit ${money2(v.hourlyCents)} de l'heure ${v.taxIncluded ? "(taxes incluses)" : "(avant taxes)"}. « Contrat complet » compte tout le contrat.`);
    setMsg(null);
  }

  /** Fiche créée pendant cette action : la page la rouvre (nouvelle adresse), le message doit la suivre. */
  const createdId = useRef<string | null>(null);
  /** Où aller une fois l'action finie (une seule navigation, après tous les appels) : la nouvelle adresse d'une fiche
   *  créée, une autre version, ou Mes projets après une suppression. */
  const nav = useRef<{ url: string; replace: boolean } | null>(null);

  /** Après chaque enregistrement ou action : la fiche à jour, et l'adresse qui la rouvre. Une fiche créée change
   *  d'adresse (?scenario=<id>) par le routeur à la fin de l'action : recharger la page rouvre alors cette fiche au
   *  lieu d'en recréer une deuxième. */
  function adopt(s: LaunchScenario) {
    setSaved(s);
    setPendingProjectKey(null);
    if (typeof window !== "undefined" && new URL(window.location.href).searchParams.get("scenario") !== s.id) {
      createdId.current = s.id;
      nav.current = { url: `/admin/lancement/projet?scenario=${s.id}`, replace: true };
    }
  }

  // Le message d'une fiche qui vient d'être créée la suit sur sa nouvelle adresse (la page la rouvre).
  useEffect(() => {
    if (!scenario) return;
    const flash = takeFlash(scenario.id);
    if (flash) setMsg({ ok: true, text: flash });
  }, [scenario]);

  async function run(label: string, fn: () => Promise<string | null>) {
    setBusy(label);
    setMsg(null);
    createdId.current = null;
    nav.current = null;
    let ok = false;
    try {
      const text = await fn();
      ok = true;
      if (text) {
        setMsg({ ok: true, text });
        if (createdId.current) putFlash(createdId.current, text);
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Erreur" });
    } finally {
      // Même après une erreur, une fiche déjà créée prend son adresse (sinon un rechargement la recréerait).
      // (lu après coup : fn() a pu le remplir ; TypeScript ne le voit pas à travers l'appel)
      const to = nav.current as { url: string; replace: boolean } | null;
      if (to) {
        if (to.replace) router.replace(to.url, { scroll: false });
        else router.push(to.url);
      } else if (ok) router.refresh();
      setBusy(null);
    }
  }

  /** `base` : la fiche telle qu'elle est en base (par défaut la dernière connue), pour le contrôle « modifiée ailleurs ». */
  async function doSave(base: LaunchScenario | null = saved): Promise<LaunchScenario> {
    const name = form.name.trim() || `Projet du ${shortDate(today)}`;
    const res = await post({
      action: "save",
      id: base?.id ?? null,
      name,
      sourceKind: source?.kind ?? null,
      sourceId: source?.id ?? null,
      ...(base ? { expectedUpdatedAt: base.updatedAt } : pendingProjectKey ? { projectKey: pendingProjectKey } : {}),
      inputs
    });
    setForm((f) => ({ ...f, name }));
    setNotice((n) => (n?.startsWith("Inscrites à ce jour mises à jour") ? null : n));
    adopt(res.scenario);
    if (res.movedFrom) setMsg({ ok: true, text: `Le sondage était relié à « ${res.movedFrom} » : il est maintenant relié à cette fiche.` });
    return res.scenario as LaunchScenario;
  }

  const save = () => run("save", async () => (await doSave(), saved ? "Fiche enregistrée." : "Fiche créée. Elle apparaît dans Mes projets."));

  const saveAsVersion = () =>
    run("version", async () => {
      const main = inputs.variantOf ?? saved?.id;
      if (!main) return null;
      const base = form.name.trim() || "Projet";
      const res = await post({ action: "save", id: null, name: `${base} (autre version)`, sourceKind: source?.kind ?? null, sourceId: source?.id ?? null, inputs: { ...inputs, variantOf: main } });
      nav.current = { url: `/admin/lancement/projet?scenario=${res.scenario.id}`, replace: false };
      return null;
    });

  /** Refaire ce programme une autre saison (JP, 8 déc. 2026 : « copier-coller ceux de l'année dernière ») : une fiche
   *  neuve, pas une version, avec les mêmes chiffres, sans période, sans dates, sans décision ni résultats. */
  const copyForSeason = () =>
    run("copie", async () => {
      const base = form.name.trim() || "Projet";
      const res = await post({
        action: "save",
        id: null,
        name: `${base} (copie)`,
        sourceKind: source?.kind ?? null,
        sourceId: source?.id ?? null,
        inputs: { ...inputs, variantOf: null, decision: null, actuals: null, season: "", startDate: null, endDate: null, skipDates: [] }
      });
      nav.current = { url: `/admin/lancement/projet?scenario=${res.scenario.id}`, replace: false };
      return null;
    });

  const decide = (status: DecisionStatus | null, note = "") =>
    run("decide", async () => {
      if (status === "go" || !saved) {
        // Les chiffres tapés comptent pour « On y va » : la fiche s'enregistre d'abord.
        const current = !saved || dirty ? await doSave() : saved;
        adopt((await post({ action: "decide", id: current.id, status, note })).scenario);
      } else {
        // Plus tard, On laisse tomber, Revenir : la décision d'abord, puis les changements par-dessus. Enregistrer
        // d'abord sous « On y va » pourrait placer une étape (et écrire à Christine) juste avant de la fermer.
        const res = await post({ action: "decide", id: saved.id, status, note });
        adopt(res.scenario);
        if (dirty) await doSave(res.scenario);
      }
      setDropReason(null);
      return status === "go"
        ? "On y va : le plan de lancement est dans les tâches (Mes tâches, Ma journée)."
        : status === "reporte"
          ? "Reporté : le projet sort du calendrier et du plan de saison, ses tâches sont fermées."
          : status === "annule"
            ? "Laissé tomber, avec la raison : ses tâches sont fermées."
            : "Décision retirée.";
    });

  const check = (key: string, done: boolean) =>
    run(`check:${key}`, async () => {
      if (!saved) return null;
      const res = await post({ action: "check", id: saved.id, key, done });
      adopt(res.scenario);
      return null;
    });

  const link = (key: string | null) =>
    run("link", async () => {
      if (!saved) {
        setPendingProjectKey(key);
        return null;
      }
      const res = await post({ action: "link", id: saved.id, projectKey: key });
      adopt(res.scenario);
      return res.movedFrom ? `Relié. Le sondage quitte la fiche « ${res.movedFrom} ».` : key ? "Fiche reliée au sondage." : "Fiche détachée du sondage.";
    });

  const retain = () =>
    run("retain", async () => {
      if (!saved) return null;
      const res = await post({ action: "retain", id: saved.id });
      adopt(res.scenario);
      return "Cette version est maintenant la version retenue.";
    });

  const remove = () => {
    if (!saved) return;
    if (!confirm(`Supprimer la fiche « ${saved.name} » ? Ses tâches ouvertes seront fermées. Cette action est définitive.`)) return;
    void run("delete", async () => {
      await post({ action: "delete", id: saved.id });
      nav.current = { url: "/admin/lancement", replace: false };
      return null;
    });
  };

  const [actuals, setActuals] = useState(() => ({
    signups: saved?.inputs.actuals?.signups != null ? String(saved.inputs.actuals.signups) : "",
    revenue: showCents(saved?.inputs.actuals?.revenueCents ?? 0),
    cost: showCents(saved?.inputs.actuals?.costCents ?? 0),
    lesson: saved?.inputs.actuals?.lesson ?? ""
  }));
  const saveActuals = () =>
    run("actuals", async () => {
      if (!saved) return null;
      const res = await post({
        action: "actuals",
        id: saved.id,
        actuals: { signups: actuals.signups.trim() === "" ? null : Math.round(parse(actuals.signups)), revenueCents: actuals.revenue.trim() === "" ? null : toCents(actuals.revenue), costCents: actuals.cost.trim() === "" ? null : toCents(actuals.cost), lesson: actuals.lesson.trim() }
      });
      adopt(res.scenario);
      return "Bilan enregistré.";
    });

  const groups = useMemo(() => {
    const m = new Map<string, ProgramSource[]>();
    for (const p of sources.programs) m.set(p.group, [...(m.get(p.group) ?? []), p]);
    return [...m.entries()];
  }, [sources.programs]);
  const periodChoices = useMemo(() => [...new Set([...SEASON_CHOICES, ...scenarios.map((x) => x.inputs.season?.trim()).filter((x): x is string => !!x)])], [scenarios]);
  const tone = VERDICT_TONE[r.verdict];
  const toneColor = r.ready ? `var(--adm-${tone})` : "var(--adm-text)";
  const line = (k: string) => r.fixedLines.find((l) => l.key === k);
  const programHours = r.programHours;
  const coachHoursTotal = r.coachPay.reduce((t, c) => t + c.hours, 0);
  const wageSubsidyCents = Math.round(coachHoursTotal * MIN_WAGE_QC_CENTS * WAGE_SUBSIDY_SHARE);
  const includedRows = form.included.map((it, idx) => ({ it, idx })).filter((x) => x.it.optionPrice === null);
  const optionRows = form.included.map((it, idx) => ({ it, idx })).filter((x) => x.it.optionPrice !== null);
  const forChoices = INCLUDED_FOR.filter((x) => !x.campOnly || inputs.format === "camp");
  const presets = includedPresets(jerseyCostCents);
  const activeIdx = Math.max(0, FICHE_STEPS.findIndex((s) => s.anchor === active));
  const nextStep = FICHE_STEPS[activeIdx + 1];
  const doneCount = steps.filter((s) => s.done).length;
  const showBilan = decision?.status === "go" && !!inputs.startDate && today >= inputs.startDate;
  const p70 = r.scenarios.find((s) => s.key === "pessimistic");

  const stepHead = (key: (typeof FICHE_STEPS)[number]["key"], sub: string) => {
    const st = steps.find((s) => s.key === key)!;
    return (
      <>
        <div className="lc-step-head">
          <span className="lc-step-n" data-done={String(st.done)} aria-label={st.done ? `Étape ${st.n} finie` : `Étape ${st.n}`}>
            {st.done ? <Check size={16} aria-hidden="true" /> : st.n}
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 className="mda-h2">{st.title}</h2>
            <p className="mda-sub" style={{ margin: "2px 0 0" }}>{sub}</p>
            {st.todo ? (
              <p className="lc-todo">
                <CircleDashed size={14} aria-hidden="true" />
                {st.todo}
              </p>
            ) : null}
          </div>
        </div>
      </>
    );
  };

  const zeroChip = (k: CostKey) => {
    const l = line(k);
    if (!l || l.cents > 0 || l.coveredBy) return null;
    const on = form.zeroOk.includes(k);
    return (
      <button type="button" className="lc-chip lc-zero" aria-pressed={on} onClick={() => toggleZero(k)}>
        {on ? <Check size={14} aria-hidden="true" /> : null}
        Rien à payer pour {k in GAP_LABEL ? GAP_LABEL[k as GapKey] : costKeyLabel(k).toLowerCase()} (0 $)
      </button>
    );
  };

  const homeSeason = saved ? seasonOf(saved.inputs) : initialSeason;
  const home = homeSeason && homeSeason !== NO_SEASON ? { href: `/admin/lancement/saison?saison=${encodeURIComponent(homeSeason)}`, label: `Aperçu ${homeSeason}` } : { href: "/admin/lancement/saison", label: "Aperçu du lancement" };
  const saveLabel = busy === "save" ? "Enregistrement…" : saved ? (dirty ? "Enregistrer" : "Enregistré") : "Créer la fiche";

  return (
    <div className="lc">
      <style>{LAUNCH_CSS}</style>

      <header className="lc-head">
        {/* De vrais liens : une fiche pas enregistrée demande avant de partir. */}
        <nav className="lc-back" aria-label="Retour">
          <a href={home.href}>
            <ArrowLeft size={16} aria-hidden="true" /> {home.label}
          </a>
          <a href="/admin/lancement">Mes projets</a>
        </nav>
        <p className="mda-eyebrow">Lancer un projet · fiche{isVariant ? " · autre version" : ""}</p>
        <h1 className="mda-h1" style={{ margin: 0 }}>{form.name.trim() || "Nouveau projet"}</h1>
        <div className="lc-head-meta">
          <Pill tone={stage === "a-completer" ? undefined : stage === "ecarte" ? "bad" : stage === "reporte" ? "warn" : "accent"}>{stageLabel(stage)}</Pill>
          <span>{inputs.season.trim() || "Période à choisir"}</span>
          <span aria-hidden="true">·</span>
          <span>Qui paie : {whoPays(inputs)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {doneCount} étape{doneCount > 1 ? "s" : ""} sur 8
          </span>
        </div>
        {kept.developing ? <p className="lc-hint" style={{ margin: "8px 0 0" }}>Simulation : elle ne change pas les chiffres de la saison. Elle s’ajoute quand tu cliques « On y va » ici, ou « Compter dans la saison » dans l’aperçu.</p> : null}
      </header>

      {loadError ? (
        <p className="mda-card" role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>
          Les autres fiches n’ont pas pu être chargées ({loadError}). La fiche fonctionne quand même ; les conflits avec les autres projets ne sont pas vérifiés.
        </p>
      ) : null}

      <div className="lc-layout">
        <div className="lc-col">
          <nav className="lc-nav" aria-label="Étapes de la fiche">
            {steps.map((s) => (
              <a key={s.key} href={`#${s.anchor}`} aria-current={active === s.anchor ? "step" : undefined}>
                {s.done ? <Check size={14} aria-label="finie" /> : <span aria-hidden="true">{s.n}.</span>}
                {s.title}
              </a>
            ))}
          </nav>
          <div className="lc-nav-mobile">
            <span>
              Étape {activeIdx + 1} sur 8 · {FICHE_STEPS[activeIdx].title}
            </span>
            {nextStep ? (
              <a href={`#${nextStep.anchor}`}>
                Suivante
                <ChevronRight size={16} aria-hidden="true" />
              </a>
            ) : null}
          </div>

          {/* 1. L'idée */}
          <section className="mda-card lc-step" id="lc-idee">
            {stepHead("idee", "Ce qu’on vend, à qui, et quand. La période range le projet dans sa saison et dans le calendrier.")}
            <div className="lc-fields" style={{ marginTop: 16 }}>
              <div className="lc-field" data-wide="">
                <label className="lc-field-label" htmlFor="lc-title">Nom du projet</label>
                <div className="lc-chips" role="group" aria-label="Choisir un nom">
                  {PROGRAM_TITLES.map((x) => (
                    <button key={x} type="button" className="lc-chip" aria-pressed={form.name.trim() === x} onClick={() => set("name")(x)}>
                      {x}
                    </button>
                  ))}
                </div>
                <span className="lc-input-wrap" style={{ maxWidth: 480 }}>
                  <input id="lc-title" className="admin-input" value={form.name} placeholder="Ou un nom à toi, ex. Camp des Fêtes" onChange={(e) => set("name")(e.target.value)} autoComplete="off" maxLength={120} />
                </span>
              </div>
              <label className="lc-field" data-wide="">
                <span className="lc-field-label">Promesse en une phrase</span>
                <textarea className="admin-input lc-area" value={form.pitch} maxLength={300} placeholder="Ex. Une semaine de soccer au féminin, du lundi au vendredi, avec des éducatrices formées à la méthode Valkyria." onChange={(e) => set("pitch")(e.target.value)} />
                <span className="lc-hint">Ce que la famille achète, dit simplement. Elle servira à la page d’inscription et à la vente.</span>
              </label>
              <Field label="Pour qui" value={form.audience} onChange={set("audience")} inputMode="text" placeholder="Ex. Filles de 7 à 12 ans, tous niveaux" maxLength={120} wide />
              <div className="lc-field" data-wide="">
                <span className="lc-field-label" id="lc-season-label">Période</span>
                <div className="lc-chips" role="group" aria-labelledby="lc-season-label">
                  {periodChoices.map((x) => (
                    <button key={x} type="button" className="lc-chip" aria-pressed={form.season.trim() === x} onClick={() => set("season")(form.season.trim() === x ? "" : x)}>
                      {x}
                    </button>
                  ))}
                </div>
                <span className="lc-input-wrap" style={{ maxWidth: 320 }}>
                  <input aria-labelledby="lc-season-label" className="admin-input" value={form.season} placeholder="Autre période, ex. Printemps 2028" onChange={(e) => set("season")(e.target.value)} autoComplete="off" maxLength={40} />
                </span>
              </div>
              <div className="lc-field" data-wide="">
                <span className="lc-field-label">Format</span>
                <div className="lc-seg" role="group" aria-label="Format du projet">
                  <button type="button" aria-pressed={form.format === "program"} onClick={() => set("format")("program")}>
                    Programme
                  </button>
                  <button type="button" aria-pressed={form.format === "camp"} onClick={() => set("format")("camp")}>
                    Camp à la semaine
                  </button>
                </div>
                <span className="lc-hint">
                  {form.format === "camp" ? "Camps de jour et semaines de haute performance : des semaines, un maximum d’enfants par semaine, un prix par semaine." : "Saison, session ou programme à dates fixes : un groupe, un prix pour tout le programme."}
                </span>
              </div>
              <label className="lc-field" data-wide="">
                <span className="lc-field-label">Partir d’un programme qui existe</span>
                <select className="admin-input lc-select" value={programKey} onChange={(e) => chooseProgram(e.target.value)}>
                  <option value="">Aucun : nouveau projet</option>
                  {groups.map(([group, list]) => (
                    <optgroup key={group} label={group}>
                      {list.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.label} · {dollars(p.priceCents)}
                          {p.capacity ? ` · ${count(p.capacity, "place")}` : ""}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <span className="lc-hint">{notice ?? "Reprend le prix, les places, les séances, les inscrites à ce jour et la date de début."}</span>
              </label>
            </div>
            {saved ? (
              <div className="lc-block">
                <div className="lc-block-head">
                  <h3 className="lc-block-title">Versions</h3>
                  <button type="button" className="admin-btn-ghost" style={{ minHeight: 40, padding: "0 14px", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={saveAsVersion} disabled={busy !== null}>
                    <Plus size={16} aria-hidden="true" />
                    {busy === "version" ? "Création…" : "Nouvelle version"}
                  </button>
                  <button type="button" className="admin-btn-ghost" style={{ minHeight: 40, padding: "0 14px", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={copyForSeason} disabled={busy !== null}>
                    <Copy size={16} aria-hidden="true" />
                    {busy === "copie" ? "Copie…" : "Copier pour une autre saison"}
                  </button>
                </div>
                <p className="lc-hint" style={{ margin: 0 }}>Pour essayer un autre prix ou d’autres coûts sans toucher à celle-ci. Seule la version retenue compte dans le calendrier et le plan de saison. « Copier pour une autre saison » crée une fiche neuve avec les mêmes chiffres : il reste à choisir la période et les dates.</p>
                {versions.length > 1 ? (
                  <ul className="lc-versions">
                    {versions.map((v) => (
                      <li key={v.id}>
                        <span style={{ minWidth: 0 }}>
                          {v.id === saved.id ? <strong>{v.name}</strong> : <a href={`/admin/lancement/projet?scenario=${v.id}`}>{v.name}</a>}
                          <span className="lc-hint" style={{ display: "block" }}>
                            {v.inputs.variantOf ? "Autre version" : "Version retenue"} · {dollars(v.inputs.priceCents)} · {v.results.ready ? `${VERDICT_LABEL[v.results.verdict]}, ${marginLabel(v.results.margin70)} à 70 %` : "pas de verdict"}
                          </span>
                        </span>
                        {v.id === saved.id && v.inputs.variantOf ? (
                          <button type="button" className="admin-btn-ghost" style={{ minHeight: 40, padding: "0 14px" }} onClick={retain} disabled={busy !== null || dirty}>
                            Retenir cette version
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {isVariant && dirty ? <p className="lc-hint" style={{ margin: 0 }}>Enregistre d’abord tes changements pour retenir cette version.</p> : null}
              </div>
            ) : null}
          </section>

          {/* 2. Quand et où */}
          <section className="mda-card lc-step" id="lc-horaire">
            {stepHead("quand", "Les jours et les heures remplissent le calendrier de l’année et montrent les conflits avec l’académie et les autres projets.")}
            <p style={{ margin: "8px 0 0" }}>
              <a className="lc-link" href="/admin/lancement/calendrier">
                <CalendarDays size={16} aria-hidden="true" />
                Calendrier des projets
              </a>
            </p>
            <div className="lc-fields" style={{ marginTop: 8 }}>
              <Field label="Date de début" type="date" value={form.startDate} onChange={set("startDate")} inputMode="text" hint={r.presalesCheckDate ? `Préventes vérifiées le ${shortDate(r.presalesCheckDate)}` : "Le plan de lancement se date d’après elle"} />
              <Field label="Date de fin" type="date" value={form.endDate} onChange={set("endDate")} inputMode="text" hint="Dernière séance" />
              <div className="lc-field" data-wide="">
                <span className="lc-field-label" id="lc-days-label">Jours</span>
                <div className="lc-seg lc-days" role="group" aria-labelledby="lc-days-label">
                  {DAY_SHORT.map((d, idx) => (
                    <button key={d} type="button" aria-pressed={form.days.includes(idx + 1)} aria-label={DAY_NAMES[idx]} onClick={() => toggleDay(idx + 1)}>
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <Field label="Heure de début" type="time" value={form.startTime} onChange={set("startTime")} inputMode="text" />
              <Field label="Heure de fin" type="time" value={form.endTime} onChange={set("endTime")} inputMode="text" hint={info.hoursPerSession !== null ? `= ${hoursLabelOf(info.hoursPerSession)} par séance` : undefined} />
              <label className="lc-field" data-wide="">
                <span className="lc-field-label">Lieu</span>
                <span className="lc-input-wrap">
                  <input className="admin-input" list="lc-places" value={form.location} placeholder="Ex. Centre multisports de Rosemère" onChange={(e) => set("location")(e.target.value)} autoComplete="off" maxLength={120} />
                </span>
                <span className="lc-hint">Le même nom que dans l’horaire de l’académie : un terrain pris deux fois à la même heure se voit tout de suite.</span>
                <datalist id="lc-places">
                  {places.map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
              </label>
              {form.format === "camp" ? (
                <>
                  <Field label="Semaines" value={form.weeks} onChange={set("weeks")} placeholder="0" inputMode="numeric" />
                  <Field label="Jours par semaine" value={form.daysPerWeek} onChange={set("daysPerWeek")} placeholder="5" />
                  <Field label="Heures par jour" unit="h" value={form.hoursPerSession} onChange={set("hoursPerSession")} placeholder="0" hint={programHours ? `= ${hoursLabel(programHours)} de camp` : "Ex. 7 pour 9 h à 16 h"} />
                </>
              ) : (
                <>
                  <Field label="Séances" value={form.sessions} onChange={set("sessions")} placeholder="0" inputMode="numeric" />
                  <Field label="Durée d’une séance" unit="h" value={form.hoursPerSession} onChange={set("hoursPerSession")} placeholder="0" hint={programHours ? `= ${hoursLabel(programHours)} de programme` : "Ex. 1,5 pour 1 h 30"} />
                </>
              )}
              <div className="lc-field" data-wide="">
                <span className="lc-field-label">Dates sans séance</span>
                <div className="lc-skip">
                  <span className="lc-input-wrap">
                    <input className="admin-input" type="date" aria-label="Date sans séance" value={skipDraft} min={form.startDate || undefined} max={form.endDate || undefined} onChange={(e) => setSkipDraft(e.target.value)} />
                  </span>
                  <button type="button" className="admin-btn-ghost" onClick={addSkip} disabled={!skipDraft || form.skipDates.length >= MAX_SKIP_DATES}>
                    Ajouter
                  </button>
                </div>
                {form.skipDates.length ? (
                  <div className="lc-chips">
                    {form.skipDates.map((d) => (
                      <button key={d} type="button" className="lc-chip" onClick={() => set("skipDates")(form.skipDates.filter((x) => x !== d))} aria-label={`Retirer le ${dayLabel(d)}`}>
                        {dayLabel(d)}
                        <X size={14} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                ) : null}
                <span className="lc-hint">Fêtes, relâche, congés : ces jours-là, aucune séance.</span>
              </div>
            </div>

            {info.label || info.issues.length ? (
              <div className="lc-sched">
                {info.label ? (
                  <p className="lc-sched-line">
                    <CalendarDays size={16} aria-hidden="true" />
                    <span>
                      {info.label}
                      {info.complete && info.hoursPerSession !== null ? ` · ${hoursLabel(info.totalHours)} de terrain` : ""}
                      {info.skipped ? ` · ${count(info.skipped, "date")} sans séance` : ""}
                    </span>
                  </p>
                ) : null}
                {info.label ? (
                  <p className="lc-sched-line" data-tone={inputs.location ? undefined : "warn"}>
                    <MapPin size={16} aria-hidden="true" />
                    <span>{inputs.location || "Lieu à choisir : sans lieu, la réservation ne peut pas se faire."}</span>
                  </p>
                ) : null}
                {info.truncated ? <p className="lc-hint" style={{ margin: 0 }}>Horaire coupé à {info.dates.length} séances.</p> : null}
                {info.issues.map((x) => (
                  <p key={x} className="lc-sched-line" data-tone="warn">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{x}</span>
                  </p>
                ))}
                {suggestion ? (
                  <div className="lc-suggest">
                    <span>
                      {inputs.format === "camp"
                        ? `L’horaire donne ${count(info.weeks, "semaine")} de ${showNum(Math.round((info.dates.length / Math.max(1, info.weeks)) * 100) / 100)} jour${info.dates.length / Math.max(1, info.weeks) > 1 ? "s" : ""}${info.hoursPerSession !== null ? ` et ${hoursLabelOf(info.hoursPerSession)} par jour` : ""} ; le calcul compte ${count(inputs.weeks, "semaine")} de ${showNum(inputs.daysPerWeek)} jour${inputs.daysPerWeek > 1 ? "s" : ""} et ${hoursLabelOf(inputs.hoursPerSession)} par jour.`
                        : `L’horaire donne ${count(info.dates.length, "séance")}${info.hoursPerSession !== null ? ` de ${hoursLabelOf(info.hoursPerSession)}` : ""} ; le calcul compte ${count(inputs.sessions, "séance")} de ${hoursLabelOf(inputs.hoursPerSession)}.`}
                    </span>
                    <button type="button" className="admin-btn-ghost" onClick={applySchedule}>
                      Utiliser l’horaire dans le calcul
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {info.complete ? <ConflictList groups={conflictGroups} academyError={academyError} projectsError={loadError} /> : null}
          </section>

          {/* 3. Ce que la famille reçoit */}
          <section className="mda-card lc-step" id="lc-inclus">
            {stepHead("recoit", "Tout ce qui est compris dans le prix, avec son coût pour l’académie. Les options payantes se montrent à part.")}
            <div className="lc-block">
              <div className="lc-block-head">
                <h3 className="lc-block-title">Inclus dans le prix</h3>
                <span className="lc-amount">{r.includedPerSignupCents ? `${money2(r.includedPerSignupCents)} par inscrite` : ""}</span>
              </div>
              <div className="lc-chips" aria-label="Ajouter un article courant">
                {presets.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="lc-chip"
                    aria-pressed={form.included.some((x) => x.label.trim() === p.label)}
                    disabled={form.included.length >= MAX_INCLUDED_ITEMS || form.included.some((x) => x.label.trim() === p.label)}
                    onClick={() => addRow("included", { label: p.label, for: p.for, cost: p.cost, optionPrice: null, optionShare: "" }, MAX_INCLUDED_ITEMS)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {p.label}
                  </button>
                ))}
              </div>
              {includedRows.length ? (
                <ul className="lc-rows">
                  <li className="lc-row lc-row-incl lc-row-head" aria-hidden="true">
                    <span>Article ou service</span>
                    <span>Pour qui</span>
                    <span className="r">Coût</span>
                    <span />
                  </li>
                  {includedRows.map(({ it, idx }) => (
                    <li key={idx} className="lc-row lc-row-incl">
                      <input className="admin-input" aria-label={`Article ${idx + 1}`} value={it.label} placeholder="Ex. Gourde" maxLength={60} onChange={(e) => patchRow("included", idx, { label: e.target.value })} />
                      <select className="admin-input" aria-label={`Pour qui : ${it.label || `article ${idx + 1}`}`} value={it.for} onChange={(e) => patchRow("included", idx, { for: e.target.value as IncludedFor })}>
                        {forChoices.map((f) => (
                          <option key={f.key} value={f.key}>
                            {includedForLabel(f.key, inputs.format)}
                          </option>
                        ))}
                      </select>
                      <span className="lc-input-wrap" data-unit="1">
                        <input className="admin-input" aria-label={`Coût de ${it.label || `l'article ${idx + 1}`}`} inputMode="decimal" value={it.cost} placeholder="à chiffrer" onChange={(e) => patchRow("included", idx, { cost: e.target.value })} />
                        <span className="lc-unit">$</span>
                      </span>
                      <button type="button" className="lc-icon-btn" aria-label={`Retirer ${it.label || `l'article ${idx + 1}`}`} onClick={() => removeRow("included", idx)}>
                        <X size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="lc-hint" style={{ margin: 0 }}>Ajoute ce que chaque famille reçoit : maillot, ballon, bulletin, vidéo de progression…</p>
              )}
              <div className="lc-actions">
                <button type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => addRow("included", { label: "", for: "inscrite", cost: "", optionPrice: null, optionShare: "" }, MAX_INCLUDED_ITEMS)} disabled={form.included.length >= MAX_INCLUDED_ITEMS}>
                  <Plus size={16} aria-hidden="true" />
                  Ajouter un article inclus
                </button>
              </div>
              {form.included.some((x) => x.for === "nouvelle") || inputs.format === "camp" ? (
                <div className="lc-fields">
                  {form.included.some((x) => x.for === "nouvelle") ? (
                    <Field
                      label={inputs.format === "camp" ? "Part de nouvelles enfants" : "Part de nouvelles"}
                      unit="%"
                      value={form.newShare}
                      onChange={set("newShare")}
                      placeholder="0"
                      hint={inputs.format === "camp" ? "Enfants qui viennent pour la 1re fois (100 pour un nouveau camp)" : "100 pour un nouveau programme ; 30 si 7 sur 10 reviennent"}
                    />
                  ) : null}
                  {inputs.format === "camp" ? <Field label="Semaines par enfant" value={form.weeksPerChild} onChange={set("weeksPerChild")} placeholder="1" hint="En moyenne : ce qui se donne une fois par enfant se divise par ses semaines" /> : null}
                </div>
              ) : null}
              {r.welcomePerNewCents > 0 ? (
                <p className="lc-hint" style={{ margin: 0 }}>
                  Pour chaque nouvelle : {money2(r.welcomePerNewCents)} × {showNum(Math.round(inputs.newShare * 1000) / 10)} % de nouvelles = <strong className="mda-tnum">{money2(r.welcomeAvgCents)}</strong> par inscrite en moyenne
                  {inputs.newShare === 0 ? " (entre la part de nouvelles pour le compter)" : ""}.
                </p>
              ) : null}
            </div>

            <div className="lc-block">
              <div className="lc-block-head">
                <h3 className="lc-block-title">Options payantes</h3>
                <span className="lc-amount">{r.optionRevenueCents ? `+${money2(r.optionProfitPerSignupCents)} de profit par inscrite` : "pas dans le verdict"}</span>
              </div>
              <p className="lc-hint" style={{ margin: 0 }}>Ce que la famille peut ajouter en payant (garde prolongée, kit de luxe, dîner). Une hypothèse : elle se montre à part et ne change pas le verdict.</p>
              {optionRows.length ? (
                <ul className="lc-rows">
                  <li className="lc-row lc-row-opt lc-row-head" aria-hidden="true">
                    <span>Option</span>
                    <span>Pour qui</span>
                    <span className="r">Prix demandé</span>
                    <span className="r">Familles</span>
                    <span className="r">Coût</span>
                    <span />
                  </li>
                  {optionRows.map(({ it, idx }) => (
                    <li key={idx} className="lc-row lc-row-opt">
                      <input className="admin-input" aria-label={`Option ${idx + 1}`} value={it.label} placeholder="Ex. Garde prolongée" maxLength={60} onChange={(e) => patchRow("included", idx, { label: e.target.value })} />
                      <select className="admin-input" aria-label="Pour qui" value={it.for} onChange={(e) => patchRow("included", idx, { for: e.target.value as IncludedFor })}>
                        {forChoices
                          .filter((f) => f.key === "inscrite" || f.key === "enfant")
                          .map((f) => (
                            <option key={f.key} value={f.key}>
                              {includedForLabel(f.key, inputs.format)}
                            </option>
                          ))}
                      </select>
                      <span className="lc-input-wrap" data-unit="1">
                        <input className="admin-input" aria-label="Prix demandé" inputMode="decimal" value={it.optionPrice ?? ""} placeholder="0" onChange={(e) => patchRow("included", idx, { optionPrice: e.target.value })} />
                        <span className="lc-unit">$</span>
                      </span>
                      <span className="lc-input-wrap" data-unit="1">
                        <input className="admin-input" aria-label="Part des familles qui la prendraient" inputMode="decimal" value={it.optionShare} placeholder="0" onChange={(e) => patchRow("included", idx, { optionShare: e.target.value })} />
                        <span className="lc-unit">%</span>
                      </span>
                      <span className="lc-input-wrap" data-unit="1">
                        <input className="admin-input" aria-label="Coût pour l'académie" inputMode="decimal" value={it.cost} placeholder="0" onChange={(e) => patchRow("included", idx, { cost: e.target.value })} />
                        <span className="lc-unit">$</span>
                      </span>
                      <button type="button" className="lc-icon-btn" aria-label={`Retirer ${it.label || "l'option"}`} onClick={() => removeRow("included", idx)}>
                        <X size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="lc-actions">
                <button type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => addRow("included", { label: "", for: "inscrite", cost: "", optionPrice: "", optionShare: "" }, MAX_INCLUDED_ITEMS)} disabled={form.included.length >= MAX_INCLUDED_ITEMS}>
                  <Plus size={16} aria-hidden="true" />
                  Ajouter une option payante
                </button>
              </div>
            </div>

            {form.included.some((x) => x.label.trim()) ? (
              <div className="lc-preview" aria-label="Ce que la famille lira">
                <p className="mda-label" style={{ margin: 0 }}>Ce que la famille reçoit</p>
                <ul>
                  {form.included
                    .filter((x) => x.label.trim() && x.optionPrice === null)
                    .map((x, k) => (
                      <li key={`i${k}`}>
                        <Check size={16} aria-hidden="true" />
                        <span>
                          {x.label.trim()}
                          {x.for === "nouvelle" ? " (à l’arrivée d’une nouvelle joueuse)" : x.for === "groupe" ? " (pour le groupe)" : x.for === "enfant" ? " (une fois par enfant)" : ""}
                        </span>
                      </li>
                    ))}
                  {form.included
                    .filter((x) => x.label.trim() && x.optionPrice !== null)
                    .map((x, k) => (
                      <li key={`o${k}`}>
                        <Plus size={16} aria-hidden="true" style={{ color: "var(--adm-text-3)" }} />
                        <span>
                          En option : {x.label.trim()}, {dollars(toCents(x.optionPrice ?? ""))}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* 4. Ce que ça coûte */}
          <section className="mda-card lc-step" id="lc-couts">
            {stepHead("coute", "Un coût laissé vide rend le verdict provisoire : entre-le, ou confirme qu’il n’y en a pas.")}

            <div className="lc-block">
              <div className="lc-block-head">
                <h3 className="lc-block-title">Terrain</h3>
                <span className="lc-amount">{line("field")?.coveredBy ? `fourni par ${line("field")!.coveredBy}` : dollars(line("field")?.cents ?? 0)}</span>
              </div>
              <div className="lc-seg" role="group" aria-label="Mode de calcul du terrain">
                <button type="button" aria-pressed={form.fieldMode === "hourly"} onClick={() => set("fieldMode")("hourly")}>
                  À l’heure
                </button>
                <button type="button" aria-pressed={form.fieldMode === "contract"} onClick={() => set("fieldMode")("contract")}>
                  Contrat complet
                </button>
              </div>
              <div className="lc-fields">
                {sources.venues.length ? (
                  <label className="lc-field" data-wide="">
                    <span className="lc-field-label">Reprendre un contrat de terrain</span>
                    <select className="admin-input lc-select" value={venueId} onChange={(e) => chooseVenue(e.target.value)}>
                      <option value="">Choisir un contrat…</option>
                      {sources.venues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} · {money2(v.hourlyCents)}/h · {dollars(v.totalCents)}
                        </option>
                      ))}
                    </select>
                    {venueNotice ? <span className="lc-hint">{venueNotice}</span> : null}
                  </label>
                ) : null}
                {form.fieldMode === "hourly" ? (
                  <>
                    <Field label="Heures de terrain" unit="h" value={form.fieldHours} onChange={set("fieldHours")} placeholder={programHours ? showNum(programHours) : "0"} hint="Vide = heures du programme" />
                    <Field label="Coût horaire" unit="$/h" value={form.fieldHourly} onChange={set("fieldHourly")} placeholder="0" />
                  </>
                ) : (
                  <Field label="Montant du contrat" unit="$" value={form.fieldContract} onChange={set("fieldContract")} placeholder="0" hint="Tout le contrat est compté pour ce projet" />
                )}
              </div>
              {zeroChip("field")}
            </div>

            <div className="lc-block">
              <div className="lc-block-head">
                <h3 className="lc-block-title">Éducateurs</h3>
                <span className="lc-amount">{line("coaches")?.coveredBy ? `payés par ${line("coaches")!.coveredBy}` : dollars(line("coaches")?.cents ?? 0)}</span>
              </div>
              {sources.coachRates.length ? (
                <div className="lc-chips" aria-label="Ajouter un éducateur connu">
                  {sources.coachRates.map((c) => {
                    const name = coachNameOf(c.label);
                    const taken = form.coaches.some((row) => row.name === name && toCents(row.hourly) === c.hourlyCents);
                    return (
                      <button key={`${c.label}-${c.hourlyCents}`} type="button" className="lc-chip" aria-pressed={taken} onClick={() => addRow("coaches", { name, hours: "", hourly: showCents(c.hourlyCents) }, MAX_COACH_LINES)}>
                        <Plus size={14} aria-hidden="true" />
                        {c.label} · {dollars(c.hourlyCents)}/h
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {form.coaches.length ? (
                <ul className="lc-rows">
                  <li className="lc-row lc-row-coach lc-row-head" aria-hidden="true">
                    <span>Éducateur</span>
                    <span>Heures</span>
                    <span>Taux</span>
                    <span className="r">Payé</span>
                    <span />
                  </li>
                  {form.coaches.map((c, idx) => {
                    const pay = r.coachPay[idx];
                    return (
                      <li key={idx} className="lc-row lc-row-coach">
                        <input className="admin-input" aria-label={`Nom de l'éducateur ${idx + 1}`} value={c.name} placeholder={`Éducateur ${idx + 1}`} onChange={(e) => patchRow("coaches", idx, { name: e.target.value })} autoComplete="off" />
                        <span className="lc-input-wrap" data-unit="1">
                          <input className="admin-input" aria-label="Heures" inputMode="decimal" value={c.hours} placeholder={programHours ? showNum(programHours) : "0"} onChange={(e) => patchRow("coaches", idx, { hours: e.target.value })} autoComplete="off" />
                          <span className="lc-unit">h</span>
                        </span>
                        <span className="lc-input-wrap" data-unit="3">
                          <input className="admin-input" aria-label="Taux horaire" inputMode="decimal" value={c.hourly} placeholder="0" onChange={(e) => patchRow("coaches", idx, { hourly: e.target.value })} autoComplete="off" />
                          <span className="lc-unit">$/h</span>
                        </span>
                        <span className="lc-coach-pay">
                          <strong>{pay ? dollars(pay.cents) : "—"}</strong>
                          <span className="lc-hint">{pay?.share != null ? `${Math.round(pay.share * 100)} % des salaires` : ""}</span>
                        </span>
                        <button type="button" className="lc-icon-btn" aria-label={`Retirer ${c.name || `l'éducateur ${idx + 1}`}`} onClick={() => removeRow("coaches", idx)}>
                          <X size={16} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="lc-hint" style={{ margin: 0 }}>Ajoute chaque éducateur avec son taux, ou entre seulement un budget salaires.</p>
              )}
              <div className="lc-actions">
                <button type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => addRow("coaches", { name: "", hours: "", hourly: "" }, MAX_COACH_LINES)} disabled={form.coaches.length >= MAX_COACH_LINES}>
                  <Plus size={16} aria-hidden="true" />
                  Ajouter un éducateur
                </button>
              </div>
              <p className="lc-hint" style={{ margin: 0 }}>Heures vides = les heures du programme{programHours ? ` (${hoursLabel(programHours)})` : ""}. Règle de deux : au moins 2 adultes par groupe.</p>
              <div className="lc-fields">
                <Field label="Budget salaires" unit="$" value={form.coachBudget} onChange={set("coachBudget")} placeholder="0" hint={r.coachBudget.budgetUsed ? "Aucun éducateur chiffré : le budget compte comme coût" : "Facultatif : la cible à ne pas dépasser"} />
              </div>
              {r.coachBudget.leftCents !== null && !r.coachBudget.budgetUsed ? <BudgetBar planned={r.coachBudget.plannedCents} budget={r.coachBudget.budgetCents} /> : null}
              {zeroChip("coaches")}
            </div>

            <div className="lc-block">
              <h3 className="lc-block-title">Assurance, marketing et matériel</h3>
              <div className="lc-fields">
                <Field label="Assurance" unit="$" value={form.insurance} onChange={set("insurance")} placeholder="à entrer" hint={line("insurance")?.coveredBy ? `Fournie par ${line("insurance")!.coveredBy}` : "Demande à l’assureur si le projet est couvert"} />
                <Field label="Marketing" unit="$" value={form.marketing} onChange={set("marketing")} placeholder="à entrer" hint={line("marketing")?.coveredBy ? `Fourni par ${line("marketing")!.coveredBy}` : "Publicités, affiches, vidéo"} />
                <Field label="Matériel" unit="$" value={form.equipment} onChange={set("equipment")} placeholder="0" hint={line("equipment")?.coveredBy ? `Fourni par ${line("equipment")!.coveredBy}` : "Ballons, cônes, dossards achetés pour ce projet"} />
              </div>
              <div className="lc-chips">
                {zeroChip("insurance")}
                {zeroChip("marketing")}
              </div>
            </div>

            <div className="lc-block">
              <div className="lc-block-head">
                <h3 className="lc-block-title">Autres coûts</h3>
                <span className="lc-amount">{dollars(line("other")?.cents ?? 0)}{r.otherPerSignupCents ? ` + ${money2(r.otherPerSignupCents)} par inscrite` : ""}</span>
              </div>
              {form.costs.length ? (
                <ul className="lc-rows">
                  {form.costs.map((c, idx) => (
                    <li key={idx} className="lc-row lc-row-cost">
                      <input className="admin-input" aria-label={`Coût ${idx + 1}`} value={c.label} placeholder="Ex. Arbitres, transport, permis" maxLength={60} onChange={(e) => patchRow("costs", idx, { label: e.target.value })} />
                      <select className="admin-input" aria-label="Comment il se compte" value={c.per} onChange={(e) => patchRow("costs", idx, { per: e.target.value as CostPer })}>
                        {COST_PER.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <span className="lc-input-wrap" data-unit="1">
                        <input className="admin-input" aria-label={`Montant de ${c.label || `coût ${idx + 1}`}`} inputMode="decimal" value={c.amount} placeholder="0" onChange={(e) => patchRow("costs", idx, { amount: e.target.value })} />
                        <span className="lc-unit">$</span>
                      </span>
                      <button type="button" className="lc-icon-btn" aria-label={`Retirer ${c.label || `le coût ${idx + 1}`}`} onClick={() => removeRow("costs", idx)}>
                        <X size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="lc-actions">
                <button type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => addRow("costs", { label: "", amount: "", per: "fixe" }, MAX_COST_LINES)} disabled={form.costs.length >= MAX_COST_LINES}>
                  <Plus size={16} aria-hidden="true" />
                  Ajouter un coût
                </button>
              </div>
              <div className="lc-fields">
                <Field
                  label="Imprévus"
                  unit="%"
                  value={form.contingency}
                  onChange={(v) => set("contingency")(parse(v) > MAX_CONTINGENCY * 100 ? String(MAX_CONTINGENCY * 100) : v)}
                  placeholder="0"
                  hint={line("contingency")?.cents ? `= ${dollars(line("contingency")!.cents)} de plus. 5 % conseillé.` : "Une part des coûts fixes pour ce qu’on oublie : 5 % conseillé"}
                />
              </div>
            </div>

            <div className="lc-total">
              <span>Coûts fixes</span>
              <strong>{dollars(r.fixedCents)}</strong>
            </div>
            <div className="lc-total" style={{ borderTop: 0, paddingTop: 8 }}>
              <span>Coût par inscrite (inclus, frais Stripe, autres)</span>
              <strong>{money2(r.variableCents)}</strong>
            </div>
          </section>

          {/* 5. Qui d'autre paie ? */}
          <section className="mda-card lc-step" id="lc-financement">
            {stepHead("paie", "Subvention, commanditaire, école, ville : chaque source avec son statut. Seul l’argent confirmé compte dans le verdict.")}
            {project?.funding ? (
              <p className="lc-sched-line" style={{ marginTop: 12 }}>
                <ArrowRight size={16} aria-hidden="true" />
                <span>Piste notée pour ce projet : {project.funding}</span>
              </p>
            ) : null}
            <label className="lc-check" style={{ marginTop: 8 }}>
              <input type="checkbox" checked={form.fundingNone && !form.funding.length} disabled={form.funding.length > 0} onChange={(e) => set("fundingNone")(e.target.checked)} />
              <span>
                Personne d’autre ne paie : tout vient des familles
                <span className="lc-hint" style={{ display: "block" }}>{form.funding.length ? "Retire les lignes plus bas pour cocher." : "Coche si tu as vérifié qu’aucun financement n’est possible."}</span>
              </span>
            </label>
            <div className="lc-rows" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {form.funding.map((x, idx) => (
                <div key={x.id} className="lc-fund">
                  <div className="lc-block-head">
                    <strong style={{ fontSize: "0.9rem" }}>{x.name || `Source ${idx + 1}`}</strong>
                    <button type="button" className="lc-icon-btn" aria-label={`Retirer ${x.name || `la source ${idx + 1}`}`} onClick={() => removeRow("funding", idx)}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="lc-fund-grid">
                    <label>
                      <span className="lc-field-label">Type</span>
                      <select className="admin-input" value={x.kind} onChange={(e) => patchRow("funding", idx, { kind: e.target.value as FundingKind })}>
                        {FUNDING_KINDS.map((k) => (
                          <option key={k.key} value={k.key}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label style={{ gridColumn: "span 2" }}>
                      <span className="lc-field-label">Organisme ou programme</span>
                      <input className="admin-input" value={x.name} maxLength={80} placeholder="Ex. Emplois d’été Canada" onChange={(e) => patchRow("funding", idx, { name: e.target.value })} />
                    </label>
                    <label>
                      <span className="lc-field-label">Comment il paie</span>
                      <select className="admin-input" value={x.per} onChange={(e) => patchRow("funding", idx, { per: e.target.value as FundingPer, covers: e.target.value === "nature" ? (x.covers ?? "field") : null })}>
                        {FUNDING_PER.map((k) => (
                          <option key={k.key} value={k.key}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {x.per === "nature" ? (
                      <label>
                        <span className="lc-field-label">Ce qu’il fournit</span>
                        <select className="admin-input" value={x.covers ?? "field"} onChange={(e) => patchRow("funding", idx, { covers: e.target.value as CostKey })}>
                          {COST_KEYS.map((k) => (
                            <option key={k.key} value={k.key}>
                              {k.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    <label>
                      <span className="lc-field-label">{x.per === "inscrite" ? "Montant par inscrite" : x.per === "nature" ? "Valeur (indicative)" : "Montant"}</span>
                      <span className="lc-input-wrap" data-unit="1">
                        <input className="admin-input" inputMode="decimal" value={x.amount} placeholder="0" onChange={(e) => patchRow("funding", idx, { amount: e.target.value })} />
                        <span className="lc-unit">$</span>
                      </span>
                    </label>
                    <label>
                      <span className="lc-field-label">Statut</span>
                      <select className="admin-input" value={x.status} onChange={(e) => patchRow("funding", idx, { status: e.target.value as FundingStatus })}>
                        {FUNDING_STATUSES.map((k) => (
                          <option key={k.key} value={k.key}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span className="lc-field-label">Date limite</span>
                      <input className="admin-input" type="date" value={x.deadline} onChange={(e) => patchRow("funding", idx, { deadline: e.target.value })} />
                    </label>
                    <label style={{ gridColumn: "1 / -1" }}>
                      <span className="lc-field-label">Conditions, contact</span>
                      <input className="admin-input" value={x.note} maxLength={300} placeholder="Ex. OBNL seulement ; réponse en avril ; contact : …" onChange={(e) => patchRow("funding", idx, { note: e.target.value })} />
                    </label>
                  </div>
                  {x.kind === "salariale" && wageSubsidyCents > 0 ? (
                    <div className="lc-suggest">
                      <span>
                        Au plus environ {dollars(wageSubsidyCents)} : {Math.round(WAGE_SUBSIDY_SHARE * 100)} % du salaire minimum ({money2(MIN_WAGE_QC_CENTS)} depuis le {MIN_WAGE_QC_SINCE}) × {hoursLabel(coachHoursTotal)} d’éducateurs. Une entreprise reçoit 50 %, un OBNL jusqu’à 100 %.
                      </span>
                      <button type="button" className="admin-btn-ghost" onClick={() => patchRow("funding", idx, { amount: showCents(wageSubsidyCents), per: "fixe" })}>
                        Utiliser ce montant
                      </button>
                    </div>
                  ) : null}
                  <p className="lc-hint" style={{ margin: 0 }}>
                    {x.status === "accorde" || x.status === "recu"
                      ? "Compté dans le verdict."
                      : x.status === "refuse"
                        ? "Refusé : ne compte pas."
                        : x.status === "a_demander"
                          ? x.deadline
                            ? `Pas encore compté. Tâche « Envoyer la demande » le ${shortDate(addDaysIso(x.deadline, -14))}, 2 semaines avant la date limite.`
                            : "Pas encore compté. Trouve la date limite : la tâche se place 2 semaines avant."
                          : "Demandé : pas encore compté. Passe le statut à « Confirmé » dès la réponse."}
                  </p>
                </div>
              ))}
            </div>
            <div className="lc-actions" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="admin-btn-ghost"
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                onClick={() => addRow("funding", { id: newId(), kind: "subvention", name: "", amount: "", per: "fixe", covers: null, status: "a_demander", deadline: "", note: "" }, MAX_FUNDING_LINES)}
                disabled={form.funding.length >= MAX_FUNDING_LINES}
              >
                <Plus size={16} aria-hidden="true" />
                Ajouter une source d’argent
              </button>
            </div>
            {r.grantCents + r.fundingPerSignupCents > 0 || r.fundingExpectedCents > 0 || r.fixedLines.some((l) => l.coveredBy) ? (
              <div className="lc-total" style={{ marginTop: 16 }}>
                <span>
                  Compté : {dollars(r.grantCents)}
                  {r.fundingPerSignupCents ? ` + ${money2(r.fundingPerSignupCents)} par inscrite` : ""}
                  {r.fixedLines.filter((l) => l.coveredBy).length ? ` + ${r.fixedLines.filter((l) => l.coveredBy).map((l) => l.label.toLowerCase()).join(", ")} fourni` : ""}
                </span>
                <strong>{r.fundingExpectedCents ? `${dollars(r.fundingExpectedCents)} en attente` : "tout est confirmé"}</strong>
              </div>
            ) : null}
            {r.ifFunded ? (
              <p className="lc-sched-line" data-tone={r.ifFunded.verdict === "go" ? "good" : "warn"} style={{ marginTop: 12 }}>
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  Si tout est confirmé : <strong>{VERDICT_LABEL[r.ifFunded.verdict]}</strong>
                  {r.ifFunded.margin70 !== null ? `, ${marginLabel(r.ifFunded.margin70)} de marge à 70 %` : ""}. Tant que ce n’est pas confirmé, le verdict reste {r.ready ? VERDICT_LABEL[r.verdict] : "à venir"}.
                </span>
              </p>
            ) : null}
          </section>

          {/* 6. Prix et verdict */}
          <section className="mda-card lc-step" id="lc-prix">
            {stepHead("prix", "Le prix que paie la famille, les places, et ton temps. Le verdict se calcule à 70 % des places (scénario pessimiste).")}
            {project?.market ? (
              <p className="lc-sched-line" style={{ marginTop: 12 }}>
                <ArrowRight size={16} aria-hidden="true" />
                <span>Prix du marché : {project.market}</span>
              </p>
            ) : null}
            <div className="lc-fields" style={{ marginTop: 12 }}>
              <Field
                label={form.format === "camp" ? "Prix par semaine" : "Prix par participante"}
                unit="$"
                value={form.price}
                onChange={set("price")}
                placeholder="0"
                hint={inputs.priceCents ? `${inputs.months ? `Le total : ${money2(monthlyCents(inputs))} par mois pendant ${inputs.months} mois. ` : ""}Avant taxes. Avec TPS et TVQ, la famille paie ${money2(Math.round(inputs.priceCents * (1 + SALES_TAX_RATE)))}` : inputs.fundingLines.some((x) => x.status !== "refuse" && x.per !== "nature") ? "0 $ si un organisme paie tout (étape 5)" : "Avant taxes, ce que l’académie garde"}
              />
              {form.format === "camp" ? (
                <Field label="Places par semaine" value={form.perWeek} onChange={set("perWeek")} placeholder="0" inputMode="numeric" hint={inputs.capacity ? `= ${inputs.capacity} inscriptions-semaines en tout` : "Maximum d’enfants chaque semaine"} />
              ) : (
                <Field label="Places" value={form.capacity} onChange={set("capacity")} placeholder="0" inputMode="numeric" hint="Le maximum d’inscrites du groupe" />
              )}
              <Field label="Tes heures sur ce projet" unit="h" value={form.jpHours} onChange={set("jpHours")} placeholder="à entrer" hint="Préparation, vente et présence : donne ce que vaut ton heure" />
            </div>

            {r.ready ? (
              <>
                <div className="lc-kpis">
                  <Kpi
                    label="Prix minimum pour un GO"
                    value={r.goPriceCents === null ? "—" : dollars(r.goPriceCents, true)}
                    detail="50 % de marge à 70 % des places"
                    tone={r.goPriceCents !== null ? (inputs.priceCents >= r.goPriceCents ? "good" : "bad") : undefined}
                  />
                  <Kpi
                    label="Inscrites pour ne rien perdre"
                    value={r.breakEvenCount === null ? "Jamais" : String(r.breakEvenCount)}
                    detail={r.breakEvenCount === null ? "Le prix ne couvre pas le coût par inscrite" : r.breakEvenCount === 0 ? "Aucun coût fixe à couvrir" : `sur ${count(inputs.capacity, "place")}`}
                    tone={r.breakEvenCount !== null && r.breakEvenCount <= inputs.capacity ? undefined : "bad"}
                  />
                  <Kpi
                    label="Inscrites pour un GO"
                    value={r.marginCount === null ? "Jamais" : String(r.marginCount)}
                    detail={r.marginCount === null ? "50 % hors d’atteinte à ce prix" : r.marginCount > inputs.capacity ? `au-delà des ${inputs.capacity} places` : "pour 50 % de marge"}
                    tone={r.marginCount !== null && r.marginCount <= inputs.capacity ? undefined : "bad"}
                  />
                </div>
                <FillGauge r={r} capacity={inputs.capacity} presales={inputs.presales} probable={probable} promised={promised} />
                <details className="lc-details">
                  <summary>Le détail du calcul</summary>
                  <div className="mda-scroll" style={{ marginTop: 8 }}>
                    <table className="mda-table" style={{ minWidth: 520 }}>
                      <thead>
                        <tr>
                          <th>Remplissage</th>
                          <th className="r">Inscrites</th>
                          <th className="r">Revenus</th>
                          <th className="r">Coûts</th>
                          <th className="r">Profit</th>
                          <th className="r">Marge</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.scenarios.map((s) => (
                          <tr key={s.key} data-now={s.key === "pessimistic" ? "true" : undefined}>
                            <td>
                              {s.rate === null ? "À ce jour" : `${Math.round(s.rate * 100)} %`}
                              <span className="mda-muted" style={{ display: "block", fontSize: "0.75rem" }}>{s.label}</span>
                            </td>
                            <td className="r">{s.count}</td>
                            <td className="r">{dollars(s.revenueCents)}</td>
                            <td className="r">{dollars(s.costCents)}</td>
                            <td className="r" style={{ color: s.profitCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)", fontWeight: 600 }}>
                              {s.profitCents > 0 ? "+" : ""}
                              {dollars(s.profitCents)}
                            </td>
                            <td className="r" style={{ fontWeight: 600 }}>{marginLabel(s.margin)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ul className="lc-rules">
                    {r.rules.map((rule) => (
                      <li key={rule.key} className="lc-rule">
                        <span className="lc-icon" data-ok={String(rule.ok)} aria-label={rule.ok === true ? "Respectée" : rule.ok === false ? "Pas respectée" : "À vérifier"}>
                          {rule.ok === true ? "✓" : rule.ok === false ? "✕" : "…"}
                        </span>
                        <div>
                          <p style={{ margin: 0, fontSize: "0.88rem", fontWeight: 500, color: "var(--adm-text)" }}>{rule.label}</p>
                          <p className="lc-hint" style={{ margin: "2px 0 0" }}>{rule.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="lc-hint">
                    Prix coûtant (aucun profit, groupe plein) : {r.floorPriceCents === null ? "—" : dollars(r.floorPriceCents, true)}. Prix plancher de la méthode (50 % à {Math.round(METHOD_FILL * 100)} % des places) :{" "}
                    {r.methodFloorCents === null ? "—" : dollars(r.methodFloorCents, true)}. Frais Stripe : {showNum(STRIPE_PERCENT * 100)} % + {money2(STRIPE_FIXED_CENTS)} × {showNum(inputs.paymentsPerFamily)} paiement
                    {inputs.paymentsPerFamily > 1 ? "s" : ""} = {money2(r.stripeCents)} par inscrite.
                  </p>
                  <div className="lc-fields">
                    <Field label="Paiements par famille" value={form.payments} onChange={set("payments")} placeholder="1" hint="1 = en une fois ; 3 = trois versements" />
                    <Field label="Frais pour payer en versements" unit="$" value={form.installmentFee} onChange={set("installmentFee")} placeholder="0" hint="Ajoutés à la famille qui paie en 2 ou 3 fois" />
                    <Field label="Familles en versements" unit="%" value={form.installmentShare} onChange={set("installmentShare")} placeholder="0" />
                  </div>
                </details>
              </>
            ) : (
              <p className="lc-hint" style={{ marginTop: 16 }}>{r.headline}. {r.sentence}</p>
            )}
          </section>

          {/* 7. Les familles en veulent ? */}
          <section className="mda-card lc-step" id="lc-familles">
            {stepHead("familles", "Relie la fiche à la question du sondage aux familles, ou note les inscrites à ce jour.")}
            <div className="lc-fields" style={{ marginTop: 12 }}>
              <label className="lc-field" data-wide="">
                <span className="lc-field-label">Projet sondé auprès des familles</span>
                <select className="admin-input lc-select" value={projectKey ?? ""} onChange={(e) => link(e.target.value || null)} disabled={busy === "link"}>
                  <option value="">Pas relié au sondage</option>
                  {projects.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label} ({p.when}){p.dropped ? " · écarté" : ""}
                    </option>
                  ))}
                </select>
                <span className="lc-hint">Une seule fiche par question : relier celle-ci la détache d’une autre fiche.</span>
              </label>
              <Field label="Inscrites à ce jour" value={form.presales} onChange={set("presales")} placeholder="—" inputMode="numeric" hint={source ? "Préventes du programme relié, comptées en direct" : "Vide tant que la vente n’est pas ouverte"} />
            </div>
            {project ? (
              demand ? (
                <div className="lc-preview" style={{ marginTop: 16 }}>
                  <p className="mda-label" style={{ margin: "0 0 8px" }}>Clientes déjà là, d&apos;après les sondages</p>
                  <ProjectDemandCard d={demand} heading={false} />
                  <p className="lc-hint" style={{ margin: "10px 0 0" }}>
                    À compter : <strong className="mda-tnum">{probable}</strong> (les {demand.girls.sure} sûres + la moitié des {demand.girls.probable} probables)
                    {r.ready && r.breakEvenCount !== null ? ` pour ${r.breakEvenCount} nécessaires afin de ne rien perdre${r.marginCount !== null ? ` et ${r.marginCount} pour un GO` : ""}.` : "."}
                    {r.ready && r.breakEvenCount !== null && demand.girls.sure >= r.breakEvenCount ? " Les sûres couvrent déjà le seuil." : ""}
                  </p>
                </div>
              ) : project.interest && project.interest.answered > 0 ? (
                <div className="lc-preview" style={{ marginTop: 16 }}>
                  <p className="mda-label" style={{ margin: 0 }}>Réponses des familles</p>
                  <p style={{ margin: "6px 0 0", fontSize: "0.95rem", color: "var(--adm-text)" }}>
                    <strong className="mda-tnum">{project.interest.yes}</strong> oui · <strong className="mda-tnum">{project.interest.maybe}</strong> peut-être · <strong className="mda-tnum">{project.interest.no}</strong> non
                    <span className="lc-hint"> ({count(project.interest.answered, "famille")} ont répondu)</span>
                  </p>
                  <p className="lc-hint" style={{ margin: "6px 0 0" }}>
                    Inscrites probables : <strong className="mda-tnum">{probable}</strong> (la moitié des oui et 15 % des peut-être)
                    {r.ready && r.breakEvenCount !== null ? ` pour ${r.breakEvenCount} nécessaires afin de ne rien perdre${r.marginCount !== null ? ` et ${r.marginCount} pour un GO` : ""}.` : "."}
                  </p>
                </div>
              ) : (
                <p className="lc-hint" style={{ marginTop: 12 }}>Aucune réponse au sondage pour ce projet pour l’instant.</p>
              )
            ) : null}
          </section>

          {/* 8. Décider et préparer */}
          <section className="mda-card lc-step" id="lc-decider">
            {stepHead("decider", "On y va, plus tard, ou on laisse tomber. « On y va » place le plan de lancement dans les tâches, avec une date et un responsable pour chaque étape.")}
            <div className="lc-block">
              <DecisionBox
                decision={decision}
                ready={r.ready}
                provisional={r.provisional ? gapsSentence(r.gaps) : null}
                busy={busy}
                dropReason={dropReason}
                setDropReason={setDropReason}
                decide={decide}
              />
            </div>
            <div className="lc-block">
              <div className="lc-block-head">
                <h3 className="lc-block-title">Plan de lancement</h3>
                <span className="lc-amount">{inputs.startDate ? `début le ${shortDate(inputs.startDate)}` : "date de début à fixer"}</span>
              </div>
              <p className="lc-hint" style={{ margin: 0 }}>
                {decision?.status === "go"
                  ? "Ces étapes sont dans les tâches. Une étape cochée ici se coche dans les tâches, et l’inverse."
                  : "Ce qu’il faudra faire si on y va. Les demandes de financement entrent dans les tâches dès maintenant."}{" "}
                Christine reçoit un courriel pour chaque étape qui lui est confiée, quand elle entre dans les tâches.
              </p>
              <ul className="lc-plan">
                {planSteps.map((p) => {
                  const late = !p.done && p.due !== null && p.due < today;
                  return (
                    <li key={p.key} data-done={String(p.done)}>
                      {p.funding ? (
                        <span className="lc-step-n" data-done={String(p.done)} style={{ width: 22, height: 22 }} aria-label={p.done ? "Fait" : "À faire"}>
                          {p.done ? <Check size={14} aria-hidden="true" /> : "$"}
                        </span>
                      ) : (
                        <input type="checkbox" checked={p.done} disabled={!saved || busy !== null} onChange={(e) => check(p.key, e.target.checked)} aria-label={`${p.label} : fait`} />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <p className="lc-plan-title">{p.label}</p>
                        <p className="lc-hint" style={{ margin: "2px 0 0" }}>
                          {p.due ? <span className={late ? "lc-late" : undefined}>{late ? `En retard : prévu le ${shortDate(p.due)}` : `Avant le ${shortDate(p.due)}`}</span> : "Date à venir"} · {p.hint}
                          {p.funding && !p.done ? " Se coche quand le statut passe à « Demandé »." : ""}
                        </p>
                      </div>
                      <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span className="lc-hint">Qui</span>
                        <select className="admin-input" value={p.who} onChange={(e) => set("planWho")({ ...form.planWho, [p.key]: e.target.value as PlanWho })} aria-label={`Qui fait : ${p.label}`}>
                          {PLAN_WHO.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {!saved ? <p className="lc-hint" style={{ margin: 0 }}>Crée la fiche pour pouvoir cocher les étapes.</p> : null}
            </div>

            {showBilan ? (
              <div className="lc-block">
                <div className="lc-block-head">
                  <h3 className="lc-block-title">Bilan</h3>
                  {p70 ? <span className="lc-amount">prévu à 70 % : {p70.count} inscrites, {dollars(p70.revenueCents)} de revenus, {dollars(p70.costCents)} de coûts</span> : null}
                </div>
                <div className="lc-fields">
                  <Field label="Inscrites réelles" value={actuals.signups} onChange={(v) => setActuals((a) => ({ ...a, signups: v }))} inputMode="numeric" placeholder="—" />
                  <Field label="Revenus réels" unit="$" value={actuals.revenue} onChange={(v) => setActuals((a) => ({ ...a, revenue: v }))} placeholder="—" />
                  <Field label="Coûts réels" unit="$" value={actuals.cost} onChange={(v) => setActuals((a) => ({ ...a, cost: v }))} placeholder="—" />
                  <label className="lc-field" data-wide="">
                    <span className="lc-field-label">La leçon pour la prochaine fois</span>
                    <textarea className="admin-input lc-area" maxLength={600} value={actuals.lesson} placeholder="Ex. Ouvrir la vente plus tôt ; le 2e éducateur n’était pas nécessaire le vendredi." onChange={(e) => setActuals((a) => ({ ...a, lesson: e.target.value }))} />
                  </label>
                </div>
                <div className="lc-actions">
                  <button type="button" className="admin-btn-primary" onClick={saveActuals} disabled={busy !== null}>
                    {busy === "actuals" ? "Enregistrement…" : "Enregistrer le bilan"}
                  </button>
                </div>
              </div>
            ) : null}

            {saved ? (
              <div className="lc-block">
                <div className="lc-actions">
                  <button type="button" className="admin-btn-ghost" style={{ color: "var(--adm-text-3)" }} onClick={remove} disabled={busy !== null}>
                    Supprimer la fiche
                  </button>
                </div>
                <p className="lc-hint" style={{ margin: 0 }}>
                  Créée le {shortDate(torontoDay(saved.createdAt))}, enregistrée le {shortDate(torontoDay(saved.updatedAt))}.
                </p>
              </div>
            ) : null}
          </section>
        </div>

        <aside className="lc-col lc-aside" aria-label="La réponse">
          <section className="mda-card lc-answer" style={r.ready ? { boxShadow: `inset 3px 0 0 ${toneColor}` } : undefined}>
            <div>
              <p className="mda-label" style={{ margin: 0 }}>Bonne idée ?</p>
              <p className="lc-verdict" style={{ color: toneColor }}>
                {r.ready ? VERDICT_LABEL[r.verdict] : "Pas encore de réponse"}
                {r.ready && r.provisional ? <span style={{ fontSize: "0.9rem", fontWeight: 500, color: "var(--adm-text-2)" }}> · provisoire</span> : null}
              </p>
              <p className="lc-hint" style={{ margin: "6px 0 0", fontSize: "0.82rem", color: "var(--adm-text-2)" }}>
                {r.ready ? (r.provisional ? `Provisoire : ${gapsSentence(r.gaps)}. ` : "") + r.headline.replace(/^(GO|NO-GO|À risque) : /, "") : r.sentence}
              </p>
              {r.ifFunded && r.ifFunded.verdict !== r.verdict ? (
                <p className="lc-hint" style={{ margin: "6px 0 0" }}>
                  <strong>{VERDICT_LABEL[r.ifFunded.verdict]}</strong> si le financement en attente est confirmé.
                </p>
              ) : null}
            </div>
            <SignalList signals={signals} />
            {next ? (
              <a className="lc-next" href={`#${next.anchor}`}>
                <ArrowRight size={16} aria-hidden="true" />
                <span>
                  <strong>À faire :</strong> {next.label}
                  {next.due ? ` · avant le ${shortDate(next.due)}` : ""}
                  {next.who !== "JP" ? ` · ${next.who}` : ""}
                </span>
              </a>
            ) : null}
            <DecisionBox decision={decision} ready={r.ready} provisional={null} busy={busy} dropReason={dropReason} setDropReason={setDropReason} decide={decide} compact />
            <div className="lc-save">
              <div className="lc-actions">
                <button type="button" className="admin-btn-primary" disabled={busy !== null || (Boolean(saved) && !dirty)} onClick={save}>
                  {saveLabel}
                </button>
                {saved && !dirty ? (
                  <a className="admin-btn-ghost lc-home" href={home.href}>
                    Retour à l’aperçu
                  </a>
                ) : null}
              </div>
              <p className="lc-hint" style={{ margin: "8px 0 0" }}>{saved ? (dirty ? "Des changements ne sont pas enregistrés." : `Enregistrée le ${shortDate(torontoDay(saved.updatedAt))}.`) : "La fiche se crée même sans verdict : complète-la quand tu veux."}</p>
            </div>
            {msg ? (
              <p className="lc-msg" role="status" style={{ color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
                {msg.text}
              </p>
            ) : null}
          </section>
        </aside>
      </div>

      <div className="lc-dock">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {r.ready ? <Pill tone={tone}>{VERDICT_LABEL[r.verdict]}</Pill> : <Pill>À compléter</Pill>}
          <span className="lc-hint" style={{ fontSize: "0.8rem" }}>
            {dirty && saved ? "Pas enregistré" : `${doneCount} sur 8`}
          </span>
        </span>
        <button type="button" className="admin-btn-primary" disabled={busy !== null || (Boolean(saved) && !dirty)} onClick={save}>
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

/** On y va / Plus tard / On laisse tomber (raison exigée), ou la décision prise avec « Revenir sur la décision ». */
function DecisionBox({
  decision,
  ready,
  provisional,
  busy,
  dropReason,
  setDropReason,
  decide,
  compact
}: {
  decision: LaunchInputs["decision"];
  ready: boolean;
  provisional: string | null;
  busy: string | null;
  dropReason: string | null;
  setDropReason: (v: string | null) => void;
  decide: (status: DecisionStatus | null, note?: string) => void;
  compact?: boolean;
}) {
  if (decision) {
    const d = DECISIONS.find((x) => x.key === decision.status)!;
    return (
      <div className="lc-decide">
        <p style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "0.88rem" }}>
          <Pill tone={decision.status === "go" ? "good" : decision.status === "reporte" ? "warn" : "bad"}>{d.done}</Pill>
          <span className="lc-hint">le {shortDate(decision.date)}</span>
        </p>
        {decision.note ? <p className="lc-hint" style={{ margin: 0 }}>{decision.note}</p> : null}
        {!compact ? (
          <div className="lc-decide-row">
            <button type="button" className="admin-btn-ghost" onClick={() => decide(null)} disabled={busy !== null}>
              Revenir sur la décision
            </button>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="lc-decide">
      <div className="lc-decide-row">
        <button type="button" className="admin-btn-primary" onClick={() => decide("go")} disabled={busy !== null || !ready}>
          {busy === "decide" ? "Un instant…" : DECISIONS[0].label}
        </button>
        <button type="button" className="admin-btn-ghost" onClick={() => decide("reporte")} disabled={busy !== null}>
          {DECISIONS[1].label}
        </button>
        <button
          type="button"
          className="admin-btn-ghost"
          onClick={() => {
            // La raison s'écrit à l'étape 8 : le bouton de la réponse y mène.
            if (compact) {
              setDropReason(dropReason ?? "");
              document.getElementById("lc-decider")?.scrollIntoView({ behavior: "smooth", block: "start" });
            } else setDropReason(dropReason === null ? "" : null);
          }}
          disabled={busy !== null}
          aria-expanded={compact ? undefined : dropReason !== null}
        >
          {DECISIONS[2].label}
        </button>
      </div>
      {!ready ? <p className="lc-hint" style={{ margin: 0 }}>« On y va » demande d’abord un verdict : le prix, les places et les coûts.</p> : provisional ? <p className="lc-hint" style={{ margin: 0 }}>Le verdict est provisoire ({provisional}) : mieux vaut compléter avant de dire « On y va ».</p> : null}
      {dropReason !== null && !compact ? (
        <div className="lc-decide">
          <label className="lc-field">
            <span className="lc-field-label">Pourquoi on laisse tomber ?</span>
            <textarea className="admin-input lc-area" maxLength={300} value={dropReason} placeholder="Ex. Pas assez de familles intéressées ; on le refera à l’été 2028." onChange={(e) => setDropReason(e.target.value)} />
          </label>
          <div className="lc-decide-row">
            <button type="button" className="admin-btn-primary" onClick={() => decide("annule", dropReason)} disabled={busy !== null || dropReason.trim().length < 3}>
              Confirmer
            </button>
            <button type="button" className="admin-btn-ghost" onClick={() => setDropReason(null)}>
              Annuler
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Rouvre une fiche reliée à un programme : les inscrites à ce jour sont remises au compte réel. */
function opened(s: LaunchScenario, programByKey: Map<string, ProgramSource>): { form: Form; notice: string | null } {
  const p = s.sourceKind && s.sourceId ? programByKey.get(`${s.sourceKind}:${s.sourceId}`) : undefined;
  if (!p || p.presales === s.inputs.presales) return { form: toForm(s.inputs, s.name), notice: null };
  return {
    form: toForm({ ...s.inputs, presales: p.presales }, s.name),
    notice: `Inscrites à ce jour mises à jour : ${p.presales} aujourd’hui (${s.inputs.presales ?? "aucune"} à l’enregistrement). « Enregistrer » garde ce nouveau compte.`
  };
}

function sourceOf(s: LaunchScenario, programByKey: Map<string, ProgramSource>): Source | null {
  if (!s.sourceKind || !s.sourceId) return null;
  const p = programByKey.get(`${s.sourceKind}:${s.sourceId}`);
  return { kind: s.sourceKind, id: s.sourceId, label: p?.label ?? s.sourceId };
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

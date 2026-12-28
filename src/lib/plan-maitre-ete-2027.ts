import type { LaunchScenario } from "@/lib/launch-scenarios-repo";
import { projectIsLive } from "@/lib/launch-calculator";
import { kmBetween } from "@/lib/club-map-core";
import { beforeTax, taxOn, type TaxOf } from "@/lib/sales-tax";
import { mergeKits } from "@/lib/project-simulator";
import type { Hypothesis, SalaryPlan } from "@/lib/salary-18";
import { buildSeasons, programsOf, type SalaryInput } from "@/lib/salary-season";

export type FormatKey = "18x1.25" | "16x1.25";
export type FillKey = "70" | "85" | "100";
export type RefKey = "20" | "30" | "40" | "50";
export type ScopeKey = "core" | "clinics" | "expansion" | "all";
export type SectorKey = "terrebonne" | "laval" | "lsl" | "mirabel" | "montreal" | "rivesud";
export type RadiusKey = "10" | "15" | "25";
export type CaptureKey = "2" | "3.5" | "5";

export interface SectorModel {
  id: SectorKey;
  label: string;
  shortLabel: string;
  /** Point où on ouvrirait, pour mesurer la distance jusqu'aux clubs. */
  lat: number;
  lng: number;
  fieldRateLabel: string;
}
export const SECTOR_MODELS: Record<SectorKey, SectorModel> = {
  terrebonne: { id: "terrebonne", label: "Terrebonne / Mascouche", shortLabel: "Terrebonne", lat: 45.71, lng: -73.63, fieldRateLabel: "42 à 50 $/h (écoles)" },
  laval: { id: "laval", label: "Laval (Sainte-Rose / Vimont)", shortLabel: "Laval", lat: 45.61, lng: -73.76, fieldRateLabel: "32 $/h naturel · 70 $/h avant 18 h" },
  lsl: { id: "lsl", label: "Lac-Saint-Louis (Ouest-de-l'Île)", shortLabel: "Lac-St-Louis", lat: 45.46, lng: -73.82, fieldRateLabel: "50 à 65 $/h" },
  mirabel: { id: "mirabel", label: "Mirabel / Blainville-Nord", shortLabel: "Mirabel", lat: 45.72, lng: -73.92, fieldRateLabel: "42 à 50 $/h" },
  montreal: { id: "montreal", label: "Montréal (Ahuntsic / Saint-Laurent)", shortLabel: "Montréal", lat: 45.54, lng: -73.68, fieldRateLabel: "62 $/h petit synthétique" },
  rivesud: { id: "rivesud", label: "Rive-Sud (Brossard / Longueuil)", shortLabel: "Rive-Sud", lat: 45.47, lng: -73.46, fieldRateLabel: "50 à 65 $/h" }
};
/** « en-plus » : la famille paie les taxes par-dessus le prix ; « comprises » : elles sortent du prix affiché, donc de l'académie. */
export type TaxChoice = "ajoutees" | "comprises";
/** Le programme avec son vrai prix, celui que l'académie garde : toute la page compte avant taxes. */
export const keptPrice = (p: ProgramDef, mode: TaxChoice, campExempt: boolean): ProgramDef =>
  mode === "comprises" && !(p.id === "camp" && campExempt) ? { ...p, price: beforeTax(p.price), flatRefCost: p.flatRefCost === undefined ? undefined : beforeTax(p.flatRefCost) } : p;
/** Les taxes à percevoir pour le gouvernement, programme par programme. */
export function taxesOf(rows: ComputedRow[], campExempt: boolean): TaxOf & { lines: { row: ComputedRow; tax: number }[] } {
  const lines = rows.map((row) => ({ row, tax: row.def.id === "camp" && campExempt ? 0 : taxOn(row.netRev).total }));
  return { ...taxOn(rows.filter((r) => !(r.def.id === "camp" && campExempt)).reduce((n, r) => n + r.netRev, 0)), lines };
}
/** Un club du relevé de JP, placé dans sa ville. `girls` : le bas de sa fourchette, 8 à 14 ans. */
export interface MarketClub {
  name: string;
  lat: number;
  lng: number;
  girls: number;
  counted: boolean;
  note: number | null;
}

export interface ProgramDef {
  id: string;
  scenarioId?: string;
  syncedFromDb?: boolean;
  name: string;
  shortName: string;
  group: ScopeKey;
  kind: "season" | "clinic" | "camp";
  price: number;
  cap: number;
  blocks: number;
  coachesLabel: string;
  coachRates: number[];
  jpLed?: boolean;
  fieldRate: number;
  fieldContract?: number;
  kit: number;
  fixedOther: number;
  extraFixed: number;
  /** Durée par séance en heures si spécifique (ex. Élite 1h25 = 1.4167 h). */
  sessionDurH?: number;
  fixedSessions?: number;
  fixedDurH?: number;
  campWeeks?: number;
  campDaysPerWeek?: number;
  campSoccerH?: number;
  paymentsPerFamily?: number;
  uses25Plus25: boolean;
  eliteCapRef?: number;
  flatRefShare?: number;
  flatRefCost?: number;
  formatNote: string;
  lancementNote: string;
}

export const EMPLOYER_TAX = 1.16;
export const STRIPE_PCT = 0.029;
export const STRIPE_FIXED = 0.3;

/** Charges, rattrapage et valeur à vie : jamais écrits ici (dépôt public), toujours relus dans le lancement. */
export const CHRISTMAS_BOXES = 10000;
export const CAMP_GRANT = 20000;

/** Tarifs d'été publiés, taxes comprises : CMR Rosemère 110 $/h ; Saint-Jérôme 120,72 $/h + taxes au tarif d'organisme reconnu. Jamais le tarif d'hiver. */
export const SUMMER_RATE_ROSEMERE = 110;
export const SUMMER_RATE_ST_JEROME = 138.8;
export type IndoorRateKey = "publie" | "100" | "85" | "50";
export const INDOOR_RATES: { value: IndoorRateKey; label: string }[] = [
  { value: "publie", label: "Tarifs été publiés (110 $ / 138,80 $)" },
  { value: "100", label: "100 $/h · ton repère" },
  { value: "85", label: "85 $/h · négocié" },
  { value: "50", label: "50 $/h · extérieur" }
];
/** Règles de l'Été 2027 approuvé par JP (27 déc. 2026). */
export const COACH_FLOOR = 25;
export const PRICE_CAP = 675;
export const FRIDAY_MAX_H = 1.5;
export const CONDITIONAL_EXPANSION = ["lsl", "montreal"];

export const BASELINE_PROGRAMS: ProgramDef[] = [
  {
    id: "st-jerome",
    name: "Pré-académie St-Jérôme",
    shortName: "St-Jérôme",
    group: "core",
    kind: "season",
    price: 675,
    cap: 48,
    blocks: 2,
    coachesLabel: "3 coachs/bloc (35 / 25 / 25 $/h) · 1:8",
    coachRates: [35, 25, 25],
    fieldRate: SUMMER_RATE_ST_JEROME,
    kit: 45,
    fixedOther: 500,
    extraFixed: 0,
    uses25Plus25: true,
    formatNote: "Intérieur Complexe Claude-Beaulieu (~58 × 35 m) · 2 blocs dos-à-dos × 24 pl = 48 pl",
    lancementNote: "48 pl en 2 blocs de 24 · tarif d'été publié, organisme reconnu",
  },
  {
    id: "rosemere",
    name: "Pré-académie Rosemère",
    shortName: "Rosemère",
    group: "core",
    kind: "season",
    price: 675,
    cap: 48,
    blocks: 2,
    coachesLabel: "3 coachs/bloc (35 / 25 / 25 $/h) · 1:8",
    coachRates: [35, 25, 25],
    fieldRate: SUMMER_RATE_ROSEMERE,
    kit: 45,
    fixedOther: 500,
    extraFixed: 0,
    uses25Plus25: true,
    formatNote: "Intérieur CMR Terrain 2 (~58 × 35 m) · 2 blocs dos-à-dos × 24 pl = 48 pl",
    lancementNote: "48 pl en 2 blocs de 24 · tarif d'été publié du CMR",
  },
  {
    id: "academie",
    name: "Académie Élite",
    shortName: "Élite",
    group: "core",
    kind: "season",
    price: 675,
    cap: 40,
    blocks: 2,
    coachesLabel: "2 coachs/bloc (40 / 30 $/h) · 1:10",
    coachRates: [40, 30],
    fieldRate: 50,
    kit: 55,
    fixedOther: 1400,
    extraFixed: 0,
    sessionDurH: 85 / 60,
    uses25Plus25: true,
    eliteCapRef: 0.2,
    formatNote: "Samedi · bloc 1 17 h 00–18 h 25 · bloc 2 18 h 30–19 h 55 · 2 × 20 pl",
    lancementNote: "Hors promo 25 %+25 % massive (plafonné à 20 %)",
  },
  {
    id: "vendredi",
    name: "Clinique de finition (vendredi)",
    shortName: "Vendredi",
    group: "clinics",
    kind: "clinic",
    price: 279,
    cap: 24,
    blocks: 1,
    coachesLabel: "3 coachs (35 / 25 / 25 $/h) · 1:8",
    coachRates: [35, 25, 25],
    fieldRate: 50,
    kit: 0,
    fixedOther: 200,
    extraFixed: 0,
    fixedSessions: 8,
    fixedDurH: 1.25,
    uses25Plus25: false,
    flatRefShare: 0.3,
    flatRefCost: 50,
    formatNote: "Vendredi 18 h 00–19 h 30 · 5v5 extérieur Rosemère · 8 × 1 h 15 budgétées, 1 h 30 au plus · 229 $ prix membre",
    lancementNote: "Le petit 5v5 du parc de Rosemère : 1 h 30 au maximum",
  },
  {
    id: "roses",
    name: "Clinique avec les Roses",
    shortName: "Roses",
    group: "clinics",
    kind: "camp",
    price: 420,
    cap: 96,
    blocks: 2,
    coachesLabel: "6 coachs (30 + 5×25 $/h) · 1:8",
    coachRates: [30, 25, 25, 25, 25, 25],
    fieldRate: 25,
    kit: 25,
    fixedOther: 1000,
    extraFixed: 0,
    campWeeks: 2,
    campDaysPerWeek: 5,
    campSoccerH: 4,
    uses25Plus25: false,
    flatRefShare: 0.3,
    flatRefCost: 50,
    formatNote: "Stage intensif 4 h/j (9h–13h), 48/sem × 2 sem · Garde PM +50 $",
    lancementNote: "Budget Roses compté dans la fiche · Seuil GO 30/sem",
  },
  {
    id: "lsl",
    name: "Pré-académie Lac-Saint-Louis",
    shortName: "Lac-St-Louis",
    group: "expansion",
    kind: "season",
    price: 675,
    cap: 32,
    blocks: 2,
    coachesLabel: "2 coachs/bloc (35 / 25 $/h) · 1:8",
    coachRates: [35, 25],
    fieldRate: 50,
    kit: 45,
    fixedOther: 800,
    extraFixed: 0,
    uses25Plus25: true,
    formatNote: "2 blocs × 16 pl = 32 pl · Terrain signé après pré-ventes (17 avr)",
    lancementNote: "Test d'expansion conditionnel · préventes et pub d'abord · aucun terrain signé sans demande · seuil GO à 16 inscrites",
  },
  {
    id: "montreal",
    name: "Pré-académie Montréal",
    shortName: "Montréal",
    group: "expansion",
    kind: "season",
    price: 675,
    cap: 32,
    blocks: 2,
    coachesLabel: "2 coachs/bloc (35 / 25 $/h) · 1:8",
    coachRates: [35, 25],
    fieldRate: 50,
    kit: 45,
    fixedOther: 800,
    extraFixed: 0,
    uses25Plus25: true,
    formatNote: "2 blocs × 16 pl = 32 pl · Terrain signé après pré-ventes (17 avr)",
    lancementNote: "Test d'expansion conditionnel · préventes et pub d'abord · aucun terrain signé sans demande · seuil GO à 16 inscrites",
  },
  {
    id: "camp",
    name: "Camp de jour Valkyria",
    shortName: "Camp 1/2-j",
    group: "all",
    kind: "camp",
    price: 249,
    cap: 288,
    blocks: 6,
    coachesLabel: "6 coachs (30 + 5×25 $/h) · 1:8",
    coachRates: [30, 25, 25, 25, 25, 25],
    fieldRate: 25,
    kit: 15,
    fixedOther: 1500,
    extraFixed: 0,
    campWeeks: 6,
    campDaysPerWeek: 5,
    campSoccerH: 3,
    uses25Plus25: false,
    flatRefShare: 0.25,
    flatRefCost: 40,
    formatNote: "Demi-journée soccer pur 9h–12h (3 h/j), 48/sem × 6 sem · Garde PM en option",
    lancementNote: "Corrigé de 10 h/j @ 250 $ (5,2 % réel à 1:8) à 3 h/j @ 249 $",
  },
];

export const SCOPE_ORDER: ScopeKey[] = ["core", "clinics", "expansion", "all"];

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function matchBaselineId(scenario: LaunchScenario): string | null {
  const n = plain(scenario.name);
  const loc = plain(scenario.inputs.location || "");
  if (n.includes("roses")) return "roses";
  if (n.includes("vendredi") || n.includes("finition")) return "vendredi";
  if (n.includes("camp") && !n.includes("mars")) return "camp";
  if ((n.includes("academie") || n.includes("elite")) && !n.includes("pre")) return "academie";
  if (n.includes("jerome") || loc.includes("jerome")) return "st-jerome";
  if (n.includes("rosemere") || loc.includes("rosemere")) return "rosemere";
  if (n.includes("lac") || n.includes("lsl") || n.includes("west island")) return "lsl";
  if (n.includes("montreal") || loc.includes("montreal")) return "montreal";
  return null;
}

function isSummer2027(season: string): boolean {
  const s = plain(season);
  return s.includes("ete") && s.includes("2027");
}

function formatDurLabel(h: number): string {
  const mins = Math.round(h * 60);
  const hh = Math.floor(mins / 60);
  const mm = mins % 60;
  return mm ? `${hh}h${String(mm).padStart(2, "0")}` : `${hh} h`;
}

/** Synchronise les 8 programmes du Plan maître avec les fiches réelles enregistrées dans /admin/lancement/simulation.
 *  Évite tout double comptage de trousse/kit grâce à `mergeKits` et respecte les programmes donnés par JP (`jpLed`). */
export function mergeLiveScenarios(scenarios: LaunchScenario[]): {
  programs: ProgramDef[];
  extraScenarios: { id: string; name: string; price: number; capacity: number; margin70: number | null; months: number; jpLed: boolean }[];
  syncedCount: number;
} {
  const liveSummer = scenarios.filter((s) => projectIsLive(s.inputs) && isSummer2027(s.inputs.season));
  const byId = new Map<string, LaunchScenario>();
  const extras: LaunchScenario[] = [];

  for (const sc of liveSummer) {
    const id = matchBaselineId(sc);
    if (id && !byId.has(id)) {
      byId.set(id, sc);
    } else if (!id) {
      extras.push(sc);
    }
  }

  let syncedCount = 0;
  const programs = BASELINE_PROGRAMS.map((base) => {
    const sc = byId.get(base.id);
    if (!sc) return base;
    syncedCount += 1;
    const inp = sc.inputs;
    const price = inp.priceCents > 0 ? inp.priceCents / 100 : base.price;
    const cap =
      inp.format === "camp"
        ? Math.max(1, inp.weeks * inp.perWeek) || base.cap
        : inp.capacity > 0
          ? inp.capacity
          : base.cap;

    // Kit par joueuse sans double comptage
    const dedupedItems = mergeKits(inp.includedItems ?? []);
    const kitFromItems = dedupedItems
      .filter((it) => it.for === "inscrite")
      .reduce((sum, it) => sum + (it.costCents ?? 0), 0) / 100;
    const kit = kitFromItems > 0 ? Math.round(kitFromItems) : base.kit;

    // Éducateurs : respecte jpLed (0 $/h externe) et coachLines réels
    let coachRates = base.coachRates;
    let coachesLabel = base.coachesLabel;
    if (inp.jpLed) {
      coachRates = [];
      coachesLabel = "Donné par JP (0 $/h externe)";
    } else if (inp.coachLines && inp.coachLines.length > 0) {
      const expanded: number[] = [];
      for (const line of inp.coachLines) {
        const rate = (line.hourlyCents ?? 0) / 100;
        if (rate > 0) expanded.push(rate);
      }
      if (expanded.length > 0) {
        coachRates = expanded;
        const ratesText = expanded.map((r) => `${Math.round(r)}`).join(" / ");
        const perBlock = cap / Math.max(1, base.blocks);
        const ratio = Math.round((perBlock / expanded.length) * 10) / 10;
        coachesLabel = `${expanded.length} coach${expanded.length > 1 ? "s" : ""} (${ratesText} $/h) · 1:${ratio}`;
      }
    } else if (inp.coachCount > 0 && inp.coachHourlyCents > 0) {
      coachRates = Array.from({ length: inp.coachCount }, () => inp.coachHourlyCents / 100);
      coachesLabel = `${inp.coachCount} coach${inp.coachCount > 1 ? "s" : ""} (${Math.round(inp.coachHourlyCents / 100)} $/h)`;
    }

    const fieldRate =
      inp.fieldMode === "hourly" && inp.fieldHourlyCents > 0
        ? inp.fieldHourlyCents / 100
        : base.fieldRate;
    const fieldContract =
      inp.fieldMode === "contract" && inp.fieldContractCents > 0
        ? inp.fieldContractCents / 100
        : undefined;

    const fixedFromSheet =
      ((inp.marketingCents ?? 0) +
        (inp.insuranceCents ?? 0) +
        (inp.equipmentCents ?? 0) +
        (inp.costLines ?? [])
          .filter((l) => l.per === "fixe")
          .reduce((s, l) => s + (l.cents ?? 0), 0)) /
      100;

    // La fiche écrit les heures de terrain de toute la soirée (2 h 30 = deux blocs de suite) ; ici, une durée par bloc.
    const sheetHours = inp.fieldHours ?? inp.sessions * inp.hoursPerSession;
    const perSession = inp.sessions > 0 ? sheetHours / inp.sessions / Math.max(1, base.blocks) : 0;
    const sessionDurH = base.kind === "season" && perSession > 0 ? perSession : base.sessionDurH;
    const days = inp.daysPerWeek > 0 ? inp.daysPerWeek : (base.campDaysPerWeek ?? 5);
    // Une fiche au format « programme » compte ses journées dans `sessions` ; `weeks` n'y est qu'une valeur de départ.
    const campWeeks = inp.format === "camp" ? inp.weeks : inp.sessions / days;

    return {
      ...base,
      scenarioId: sc.id,
      syncedFromDb: true,
      name: sc.name.trim() || base.name,
      price,
      cap,
      coachRates,
      coachesLabel,
      jpLed: inp.jpLed,
      fieldRate,
      fieldContract,
      kit,
      fixedOther: fixedFromSheet > 0 ? Math.round(fixedFromSheet) : base.fixedOther,
      extraFixed: fixedFromSheet > 0 ? 0 : base.extraFixed,
      sessionDurH,
      fixedSessions: base.kind === "clinic" && inp.sessions > 0 ? inp.sessions : base.fixedSessions,
      fixedDurH: base.kind === "clinic" && inp.hoursPerSession > 0 ? inp.hoursPerSession : base.fixedDurH,
      campWeeks: base.kind === "camp" && campWeeks > 0 ? campWeeks : base.campWeeks,
      campDaysPerWeek: base.kind === "camp" && inp.daysPerWeek > 0 ? inp.daysPerWeek : base.campDaysPerWeek,
      campSoccerH: base.kind === "camp" && inp.hoursPerSession > 0 ? inp.hoursPerSession : base.campSoccerH,
      paymentsPerFamily: inp.months > 0 ? inp.months : Math.max(1, inp.paymentsPerFamily || 1),
    };
  });

  const extraScenarios = extras.map((sc) => ({
    id: sc.id,
    name: sc.name,
    price: sc.inputs.priceCents / 100,
    capacity: sc.inputs.format === "camp" ? sc.inputs.weeks * sc.inputs.perWeek : sc.inputs.capacity,
    margin70: sc.results.ready ? sc.results.margin70 : null,
    months: sc.inputs.months,
    jpLed: sc.inputs.jpLed,
  }));

  return { programs, extraScenarios, syncedCount };
}

export function indoorRate(id: string, key: IndoorRateKey): number | null {
  if (id !== "rosemere" && id !== "st-jerome") return null;
  if (key !== "publie") return Number(key);
  return id === "rosemere" ? SUMMER_RATE_ROSEMERE : SUMMER_RATE_ST_JEROME;
}

/** Le plan approuvé par JP l'emporte sur une fiche pas encore à jour : prix, places, blocs, éducateurs, durée et tarif du terrain.
 *  La trousse, le marketing et les paiements restent ceux de la fiche. Rien n'est écrit en base. */
export function applyApprovedSummer(programs: ProgramDef[], rate: IndoorRateKey = "publie"): ProgramDef[] {
  return programs.map((p) => {
    const base = BASELINE_PROGRAMS.find((b) => b.id === p.id);
    if (!base) return p;
    return {
      ...p,
      price: base.price,
      cap: base.cap,
      blocks: base.blocks,
      coachRates: base.coachRates.map((r) => Math.max(COACH_FLOOR, r)),
      coachesLabel: base.coachesLabel,
      jpLed: false,
      fieldRate: indoorRate(p.id, rate) ?? base.fieldRate,
      fieldContract: undefined,
      sessionDurH: base.sessionDurH,
      fixedSessions: base.fixedSessions,
      fixedDurH: base.fixedDurH,
      campWeeks: base.campWeeks,
      campDaysPerWeek: base.campDaysPerWeek,
      campSoccerH: base.campSoccerH
    };
  });
}

/** Ce qu'une fiche dit autrement que le plan approuvé, pour que JP sache quoi corriger. */
export function sheetGaps(programs: ProgramDef[]): { id: string; scenarioId: string; name: string; gaps: string[] }[] {
  return programs.flatMap((p) => {
    const base = BASELINE_PROGRAMS.find((b) => b.id === p.id);
    if (!base || !p.scenarioId) return [];
    const gaps: string[] = [];
    if (p.cap !== base.cap) gaps.push(`${p.cap} places au lieu de ${base.cap}`);
    if (p.price !== base.price) gaps.push(`prix de ${Math.round(p.price)} $ au lieu de ${base.price} $`);
    if (p.fieldContract !== undefined) gaps.push("terrain au contrat");
    else if (p.fieldRate !== base.fieldRate) gaps.push(`terrain à ${String(p.fieldRate).replace(".", ",")} $/h`);
    const coaches = p.jpLed ? 0 : p.coachRates.length;
    if (coaches !== base.coachRates.length) gaps.push(`${coaches} éducateur(s) au lieu de ${base.coachRates.length}`);
    return gaps.length ? [{ id: p.id, scenarioId: p.scenarioId, name: base.shortName, gaps }] : [];
  });
}

export function fmtCAD(n: number): string {
  const sign = n < 0 ? "−" : "";
  const abs = Math.round(Math.abs(n));
  return `${sign}${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}\u00a0$`;
}

export function fmtPct(v: number): string {
  return `${(v * 100).toFixed(1).replace(".", ",")}\u00a0%`;
}

export function stripeFee(netPrice: number, payments = 1): number {
  return netPrice * STRIPE_PCT + STRIPE_FIXED * Math.max(1, payments);
}

export interface ComputedRow {
  def: ProgramDef;
  players: number;
  netRev: number;
  discounts: number;
  fieldCost: number;
  coachCost: number;
  kitCost: number;
  stripeCost: number;
  varCost: number;
  totalCost: number;
  profit: number;
  margin: number;
  ratio: number;
  /** Heures de terrain de la saison. */
  hours: number;
  sessionsLabel: string;
}

export function computeProgram(
  def: ProgramDef,
  format: FormatKey,
  fillPct: number,
  refNewPct: number,
  withGrant: boolean
): ComputedRow {
  const effFill = def.kind === "season" ? fillPct : Math.min(fillPct, 0.85);
  const players = Math.round(def.cap * effFill);

  let discounts = 0;
  if (def.uses25Plus25) {
    const cappedNewPct =
      def.eliteCapRef !== undefined ? Math.min(refNewPct, def.eliteCapRef) : refNewPct;
    const pctWith25Off = Math.min(cappedNewPct * 2, 1.0);
    const discPlayers = Math.round(players * pctWith25Off);
    discounts = discPlayers * (def.price * 0.25);
  } else {
    const refPlayers = Math.round(players * (def.flatRefShare ?? 0));
    discounts = refPlayers * (def.flatRefCost ?? 0);
  }

  const netRev = players * def.price - discounts;
  const avgNetPrice = players > 0 ? netRev / players : def.price;

  let fieldH = 0;
  let sessionsLabel = "";
  if (def.kind === "season") {
    const sess = format === "18x1.25" ? 18 : 16;
    const dur = def.sessionDurH ?? 1.25;
    fieldH = sess * dur * def.blocks;
    sessionsLabel = `${sess} × ${formatDurLabel(dur)}`;
  } else if (def.kind === "clinic") {
    const sess = def.fixedSessions ?? 8;
    const dur = def.fixedDurH ?? 1.25;
    fieldH = sess * dur * def.blocks;
    sessionsLabel = `${sess} × ${formatDurLabel(dur)}`;
  } else {
    const wks = def.campWeeks ?? 2;
    const days = def.campDaysPerWeek ?? 5;
    const sh = def.campSoccerH ?? 4;
    fieldH = wks * days * sh;
    sessionsLabel = `${wks} sem × ${sh} h/j`;
  }

  const fieldCost = def.fieldContract !== undefined ? def.fieldContract : fieldH * def.fieldRate;
  const coachCost = def.jpLed
    ? 0
    : def.coachRates.reduce((acc, r) => acc + r * fieldH, 0) * EMPLOYER_TAX;
  const kitCost = players * def.kit;
  const stripeCost = players * stripeFee(avgNetPrice, def.paymentsPerFamily ?? 1);
  const varCost = kitCost + stripeCost;
  const grantOffset = def.id === "camp" && withGrant ? -CAMP_GRANT : 0;
  const totalCost =
    fieldCost + coachCost + varCost + def.fixedOther + def.extraFixed + grantOffset;
  const profit = netRev - totalCost;
  const margin = netRev > 0 ? profit / netRev : 0;
  const ratio =
    def.coachRates.length > 0 ? def.cap / Math.max(1, def.blocks) / def.coachRates.length : 0;

  return {
    def,
    players,
    netRev,
    discounts,
    fieldCost,
    coachCost,
    kitCost,
    stripeCost,
    varCost,
    totalCost,
    profit,
    margin,
    ratio,
    hours: fieldH,
    sessionsLabel,
  };
}

export interface PlanTotals {
  players: number;
  cap: number;
  netRev: number;
  discounts: number;
  fieldCost: number;
  coachCost: number;
  kitCost: number;
  stripeCost: number;
  mktAndOther: number;
  grantOffset: number;
  totalCost: number;
  contribution: number;
  margin: number;
  xmas: number;
  seasonCharges: number;
  availableForSalary: number;
}

export function computeTotals(
  activeRows: ComputedRow[],
  pauseXmas: boolean,
  withGrant: boolean,
  fixedOverhead = 0,
  pastCatchUp = 0
): PlanTotals {
  const players = activeRows.reduce((s, r) => s + r.players, 0);
  const cap = activeRows.reduce((s, r) => s + r.def.cap, 0);
  const netRev = activeRows.reduce((s, r) => s + r.netRev, 0);
  const discounts = activeRows.reduce((s, r) => s + r.discounts, 0);
  const fieldCost = activeRows.reduce((s, r) => s + r.fieldCost, 0);
  const coachCost = activeRows.reduce((s, r) => s + r.coachCost, 0);
  const kitCost = activeRows.reduce((s, r) => s + r.kitCost, 0);
  const stripeCost = activeRows.reduce((s, r) => s + r.stripeCost, 0);
  const mktAndOther = activeRows.reduce((s, r) => s + r.def.fixedOther + r.def.extraFixed, 0);
  const grantOffset = activeRows.some((r) => r.def.id === "camp") && withGrant ? CAMP_GRANT : 0;
  const totalCost = activeRows.reduce((s, r) => s + r.totalCost, 0);
  const contribution = activeRows.reduce((s, r) => s + r.profit, 0);
  const margin = netRev > 0 ? contribution / netRev : 0;
  const xmas = pauseXmas ? 0 : CHRISTMAS_BOXES;
  const seasonCharges = fixedOverhead + pastCatchUp + xmas;
  const availableForSalary = contribution - seasonCharges;

  return {
    players,
    cap,
    netRev,
    discounts,
    fieldCost,
    coachCost,
    kitCost,
    stripeCost,
    mktAndOther,
    grantOffset,
    totalCost,
    contribution,
    margin,
    xmas,
    seasonCharges,
    availableForSalary,
  };
}

/** Les clubs autour d'un lieu, d'après le relevé de JP : jamais un bassin inventé. Distance à vol d'oiseau. */
export function computeSector(sectorKey: SectorKey, radiusKey: RadiusKey, captureKey: CaptureKey, clubs: MarketClub[]) {
  const model = SECTOR_MODELS[sectorKey];
  const maxKm = Number(radiusKey);
  const capturePct = Number(captureKey) / 100;
  const rows = clubs
    .map((c) => ({ ...c, km: Math.round(kmBetween(model, c)), recruits: Math.round(c.girls * capturePct) }))
    .filter((c) => c.km <= maxKm && c.girls > 0)
    .sort((a, b) => b.girls - a.girls);
  const totalGirls = rows.reduce((n, r) => n + r.girls, 0);
  const expectedPlayers = Math.round(totalGirls * capturePct);
  const noted = rows.filter((r) => r.note !== null);
  const weight = noted.reduce((n, r) => n + r.girls, 0);
  const verdict = expectedPlayers >= 64 ? "Assez pour 2 sites de 32" : expectedPlayers >= 32 ? "Assez pour 1 site complet (32)" : expectedPlayers >= 16 ? "1 bloc de départ (16)" : "Sous le seuil de 16";
  return { model, maxKm, rows, totalGirls, expectedPlayers, avgPerClub: rows.length ? expectedPlayers / rows.length : 0, note: weight ? noted.reduce((n, r) => n + r.note! * r.girls, 0) / weight : null, verdict };
}

export interface DetailLine {
  label: string;
  how: string;
  amount: number;
}
const nb = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
/** Chaque ligne du calcul d'un programme, dans l'ordre, jusqu'à son profit. La somme donne toujours le profit (testé). */
export function programDetail(r: ComputedRow, withGrant = false): DetailLine[] {
  const d = r.def;
  const lines: DetailLine[] = [
    { label: "Ventes au prix régulier", how: `${r.players} filles × ${fmtCAD(d.price)}`, amount: r.players * d.price },
    { label: "Rabais de parrainage", how: d.uses25Plus25 ? "25 % pour l'amie et 25 % pour la famille" : `${fmtCAD(d.flatRefCost ?? 0)} par fille référée`, amount: -r.discounts },
    { label: "Terrain", how: d.fieldContract !== undefined ? "Prix du contrat" : `${nb(r.hours)} h × ${nb(d.fieldRate)} $/h`, amount: -r.fieldCost },
    { label: "Éducateurs, charges comprises", how: d.jpLed ? "Donné par toi" : `${nb(r.hours)} h × (${d.coachRates.map(nb).join(" + ")}) $/h × 1,16`, amount: -r.coachCost },
    { label: "Trousse", how: `${r.players} filles × ${fmtCAD(d.kit)}`, amount: -r.kitCost },
    { label: "Frais de carte", how: "2,9 % + 0,30 $ par paiement", amount: -r.stripeCost },
    { label: "Marketing, assurance et matériel", how: "D'après la fiche du programme", amount: -(d.fixedOther + d.extraFixed) }
  ];
  if (d.id === "camp" && withGrant) lines.push({ label: "Subvention", how: "Confirmée par écrit", amount: CAMP_GRANT });
  return lines.filter((l) => l.amount !== 0);
}

/** Les mêmes programmes et le même remplissage que l'écran, pour le moteur de Ma paie. Un programme pas activé compte pour zéro. */
export function payHypothesis(programs: ProgramDef[], active: ComputedRow[], fill: number): Hypothesis {
  const on = new Map(active.map((r) => [r.def.scenarioId, r.def.cap ? r.players / r.def.cap : 0]));
  return { on: true, fill, programs: Object.fromEntries(programs.flatMap((p) => (p.scenarioId ? [[p.scenarioId, on.get(p.scenarioId) ?? 0]] : []))) };
}

/** Ce que la page compte pour un été, et les frais fixes connus d'un hiver, en dollars. */
export interface PageBudget {
  netRev: number;
  fieldCost: number;
  coachCost: number;
  otherCost: number;
  /** Frais de l'hiver qui ne sont pas dans ses fiches : montant fixe, et part des ventes. */
  winterFixed: number;
  winterShare: number;
  /** L'hiver New Valkyria du Plan maître, au même remplissage. */
  winter?: { netRev: number; fieldCost: number; coachCost: number; otherCost: number };
}
/** Ta paie avec le budget de l'écran plutôt que les achats du lancement : l'été porte ces montants, et l'hiver ceux de ses simulations
 *  au même remplissage, avec ses frais fixes. La même année se répète ensuite. Rien n'est enregistré ; les factures de la dernière saison
 *  sont enlevées par le moteur. */
export function pageSalary(input: SalaryInput, plan: SalaryPlan, b: PageBudget, fill: number): { plan: SalaryPlan; hypothesis: Hypothesis; winterSimulated: boolean } {
  const c = (n: number) => Math.round(n * 100);
  const summer = { inCents: c(b.netRev), fieldCents: c(b.fieldCost), coachCents: c(b.coachCost), otherCents: c(b.otherCost) };
  const ids = (label: string) => input.packs.filter((p) => p.season === label).flatMap(programsOf).map((x) => x.id);
  const sim = b.winter ? null : buildSeasons(input, { on: true, fill, programs: Object.fromEntries(ids(WINTERS[0]).map((id) => [id, fill])) }).find((s) => s.label === WINTERS[0] && s.source === "lancement");
  const winter = b.winter ? { inCents: c(b.winter.netRev), fieldCents: c(b.winter.fieldCost), coachCents: c(b.winter.coachCost), otherCents: c(b.winter.otherCost + b.winterFixed + b.winter.netRev * b.winterShare) } : sim ? { inCents: sim.inCents, fieldCents: sim.fieldCents, coachCents: sim.coachCents, otherCents: sim.otherCents + c(b.winterFixed) + Math.round(sim.inCents * b.winterShare) } : null;
  const seasons = Object.fromEntries([...SUMMERS.map((l) => [l, summer] as const), ...(winter ? WINTERS.map((l) => [l, winter] as const) : [])]);
  const off = input.packs.filter((p) => seasons[p.season]).flatMap((p) => p.list.map((x) => [x.id, 0] as const));
  return { plan: { ...plan, seasons: { ...plan.seasons, ...seasons } }, hypothesis: { on: true, fill: 0, programs: Object.fromEntries(off) }, winterSimulated: winter !== null };
}
const SUMMERS = ["Été 2027", "Été 2028"];
const WINTERS = ["Hiver 2027-2028", "Hiver 2028-2029"];

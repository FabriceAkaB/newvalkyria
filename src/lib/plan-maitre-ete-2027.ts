import type { LaunchScenario } from "@/lib/launch-scenarios-repo";
import { projectIsLive } from "@/lib/launch-calculator";
import { mergeKits } from "@/lib/project-simulator";

export type FormatKey = "18x1.25" | "16x1.25";
export type FillKey = "70" | "85" | "100";
export type RefKey = "20" | "30" | "40" | "50";
export type ScopeKey = "core" | "clinics" | "expansion" | "all";
export type SectorKey = "terrebonne" | "laval" | "lsl" | "mirabel" | "montreal" | "rivesud";
export type RadiusKey = "15" | "20" | "25";
export type CaptureKey = "2" | "3.5" | "5";

export interface CatchmentRing {
  clubOrZone: string;
  driveMin: 15 | 20 | 25;
  girlsPool: number;
  note: string;
}

export interface SectorModel {
  id: SectorKey;
  label: string;
  shortLabel: string;
  fieldRateLabel: string;
  rings: CatchmentRing[];
}

export const SECTOR_MODELS: Record<SectorKey, SectorModel> = {
  terrebonne: {
    id: "terrebonne",
    label: "Terrebonne / Mascouche",
    shortLabel: "Terrebonne",
    fieldRateLabel: "42–50 $/h (écoles)",
    rings: [
      { clubOrZone: "AS Terrebonne (local)", driveMin: 15, girlsPool: 650, note: "Cœur du secteur" },
      { clubOrZone: "AS Mascouche (local)", driveMin: 15, girlsPool: 450, note: "Très proche" },
      { clubOrZone: "Bois-des-Filion / Lorraine", driveMin: 20, girlsPool: 280, note: "Pont A-640" },
      { clubOrZone: "Lachenaie / Charlemagne", driveMin: 20, girlsPool: 320, note: "Est Terrebonne" },
      { clubOrZone: "Repentigny / Laval-Est", driveMin: 25, girlsPool: 520, note: "Couronne élargie" },
    ],
  },
  laval: {
    id: "laval",
    label: "Laval (Ste-Rose / Vimont)",
    shortLabel: "Laval",
    fieldRateLabel: "32 $/h nat. · 70 $/h <18h",
    rings: [
      { clubOrZone: "CS Étoiles de l'Est / Ste-Rose", driveMin: 15, girlsPool: 520, note: "Cœur Ste-Rose" },
      { clubOrZone: "CS Fabrose / Vimont-Auteuil", driveMin: 15, girlsPool: 540, note: "Proximité immédiate" },
      { clubOrZone: "CS Monteuil / Chomedey-Nord", driveMin: 20, girlsPool: 480, note: "Axe A-15 / A-440" },
      { clubOrZone: "Rosemère / Ste-Thérèse (sud)", driveMin: 20, girlsPool: 310, note: "Débordement Rive-Nord" },
      { clubOrZone: "CS Laval / St-François", driveMin: 25, girlsPool: 460, note: "Couronne élargie" },
    ],
  },
  lsl: {
    id: "lsl",
    label: "Lac-Saint-Louis (West Island)",
    shortLabel: "Lac-St-Louis",
    fieldRateLabel: "50–65 $/h",
    rings: [
      { clubOrZone: "Lakeshore / Pointe-Claire", driveMin: 15, girlsPool: 780, note: "Fort bassin féminin" },
      { clubOrZone: "Dollard / Pierrefonds", driveMin: 15, girlsPool: 680, note: "Très dense" },
      { clubOrZone: "Kirkland / Beaconsfield", driveMin: 20, girlsPool: 520, note: "Axe A-40 / A-20" },
      { clubOrZone: "Dorval / Lachine", driveMin: 20, girlsPool: 380, note: "Est West Island" },
      { clubOrZone: "Île-Perrot / Vaudreuil", driveMin: 25, girlsPool: 540, note: "Pont Galipeault" },
    ],
  },
  mirabel: {
    id: "mirabel",
    label: "Mirabel / Blainville-Nord",
    shortLabel: "Mirabel",
    fieldRateLabel: "42–50 $/h",
    rings: [
      { clubOrZone: "CS Mirabel (St-Janvier / St-Aug.)", driveMin: 15, girlsPool: 520, note: "Croissance familles" },
      { clubOrZone: "AS Blainville (nord)", driveMin: 15, girlsPool: 460, note: "Proximité directe" },
      { clubOrZone: "St-Jérôme (sud) / Bellefeuille", driveMin: 20, girlsPool: 390, note: "Axe A-15" },
      { clubOrZone: "Ste-Anne-des-Plaines", driveMin: 20, girlsPool: 220, note: "Route 335" },
      { clubOrZone: "St-Eustache / Deux-Montagnes", driveMin: 25, girlsPool: 440, note: "Axe A-640" },
    ],
  },
  montreal: {
    id: "montreal",
    label: "Montréal (Ahuntsic / St-Laurent)",
    shortLabel: "Montréal",
    fieldRateLabel: "62 $/h petit synth.",
    rings: [
      { clubOrZone: "CS St-Laurent", driveMin: 15, girlsPool: 540, note: "Cœur du secteur" },
      { clubOrZone: "CS Ahuntsic / Bordeaux", driveMin: 15, girlsPool: 510, note: "Proximité immédiate" },
      { clubOrZone: "CS Mont-Royal / Outremont", driveMin: 20, girlsPool: 490, note: "Forte demande académies" },
      { clubOrZone: "CS Villeray / Rosemont-Nord", driveMin: 20, girlsPool: 420, note: "Axe A-40" },
      { clubOrZone: "Laval-des-Rapides / Chomedey-Sud", driveMin: 25, girlsPool: 440, note: "Pont Lachapelle" },
    ],
  },
  rivesud: {
    id: "rivesud",
    label: "Rive-Sud (Brossard / Longueuil)",
    shortLabel: "Rive-Sud",
    fieldRateLabel: "50–65 $/h",
    rings: [
      { clubOrZone: "AS Brossard", driveMin: 15, girlsPool: 640, note: "Cœur Brossard" },
      { clubOrZone: "CS Longueuil / St-Hubert", driveMin: 15, girlsPool: 720, note: "Grand bassin" },
      { clubOrZone: "La Prairie / Candiac", driveMin: 20, girlsPool: 460, note: "Axe A-30 / Rte 132" },
      { clubOrZone: "St-Lambert / Greenfield Park", driveMin: 20, girlsPool: 340, note: "Très accessible" },
      { clubOrZone: "Boucherville / St-Bruno", driveMin: 25, girlsPool: 580, note: "2e succursale possible" },
    ],
  },
};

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

export const BASELINE_PROGRAMS: ProgramDef[] = [
  {
    id: "st-jerome",
    name: "Pré-académie St-Jérôme",
    shortName: "St-Jérôme",
    group: "core",
    kind: "season",
    price: 675,
    cap: 24,
    blocks: 1,
    coachesLabel: "3 coachs (35 / 25 / 25 $/h) · 1:8",
    coachRates: [35, 25, 25],
    fieldRate: 50,
    kit: 45,
    fixedOther: 500,
    extraFixed: 0,
    uses25Plus25: true,
    formatNote: "1 bloc × 24 pl (2e bloc dès 20 inscrites + liste d'attente)",
    lancementNote: "24 pl (au lieu de 22), kit 45 $, mktg/assur 500 $",
  },
  {
    id: "rosemere",
    name: "Pré-académie Rosemère",
    shortName: "Rosemère",
    group: "core",
    kind: "season",
    price: 675,
    cap: 32,
    blocks: 2,
    coachesLabel: "2 coachs/bloc (35 / 25 $/h) · 1:8",
    coachRates: [35, 25],
    fieldRate: 50,
    kit: 45,
    fixedOther: 500,
    extraFixed: 0,
    uses25Plus25: true,
    formatNote: "2 blocs dos-à-dos × 16 pl = 32 pl",
    lancementNote: "Ouvrir 16 pl, débloquer le 2e bloc dès 14 inscrites",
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
    formatNote: "2 blocs dos-à-dos × 20 pl = 40 pl · séances 1h25",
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
    fieldRate: 48,
    kit: 0,
    fixedOther: 200,
    extraFixed: 0,
    fixedSessions: 8,
    fixedDurH: 1.25,
    uses25Plus25: false,
    flatRefShare: 0.3,
    flatRefCost: 50,
    formatNote: "8 × 1h15 (10 h) · 229 $ prix membre (upsell)",
    lancementNote: "Corrigé de 8×2h @ 249 $ (32,5 % réel) à 8×1h15 @ 279 $",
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
    lancementNote: "Zéro risque fixe · Seuil GO à 16 inscrites",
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
    lancementNote: "Zéro risque fixe · Seuil GO à 16 inscrites",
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

export function fmtCAD(n: number): string {
  const sign = n < 0 ? "−" : "";
  const abs = Math.round(Math.abs(n));
  return `${sign}${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} $`;
}

export function fmtPct(v: number): string {
  return `${(v * 100).toFixed(1).replace(".", ",")} %`;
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

export function computeSector(sectorKey: SectorKey, radiusKey: RadiusKey, captureKey: CaptureKey) {
  const model = SECTOR_MODELS[sectorKey];
  const maxMin = Number(radiusKey);
  const capturePct = Number(captureKey) / 100;
  const activeRings = model.rings
    .filter((r) => r.driveMin <= maxMin)
    .map((r) => ({
      ...r,
      recruits: Math.max(1, Math.round(r.girlsPool * capturePct)),
    }));
  const totalGirls = activeRings.reduce((s, r) => s + r.girlsPool, 0);
  const expectedPlayers = Math.round(totalGirls * capturePct);
  const avgPerClub = activeRings.length > 0 ? expectedPlayers / activeRings.length : 0;
  const blocksSupported =
    expectedPlayers >= 56
      ? "2 succursales (64 pl)"
      : expectedPlayers >= 28
        ? "1 succursale complète (32 pl)"
        : expectedPlayers >= 16
          ? "1 bloc de départ (16 pl)"
          : "Sous le seuil GO (16 pl)";
  return {
    model,
    maxMin,
    capturePct,
    activeRings,
    totalGirls,
    expectedPlayers,
    avgPerClub,
    blocksSupported,
  };
}

/** Méthode de lancement de lieu (JP, 24 déc. 2026) : un livre par lieu qu'on ouvre (étapes, familles réservées, rapports,
 *  coûts, ce qu'on a appris), et une méthode commune que les livres nourrissent. Règles pures, testées.
 *  Règle numéro un de JP : aucun lieu n'ouvre tant qu'il n'y a pas assez de familles, et on n'avance pas d'argent. */

import { daysBetween, isIsoDate } from "@/lib/launch-calculator";

export type ProgramKind = "camp" | "soccer" | "parascolaire" | "autre";
export const PROGRAM_KINDS: { key: ProgramKind; label: string; unit: string }[] = [
  { key: "camp", label: "Camp de jour", unit: "enfants par semaine" },
  { key: "soccer", label: "Programme de soccer", unit: "enfants" },
  { key: "parascolaire", label: "Parascolaire", unit: "enfants" },
  { key: "autre", label: "Autre", unit: "enfants" }
];
export const programLabel = (k: ProgramKind) => PROGRAM_KINDS.find((p) => p.key === k)!.label;
export const unitOf = (k: ProgramKind) => PROGRAM_KINDS.find((p) => p.key === k)!.unit;

/** Où en est le livre. « ouvert » = la première séance a eu lieu. */
export type BookState = "prepare" | "ouvert" | "ferme" | "abandonne";
export const BOOK_STATES: Record<BookState, string> = { prepare: "En préparation", ouvert: "Ouvert", ferme: "Fermé", abandonne: "Pas ouvert" };

export type FamilyState = "interessee" | "reservee" | "non";
export const FAMILY_STATES: { key: FamilyState; label: string }[] = [
  { key: "interessee", label: "Intéressée" },
  { key: "reservee", label: "Réservée" },
  { key: "non", label: "Non" }
];
/** Une famille du secteur. Le nom du parent seulement, jamais celui d'un enfant. */
export interface BookFamilyRow {
  id: string;
  parent: string;
  /** Courriel quand elle vient du carnet des familles : sert à ne pas la proposer deux fois. */
  email: string | null;
  kids: number;
  /** Camp : nombre de semaines réservées. Toujours 1 pour le reste. */
  weeks: number;
  state: FamilyState;
  on: string;
}

export interface CostRow {
  id: string;
  label: string;
  plannedCents: number | null;
  actualCents: number | null;
  /** Jour où c'est payé : sert à voir l'argent avancé avant l'ouverture. */
  paidOn: string | null;
}

export type LogKind = "rapport" | "appel" | "donnee" | "probleme" | "note";
export const LOG_KINDS: { key: LogKind; label: string }[] = [
  { key: "rapport", label: "Rapport" },
  { key: "appel", label: "Appel ou courriel" },
  { key: "donnee", label: "Chiffre" },
  { key: "probleme", label: "Problème" },
  { key: "note", label: "Note" }
];
export interface LogRow {
  id: string;
  on: string;
  kind: LogKind;
  text: string;
}

export type LessonKind = "garder" | "eviter";
export interface LessonRow {
  id: string;
  kind: LessonKind;
  text: string;
  /** Étape de la méthode que ça touche ; vide = le lancement en général. */
  step: string | null;
  /** Montré dans la méthode et dans chaque prochain livre. */
  inMethod: boolean;
}

export interface StepMark {
  done: boolean;
  /** « Pas besoin ici » : l'étape ne bloque plus. */
  skip: boolean;
  on: string | null;
  note: string;
}

export interface VenueBook {
  id: string;
  name: string;
  city: string;
  address: string;
  program: ProgramKind;
  state: BookState;
  /** Lieu ouvert avant la méthode : son livre se remplit après coup, la règle des familles ne s'applique pas. */
  legacy: boolean;
  contact: string;
  startedOn: string;
  targetOn: string | null;
  openedOn: string | null;
  closedOn: string | null;
  closedWhy: string;
  /** Familles à moins de X km de la ville. */
  radiusKm: number;
  /** Camp : nombre de semaines offertes. */
  weeks: number;
  breakEven: number | null;
  targetPresent: number | null;
  required: number | null;
  /** Dernier jour pour annuler le terrain sans frais. */
  cancelBy: string | null;
  /** Fiche de Lancer un projet qui chiffre ce lieu. */
  scenarioId: string | null;
  steps: Record<string, StepMark>;
  families: BookFamilyRow[];
  costs: CostRow[];
  log: LogRow[];
  lessons: LessonRow[];
  /** Le bilan, après l'ouverture. */
  reachedAtOpening: number | null;
  present: number | null;
  revenueCents: number | null;
  satisfaction: number | null;
  withoutJp: boolean | null;
  again: "oui" | "ajuster" | "non" | null;
  updatedAt: string;
}

// ── La méthode ───────────────────────────────────────────────────

export const PHASES = [
  { key: "secteur", label: "Choisir le secteur" },
  { key: "terrain", label: "Trouver le terrain" },
  { key: "familles", label: "Remplir avant d'ouvrir" },
  { key: "equipe", label: "Monter l'équipe" },
  { key: "ouvrir", label: "Ouvrir" },
  { key: "apprendre", label: "Apprendre" }
] as const;
export type PhaseKey = (typeof PHASES)[number]["key"];

export interface MethodStep {
  key: string;
  phase: PhaseKey;
  label: string;
  how: string;
  /** Doit être faite avant le premier jour. */
  must: boolean;
  /** Retirée de la méthode : les livres qui l'avaient faite la gardent. */
  off: boolean;
}
export interface Method {
  steps: MethodStep[];
  /** Seuils proposés à un nouveau camp (estimations, à confirmer par JP). Les autres programmes n'en ont pas encore. */
  camp: { breakEven: number | null; targetPresent: number | null; required: number | null };
  updatedAt: string | null;
}

const step = (key: string, phase: PhaseKey, label: string, how: string, must = false): MethodStep => ({ key, phase, label, how, must, off: false });
/** Première version, à corriger par JP : ce que l'admin demande déjà avant un lancement (Lancer un projet) et ses règles. */
export const DEFAULT_METHOD: Method = {
  steps: [
    step("familles-secteur", "secteur", "Compter nos familles dans le secteur", "Le livre les compte tout seul d'après la ville."),
    step("programme", "secteur", "Choisir ce qu'on lance, pour quels âges et quels jours", ""),
    step("contacts", "terrain", "Contacter plusieurs lieux et noter leur prix à l'heure", "Ville, école, centre sportif. Garde aussi les refus dans le journal."),
    step("visite", "terrain", "Visiter le lieu", "Accès, surface, vestiaires, stationnement, toilettes."),
    step("annulation", "terrain", "Négocier une date limite pour annuler sans frais", "Écris-la dans le livre : l'admin te prévient avant.", true),
    step("ecrit", "terrain", "Avoir le terrain et le prix confirmés par écrit", "Range l'entente dans les fichiers du livre.", true),
    step("assurance", "terrain", "Confirmer l'assurance pour ce lieu", "", true),
    step("liste", "familles", "Monter la liste des familles intéressées", "Nos familles du secteur d'abord, puis les nouvelles."),
    step("reservations", "familles", "Prendre les réservations", "Aucun camp payé d'avance (JP, 24 déc. 2026)."),
    step("responsable", "equipe", "Choisir qui s'occupe du lieu", "Quelqu'un qui peut le faire rouler sans JP."),
    step("coachs", "equipe", "Confirmer au moins 2 adultes par groupe", "Une fois le nombre de familles atteint. Antécédents et premiers soins à jour.", true),
    step("formation", "equipe", "Montrer la méthode Valkyria à l'équipe", ""),
    step("materiel", "ouvrir", "Préparer le matériel du lieu", ""),
    step("message", "ouvrir", "Donner l'horaire et l'adresse aux familles", "", true),
    step("premiere", "ouvrir", "Noter le rapport de la première séance", "Ce qui a marché, ce qui a manqué."),
    step("avis", "apprendre", "Demander l'avis des familles", ""),
    step("bilan", "apprendre", "Faire le bilan et noter ce qu'on refait ou pas", "")
  ],
  camp: { breakEven: 17, targetPresent: 20, required: 25 },
  updatedAt: null
};

/** Les postes de départ d'un livre, sans montant : un montant inconnu reste vide. */
const FIRST_COSTS = ["Terrain", "Coachs", "Matériel", "Publicité", "Assurance"];

// ── Nettoyage ────────────────────────────────────────────────────

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const day = (x: unknown) => (isIsoDate(x) ? x : null);
const count = (x: unknown, max: number, min = 0): number | null => {
  const n = typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null;
};
const oneOf = <T extends string>(x: unknown, list: readonly T[], fallback: T): T => (list.includes(x as T) ? (x as T) : fallback);
const id = (x: unknown) => (typeof x === "string" && /^[a-z0-9-]{1,40}$/i.test(x) ? x : null);
const rows = <T>(x: unknown, max: number, f: (r: any) => T | null): T[] => (Array.isArray(x) ? x : []).map((r) => (r && typeof r === "object" ? f(r) : null)).filter((r) => r !== null).slice(0, max);
const MAX_CENTS = 100_000_000;

export function normalizeMark(x: any): StepMark {
  const skip = x?.skip === true;
  return { done: x?.done === true && !skip, skip, on: day(x?.on), note: text(x?.note, 600) };
}

const ITEMS = {
  families: (r: any, today: string): BookFamilyRow | null =>
    id(r.id) && text(r.parent, 80)
      ? { id: r.id, parent: text(r.parent, 80), email: text(r.email, 120).toLowerCase() || null, kids: count(r.kids, 200, 1) ?? 1, weeks: count(r.weeks, 52, 1) ?? 1, state: oneOf(r.state, ["interessee", "reservee", "non"] as const, "interessee"), on: day(r.on) ?? today }
      : null,
  costs: (r: any): CostRow | null => (id(r.id) && text(r.label, 80) ? { id: r.id, label: text(r.label, 80), plannedCents: count(r.plannedCents, MAX_CENTS), actualCents: count(r.actualCents, MAX_CENTS), paidOn: day(r.paidOn) } : null),
  log: (r: any, today: string): LogRow | null => (id(r.id) && text(r.text, 6000) ? { id: r.id, on: day(r.on) ?? today, kind: oneOf(r.kind, LOG_KINDS.map((k) => k.key), "note"), text: text(r.text, 6000) } : null),
  lessons: (r: any): LessonRow | null => (id(r.id) && text(r.text, 600) ? { id: r.id, kind: oneOf(r.kind, ["garder", "eviter"] as const, "garder"), text: text(r.text, 600), step: id(r.step), inMethod: r.inMethod !== false } : null)
};
export type ListKey = keyof typeof ITEMS;
export const LIST_KEYS = Object.keys(ITEMS) as ListKey[];
const LIST_MAX: Record<ListKey, number> = { families: 400, costs: 60, log: 600, lessons: 100 };

export function normalizeBook(raw: any, today: string): VenueBook {
  const steps: Record<string, StepMark> = {};
  for (const [k, v] of Object.entries(raw?.steps ?? {})) if (id(k)) steps[k] = normalizeMark(v);
  return {
    id: String(raw?.id ?? ""),
    name: text(raw?.name, 100),
    city: text(raw?.city, 80),
    address: text(raw?.address, 200),
    program: oneOf(raw?.program, PROGRAM_KINDS.map((p) => p.key), "autre"),
    state: oneOf(raw?.state, Object.keys(BOOK_STATES) as BookState[], "prepare"),
    legacy: raw?.legacy === true,
    contact: text(raw?.contact, 300),
    startedOn: day(raw?.startedOn) ?? today,
    targetOn: day(raw?.targetOn),
    openedOn: day(raw?.openedOn),
    closedOn: day(raw?.closedOn),
    closedWhy: text(raw?.closedWhy, 600),
    radiusKm: count(raw?.radiusKm, 60, 1) ?? 10,
    weeks: count(raw?.weeks, 52, 1) ?? 1,
    breakEven: count(raw?.breakEven, 1000, 1),
    targetPresent: count(raw?.targetPresent, 1000, 1),
    required: count(raw?.required, 1000, 1),
    cancelBy: day(raw?.cancelBy),
    scenarioId: id(raw?.scenarioId),
    steps,
    families: rows(raw?.families, LIST_MAX.families, (r) => ITEMS.families(r, today)),
    costs: rows(raw?.costs, LIST_MAX.costs, ITEMS.costs),
    log: rows(raw?.log, LIST_MAX.log, (r) => ITEMS.log(r, today)),
    lessons: rows(raw?.lessons, LIST_MAX.lessons, ITEMS.lessons),
    reachedAtOpening: count(raw?.reachedAtOpening, 10000),
    present: count(raw?.present, 10000),
    revenueCents: count(raw?.revenueCents, MAX_CENTS),
    satisfaction: count(raw?.satisfaction, 10),
    withoutJp: typeof raw?.withoutJp === "boolean" ? raw.withoutJp : null,
    again: raw?.again === "oui" || raw?.again === "ajuster" || raw?.again === "non" ? raw.again : null,
    updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : ""
  };
}

export function normalizeMethod(raw: any): Method {
  if (!raw || !Array.isArray(raw.steps)) return DEFAULT_METHOD;
  const seen = new Set<string>();
  const steps = rows(raw.steps, 80, (r): MethodStep | null => {
    const key = id(r.key);
    if (!key || seen.has(key) || !text(r.label, 160)) return null;
    seen.add(key);
    return { key, phase: oneOf(r.phase, PHASES.map((p) => p.key), "apprendre"), label: text(r.label, 160), how: text(r.how, 600), must: r.must === true, off: r.off === true };
  });
  const c = raw.camp ?? {};
  return { steps, camp: { breakEven: count(c.breakEven, 1000, 1), targetPresent: count(c.targetPresent, 1000, 1), required: count(c.required, 1000, 1) }, updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null };
}

// ── Créer et modifier un livre ───────────────────────────────────

export interface NewBook {
  id: string;
  name: string;
  city: string;
  address?: string;
  program: ProgramKind;
  /** Lieu déjà ouvert : jour de la première séance, s'il est connu. */
  legacy?: boolean;
  openedOn?: string | null;
}

export function createBook(input: NewBook, method: Method, today: string): VenueBook {
  const b = normalizeBook({ ...input, startedOn: input.legacy && input.openedOn ? input.openedOn : today, state: input.legacy ? "ouvert" : "prepare", costs: FIRST_COSTS.map((label, i) => ({ id: `poste-${i + 1}`, label })) }, today);
  if (!b.name) throw new Error("Donne un nom au lieu.");
  if (b.program === "camp" && !b.legacy) Object.assign(b, method.camp);
  return b;
}

/** Les champs qu'on change directement ; l'état passe par `openBook`, `closeBook` et `reopenBook`. */
export const BOOK_FIELDS = ["name", "city", "address", "program", "contact", "startedOn", "targetOn", "openedOn", "radiusKm", "weeks", "breakEven", "targetPresent", "required", "cancelBy", "scenarioId", "present", "revenueCents", "satisfaction", "withoutJp", "again"] as const;
export type BookField = (typeof BOOK_FIELDS)[number];

export function setFields(b: VenueBook, fields: Partial<Record<BookField, unknown>>, today: string): VenueBook {
  const next: any = { ...b };
  for (const k of BOOK_FIELDS) if (k in fields) next[k] = fields[k];
  const out = normalizeBook(next, today);
  if (!out.name) throw new Error("Donne un nom au lieu.");
  // Un jour d'ouverture se corrige sur un lieu ouvert ; il n'ouvre jamais un lieu.
  if (b.state === "prepare" || b.state === "abandonne") out.openedOn = null;
  return out;
}

export function putItem(b: VenueBook, list: ListKey, raw: unknown, today: string): VenueBook {
  const item = raw && typeof raw === "object" ? (ITEMS[list] as (r: any, t: string) => { id: string } | null)(raw, today) : null;
  if (!item) throw new Error("Il manque le texte ou le nom.");
  const all = b[list] as { id: string }[];
  const at = all.findIndex((x) => x.id === item.id);
  if (at < 0 && all.length >= LIST_MAX[list]) throw new Error("Cette liste est pleine.");
  return { ...b, [list]: at < 0 ? [...all, item] : all.map((x, i) => (i === at ? item : x)) };
}

export const removeItem = (b: VenueBook, list: ListKey, itemId: string): VenueBook => ({ ...b, [list]: (b[list] as { id: string }[]).filter((x) => x.id !== itemId) });

// ── Règle numéro un : assez de familles ──────────────────────────

/** Enfants réservés ; pour un camp, la moyenne par semaine offerte, arrondie vers le bas. */
export function reserved(b: Pick<VenueBook, "families" | "program" | "weeks">): number {
  const list = b.families.filter((f) => f.state === "reservee");
  if (b.program !== "camp") return list.reduce((n, f) => n + f.kids, 0);
  return Math.floor(list.reduce((n, f) => n + f.kids * Math.min(f.weeks, b.weeks), 0) / b.weeks);
}
export const interested = (b: Pick<VenueBook, "families">) => b.families.filter((f) => f.state === "interessee").reduce((n, f) => n + f.kids, 0);

export type GateKey = "seuil" | "pas-encore" | "on-ouvre";
export interface Gate {
  key: GateKey;
  title: string;
  detail: string;
  reached: number;
  missing: number;
  /** Étapes obligatoires pas encore faites. */
  todo: MethodStep[];
  /** Tout est réuni : le premier jour peut être noté. */
  ready: boolean;
}

export const liveSteps = (m: Method) => m.steps.filter((s) => !s.off);
export const isSettled = (b: Pick<VenueBook, "steps">, key: string) => Boolean(b.steps[key]?.done || b.steps[key]?.skip);

export function gateOf(b: VenueBook, m: Method): Gate {
  const reached = reserved(b);
  const todo = liveSteps(m).filter((s) => s.must && !isSettled(b, s.key));
  if (b.required === null) return { key: "seuil", title: "Pas encore", detail: "Choisis d'abord combien d'enfants il faut pour ouvrir.", reached, missing: 0, todo, ready: false };
  const missing = Math.max(0, b.required - reached);
  if (missing) return { key: "pas-encore", title: "Pas encore", detail: `Il manque ${missing} ${missing > 1 ? "réservations" : "réservation"} pour ouvrir.`, reached, missing, todo, ready: false };
  return {
    key: "on-ouvre",
    title: "On ouvre",
    detail: todo.length ? `Assez de familles. Reste ${todo.length} ${todo.length > 1 ? "étapes obligatoires" : "étape obligatoire"} avant le premier jour.` : "Assez de familles, et tout ce qui est obligatoire est fait.",
    reached,
    missing: 0,
    todo,
    ready: !todo.length
  };
}

export function openBook(b: VenueBook, m: Method, on: string, today: string): VenueBook {
  if (b.state !== "prepare") throw new Error("Ce lieu n'est pas en préparation.");
  if (!isIsoDate(on) || on > today) throw new Error("Note le premier jour une fois qu'il a eu lieu.");
  const g = gateOf(b, m);
  if (g.key !== "on-ouvre") throw new Error(`Pas assez de familles pour ouvrir. ${g.detail}`);
  if (!g.ready) throw new Error(`Il reste à faire : ${g.todo.map((s) => s.label.toLowerCase()).join(", ")}.`);
  return { ...b, state: "ouvert", openedOn: on, reachedAtOpening: g.reached };
}

/** On ferme un lieu ouvert, ou on laisse tomber avant d'ouvrir : le livre reste, avec la raison. */
export function closeBook(b: VenueBook, why: string, today: string): VenueBook {
  if (b.state !== "ouvert" && b.state !== "prepare") throw new Error("Ce livre est déjà fermé.");
  if (!why.trim()) throw new Error("Écris pourquoi : c'est ce qui servira au prochain lieu.");
  return { ...b, state: b.state === "ouvert" ? "ferme" : "abandonne", closedOn: today, closedWhy: text(why, 600) };
}
export const reopenBook = (b: VenueBook): VenueBook => (b.state === "ferme" ? { ...b, state: "ouvert", closedOn: null } : b.state === "abandonne" ? { ...b, state: "prepare", closedOn: null } : b);

/** Le terrain se paie si on dépasse la date sans annuler : prévenir 14 jours avant tant qu'il manque des familles. */
export const CANCEL_WARNING_DAYS = 14;
export function cancelAlert(b: VenueBook, m: Method, today: string): { late: boolean; days: number; text: string } | null {
  if (b.state !== "prepare" || !b.cancelBy) return null;
  const g = gateOf(b, m);
  if (g.key === "on-ouvre") return null;
  const days = daysBetween(today, b.cancelBy);
  if (days > CANCEL_WARNING_DAYS) return null;
  const why = g.key === "seuil" ? "le nombre d'enfants pour ouvrir n'est pas choisi" : `il manque ${g.missing} ${g.missing > 1 ? "réservations" : "réservation"}`;
  if (days < 0) return { late: true, days, text: `La date pour annuler sans frais est passée, et ${why}.` };
  return { late: false, days, text: `${days === 0 ? "Dernier jour" : days === 1 ? "Il reste 1 jour" : `Il reste ${days} jours`} pour annuler le terrain sans frais, et ${why}.` };
}

// ── Argent ───────────────────────────────────────────────────────

export interface BookMoney {
  plannedCents: number;
  actualCents: number;
  /** Postes sans aucun montant : le total n'est pas complet. */
  unknown: string[];
  /** Payé avant le premier jour. JP n'en veut pas. */
  advancedCents: number;
  leftCents: number | null;
}
export function bookMoney(b: Pick<VenueBook, "costs" | "openedOn" | "revenueCents">): BookMoney {
  const sum = (f: (c: CostRow) => number | null) => b.costs.reduce((n, c) => n + (f(c) ?? 0), 0);
  const actualCents = sum((c) => c.actualCents);
  const known = b.costs.some((c) => c.actualCents !== null);
  return {
    plannedCents: sum((c) => c.plannedCents),
    actualCents,
    unknown: b.costs.filter((c) => c.plannedCents === null && c.actualCents === null).map((c) => c.label),
    advancedCents: sum((c) => (c.paidOn && (!b.openedOn || c.paidOn < b.openedOn) ? c.actualCents : 0)),
    leftCents: b.revenueCents !== null && known ? b.revenueCents - actualCents : null
  };
}

// ── Ce que les livres apprennent à la méthode ────────────────────

export interface Learned extends LessonRow {
  bookId: string;
  book: string;
}
/** Les leçons à montrer dans la méthode et dans les autres livres. */
export const learnedFrom = (books: VenueBook[], exceptId?: string): Learned[] => books.filter((b) => b.id !== exceptId).flatMap((b) => b.lessons.filter((l) => l.inMethod).map((l) => ({ ...l, bookId: b.id, book: b.name })));

export interface StepFact {
  done: number;
  skipped: number;
  /** Délai médian entre l'étape et l'ouverture, en jours (positif = avant). null = pas assez de dates. */
  daysBefore: number | null;
}
const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? Math.round((s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2) : null;
};
export function stepFacts(books: VenueBook[], key: string): StepFact {
  const marks = books.map((b) => ({ b, m: b.steps[key] })).filter((x) => x.m);
  return {
    done: marks.filter((x) => x.m.done).length,
    skipped: marks.filter((x) => x.m.skip).length,
    daysBefore: median(marks.filter((x) => x.m.done && x.m.on && x.b.openedOn && !x.b.legacy).map((x) => daysBetween(x.m.on!, x.b.openedOn!)))
  };
}

export interface BookResult {
  id: string;
  name: string;
  state: BookState;
  legacy: boolean;
  program: ProgramKind;
  /** Jours entre le début du livre et la première séance. */
  daysToOpen: number | null;
  reached: number | null;
  required: number | null;
  present: number | null;
  breakEven: number | null;
  actualCents: number | null;
  leftCents: number | null;
  withoutJp: boolean | null;
  again: VenueBook["again"];
  /** Ce que la règle regarde : vrai, faux, ou pas encore noté. */
  checks: { label: string; ok: boolean | null }[];
}
/** Un coût réel jusqu'à 10 % au-dessus du prévu compte comme respecté. */
export const COST_SLACK = 0.1;

export function resultOf(b: VenueBook): BookResult {
  const money = bookMoney(b);
  const compared = b.costs.filter((c) => c.plannedCents !== null && c.actualCents !== null);
  const planned = compared.reduce((n, c) => n + c.plannedCents!, 0);
  const actual = compared.reduce((n, c) => n + c.actualCents!, 0);
  return {
    id: b.id,
    name: b.name,
    state: b.state,
    legacy: b.legacy,
    program: b.program,
    daysToOpen: b.openedOn && !b.legacy ? daysBetween(b.startedOn, b.openedOn) : null,
    reached: b.state === "prepare" ? reserved(b) : b.reachedAtOpening,
    required: b.required,
    present: b.present,
    breakEven: b.breakEven,
    actualCents: b.costs.some((c) => c.actualCents !== null) ? money.actualCents : null,
    leftCents: money.leftCents,
    withoutJp: b.withoutJp,
    again: b.again,
    checks: [
      { label: "Assez d'enfants pour ne pas perdre", ok: b.present !== null && b.breakEven !== null ? b.present >= b.breakEven : null },
      { label: "Coûts tenus", ok: compared.length ? actual <= planned * (1 + COST_SLACK) : null },
      { label: "A roulé sans JP", ok: b.withoutJp }
    ]
  };
}

export const NEEDED_REPORTS = 2;
export interface Repeat {
  key: "trop-tot" | "oui" | "pas-encore";
  title: string;
  detail: string;
  /** Lieux ouverts avec la méthode dont le bilan est complet. */
  complete: number;
}
/** Est-ce que la méthode se répète ? Il faut 2 lieux ouverts avec elle, bilan complet, qui passent les 3 points. */
export function repeats(books: VenueBook[]): Repeat {
  const list = books.filter((b) => !b.legacy && (b.state === "ouvert" || b.state === "ferme")).map(resultOf);
  const complete = list.filter((r) => r.checks.every((c) => c.ok !== null));
  if (complete.length < NEEDED_REPORTS) return { key: "trop-tot", title: "Trop tôt pour le dire", detail: `Il faut ${NEEDED_REPORTS} lieux ouverts avec la méthode, avec leur bilan complet. Tu en as ${complete.length}.`, complete: complete.length };
  const failed = complete.filter((r) => r.checks.some((c) => !c.ok));
  if (!failed.length) return { key: "oui", title: "Oui, ça se répète", detail: `${complete.length} lieux ont assez d'enfants, tiennent leurs coûts et roulent sans JP.`, complete: complete.length };
  const why = [...new Set(failed.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => c.label.toLowerCase())))];
  return { key: "pas-encore", title: "Pas encore", detail: `${failed.map((r) => r.name).join(", ")} : à régler, ${why.join(", ")}.`, complete: complete.length };
}

/** Prochaine étape d'un livre, dans l'ordre de la méthode. */
export const nextStep = (b: VenueBook, m: Method): MethodStep | null => (b.state === "ferme" || b.state === "abandonne" ? null : (PHASES.flatMap((p) => liveSteps(m).filter((s) => s.phase === p.key)).find((s) => !isSettled(b, s.key)) ?? null));
export const progressOf = (b: VenueBook, m: Method) => ({ done: liveSteps(m).filter((s) => isSettled(b, s.key)).length, total: liveSteps(m).length });


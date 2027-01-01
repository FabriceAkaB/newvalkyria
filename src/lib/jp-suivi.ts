import { addDays, mondayOf, type CalEvent } from "@/lib/jp-core";
import type { PersoPlan } from "@/lib/perso-plan";
import { rescheduleTasks } from "@/lib/mandalart-reschedule";

/** Suivi & Challenges, espace JP (1er janv. 2027, d'après son « Plan de suivi point par point ») : « je ne dois pas trop réfléchir ».
 *  Trois priorités au plus par jour, rangées dans ses blocs d'agenda ; un défi par semaine avec une seule barre ; trois choses par mois ;
 *  ce qui n'est pas fait passe au lendemain, une date fixe ne bouge jamais. Le plan (défis, cibles, montants) vit en base, jamais ici : le
 *  dépôt est public. Pur, testé. */

export type Block = "promouvoir" | "construire" | "coaching" | "terrain";
export const BLOCKS: Block[] = ["promouvoir", "construire", "coaching", "terrain"];
export const BLOCK_LABEL: Record<Block, string> = { promouvoir: "Promouvoir", construire: "Construire", coaching: "Programme et coaching", terrain: "Terrain" };
export type Side = "nv" | "perso" | "both";
export const SIDE_LABEL: Record<Side, string> = { nv: "New Valkyria", perso: "JP Coach", both: "Les deux" };

/** Ce que la tâche garde dans `team_tasks.suivi`. */
export interface SuiviMeta {
  week: string;
  /** Objectif du mois : « 2027-01.1 ». Le report décale seulement les tâches du même objectif. */
  goal: string | null;
  block: Block;
  side: Side;
  priority: 1 | 2 | 3;
  min: number;
  fixed: boolean;
  /** Date d'origine, avant tout report. */
  planned: string;
  moved: number;
  /** « Faire en premier » : le mot de JP passe avant le calcul. */
  top?: boolean;
  log?: { on: string; from: string; to: string; why: "retard" | "suite" | "demain" }[];
}
export interface SuiviTask extends SuiviMeta {
  id: string;
  code: string;
  title: string;
  due: string;
  status: "a_faire" | "en_cours" | "fait" | "abandonne";
  doneOn: string | null;
}
export const isOpen = (t: Pick<SuiviTask, "status">) => t.status === "a_faire" || t.status === "en_cours";

// ───────────────────────── Le plan (rangé en base) ─────────────────────────

export interface PlanTask {
  code: string;
  title: string;
  block: Block;
  side: Side;
  priority: 1 | 2 | 3;
  min: number;
  due: string;
  fixed?: boolean;
  goal?: string | null;
}
export interface PlanWeek {
  key: string;
  start: string;
  name: string;
  /** Ce qu'il faut pour gagner la semaine. */
  win: string;
  tasks: PlanTask[];
  result?: "gagne" | "rate" | null;
}
export interface PlanMonth {
  key: string;
  goals: { rank: 1 | 2 | 3; block: Block; side: Side; title: string }[];
}
export type Gauge = "terrains" | "rencontre" | "offres" | "coms";
export const GAUGES: { id: Gauge; label: string }[] = [
  { id: "terrains", label: "Terrains d'été" }, { id: "rencontre", label: "Rencontre de parents" }, { id: "offres", label: "Offres et Stripe" }, { id: "coms", label: "Messages prêts" }
];
export interface LaunchItem {
  id: string;
  gauge: Gauge;
  side: Side;
  title: string;
  by: string;
  /** Terrain : un état de `field-contracts` ; le reste : « fait » ou « a-faire ». */
  status: string;
  /** Terrain du noyau : sans lui, pas de feu vert. */
  core: boolean;
  backup: string;
  /** La date de la rencontre de parents. */
  on?: string | null;
}
export interface TypicalBlock { dow: number; start: string; end: string; block: Block; label: string }
export interface Offer { key: string; label: string; unit: string; priceCents: number; final: number }
export interface Milestone { on: string; label: string; values: Record<string, number> }
export interface Gate { on: string; offer: string; min: number; label: string }
export interface MoneyPoint { fill: number; nv: number; perso: number; winter: number }
export interface SuiviPlan {
  startedOn: string | null;
  opensOn: string;
  months: PlanMonth[];
  weeks: PlanWeek[];
  items: LaunchItem[];
  typical: TypicalBlock[];
  offers: Offer[];
  milestones: Milestone[];
  gates: Gate[];
  money: MoneyPoint[];
  goalCents: number;
  /** Alerte : au-dessus, un diagnostic coûte trop cher. */
  maxLeadCents: number;
  /** Le détail du côté perso, compté dans la simulation de saison et le calendrier préliminaire. */
  perso?: Omit<PersoPlan, "goal" | "written">;
}

// ───────────────────────── Semaines ─────────────────────────

/** Clé de la semaine ISO (lundi) : « 2027-W01 » = du 4 au 10 janvier 2027. */
export function weekKey(day: string): string {
  const thursday = addDays(mondayOf(day), 3);
  const year = thursday.slice(0, 4);
  const first = mondayOf(`${year}-01-04`);
  const n = Math.round((Date.parse(`${mondayOf(day)}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 604_800_000) + 1;
  return `${year}-W${String(n).padStart(2, "0")}`;
}
export const weekShort = (key: string) => `S${Number(key.slice(6))}`;

// ───────────────────────── Report ─────────────────────────

export interface Move { id: string; from: string; to: string; why: "retard" | "suite" }

/** Le report de chaque matin : même moteur que le Mandalart, un objectif à la fois. */
export function rollover(tasks: SuiviTask[], today: string): Move[] {
  const moves = rescheduleTasks(tasks.map((t) => ({ code: t.id, objective: t.goal ?? t.code, due: t.due, status: t.status, fixed: t.fixed })), today);
  return moves.map((m) => ({ id: m.code, from: m.from, to: m.to, why: m.reason }));
}
/** Nouvelle fiche d'une tâche déplacée. Seul un vrai retard compte comme un report, pas le décalage qui suit. */
export function movedMeta(meta: SuiviMeta, on: string, from: string, to: string, why: "retard" | "suite" | "demain"): SuiviMeta {
  return { ...meta, top: false, moved: meta.moved + (why === "suite" ? 0 : 1), log: [...(meta.log ?? []), { on, from, to, why }].slice(-10) };
}
export const needsDecision = (t: SuiviTask) => isOpen(t) && !t.fixed && t.moved >= 3;

export interface Collision { task: SuiviTask; fixed: SuiviTask }
/** Une préparation prévue avant une date fixe et qui la dépasse maintenant. */
export function collisions(tasks: SuiviTask[]): Collision[] {
  const open = tasks.filter(isOpen);
  return open.filter((t) => !t.fixed && t.goal).flatMap((t) => {
    const fixed = open.filter((f) => f.fixed && f.goal === t.goal && t.planned <= f.due && t.due > f.due).sort((a, b) => a.due.localeCompare(b.due))[0];
    return fixed ? [{ task: t, fixed }] : [];
  });
}

// ───────────────────────── Les 3 priorités ─────────────────────────

export function score(t: SuiviTask, today: string, week: string): number {
  return (t.fixed && t.due <= today ? 100 : 0) + (t.top ? 200 : 0) + (t.goal?.startsWith(today.slice(0, 7)) && t.goal.endsWith(".1") ? 60 : 0) + (t.week === week ? 40 : 0) + (t.priority === 1 ? 25 : 0) + (t.moved >= 1 ? 15 : 0);
}
export const MAX_A_DAY = 3;
/** Au plus 3 par jour. Ce qui est coché aujourd'hui garde sa place : cocher ne fait pas apparaître une 4e tâche. */
export function pickToday(tasks: SuiviTask[], today: string): { done: SuiviTask[]; todo: SuiviTask[]; waiting: number; next: SuiviTask | null } {
  const week = weekKey(today);
  const done = tasks.filter((t) => t.status === "fait" && t.doneOn === today);
  const due = tasks.filter((t) => isOpen(t) && t.due <= today).sort((a, b) => score(b, today, week) - score(a, today, week) || a.due.localeCompare(b.due) || a.code.localeCompare(b.code, "fr", { numeric: true }));
  const todo = due.slice(0, Math.max(0, MAX_A_DAY - done.length));
  const next = tasks.filter((t) => isOpen(t) && t.due > today).sort((a, b) => a.due.localeCompare(b.due) || a.priority - b.priority)[0] ?? null;
  return { done, todo, waiting: due.length - todo.length, next };
}

// ───────────────────────── L'agenda ─────────────────────────

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
/** De quel bloc parle un événement ; null = rien à voir avec le plan (gym, repas, bannière, rituel du soir). Le contenu compte dans
 *  « Promouvoir » : c'est lui qui amène les familles. */
export function blockOf(summary: string): Block | null {
  const s = plain(summary);
  const has = (...icons: string[]) => icons.some((i) => summary.includes(i));
  if (/fin de journee|revue du defi/.test(s)) return null;
  if (/experience coaching|programme\s*(&|et)\s*exp/.test(s)) return "coaching";
  if (s.includes("promouvoir") || /\bcontenu\b|creation pure/.test(s) || has("🧲", "🎬", "🎞", "🎥")) return "promouvoir";
  if (s.includes("construi") || /\bbatir\b|deep work/.test(s) || has("🧱", "🛠", "🎨")) return "construire";
  if (/cf coaching|pratique|^⚽ livrer/.test(s)) return "terrain";
  return null;
}
export interface DayBlock { date: string; start: string; end: string; block: Block; label: string }
export function blocksFromCalendar(events: CalEvent[]): DayBlock[] {
  return events.flatMap((e) => {
    const block = e.allDay || !e.start || !e.end ? null : blockOf(e.summary);
    return block ? [{ date: e.date, start: e.start!, end: e.end!, block, label: e.summary }] : [];
  });
}
/** Agenda pas branché : sa semaine type, telle qu'écrite dans son plan. */
export function blocksFromTypical(typical: TypicalBlock[], from: string, days: number): DayBlock[] {
  return Array.from({ length: days }, (_, i) => addDays(from, i)).flatMap((date) => {
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
    return typical.filter((t) => t.dow === dow).map((t) => ({ date, start: t.start, end: t.end, block: t.block, label: t.label }));
  });
}
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const lengthOf = (b: DayBlock) => Math.max(0, mins(b.end) - mins(b.start));

/** Chaque priorité dans le premier bloc du jour qui lui ressemble et où il reste du temps ; un bloc fini ne compte plus. */
export function slotIntoDay(todo: SuiviTask[], blocks: DayBlock[], today: string, now: string): Map<string, DayBlock> {
  const left = blocks.filter((b) => b.date === today && b.end > now).sort((a, b) => a.start.localeCompare(b.start)).map((b) => ({ b, free: Math.min(lengthOf(b), mins(b.end) - mins(now)) }));
  const out = new Map<string, DayBlock>();
  for (const t of todo) {
    const slot = left.find((x) => x.b.block === t.block && x.free >= Math.min(t.min, lengthOf(x.b)));
    if (!slot) continue;
    slot.free -= t.min;
    out.set(t.id, slot.b);
  }
  return out;
}
export interface Gap { block: Block; need: number; have: number }
/** Sept jours d'avance : un bloc qui manque, ou trop court pour ce qui est prévu. */
export function calendarGaps(tasks: SuiviTask[], blocks: DayBlock[], month: PlanMonth | undefined, today: string): Gap[] {
  const last = addDays(today, 6);
  return BLOCKS.flatMap((block) => {
    const need = tasks.filter((t) => isOpen(t) && t.block === block && t.due <= last).reduce((n, t) => n + t.min, 0);
    const have = blocks.filter((b) => b.block === block && b.date >= today && b.date <= last).reduce((n, b) => n + lengthOf(b), 0);
    const wanted = need > 0 || month?.goals.some((g) => g.block === block);
    return wanted && (have === 0 || have < need) ? [{ block, need, have }] : [];
  });
}

// ───────────────────────── Barres ─────────────────────────

/** Une tâche coupée ou confiée sort du compte. */
export function progressOf(tasks: SuiviTask[]): { done: number; total: number; pct: number } {
  const live = tasks.filter((t) => t.status !== "abandonne");
  const done = live.filter((t) => t.status === "fait").length;
  return { done, total: live.length, pct: live.length ? Math.round((done / live.length) * 100) : 0 };
}
export const isReady = (i: LaunchItem) => (i.gauge === "terrains" ? i.status === "reserve" || i.status === "signe" : i.status === "fait");

// ───────────────────────── Coaching du vendredi ─────────────────────────

export const COACHING_CRITERIA = ["Fiche claire pour le coach", "Transitions fluides", "Temps avec le ballon", "Plaisir et confiance des jeunes", "Matériel facile à installer"];
export interface CoachingReview { week: string; scores: number[]; exercises: number; simplification: string }
export function cleanReview(raw: any): CoachingReview {
  const scores = Array.isArray(raw?.scores) ? raw.scores : [];
  if (scores.length !== 5 || scores.some((s: unknown) => s !== 0 && s !== 1 && s !== 2)) throw new Error("Donne une note à chacun des 5 critères.");
  const simplification = String(raw.simplification ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (simplification.length < 3) throw new Error("Écris la simplification de la semaine.");
  const exercises = Number(raw.exercises);
  return { week: String(raw.week), scores, exercises: Number.isInteger(exercises) && exercises >= 0 && exercises <= 50 ? exercises : 0, simplification };
}
export const totalOf = (r: CoachingReview) => r.scores.reduce((a, b) => a + b, 0);

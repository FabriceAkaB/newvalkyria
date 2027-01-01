import "server-only";

import { CLUB_ID } from "@/lib/club";
import { isHeld, type Status } from "@/lib/field-contracts";
import { addDays, mondayOf } from "@/lib/jp-core";
import { getCalendarView } from "@/lib/jp-repo";
import { blocksFromCalendar, blocksFromTypical, calendarGaps, cleanReview, collisions, GAUGES, isOpen, isReady, movedMeta, pickToday, rollover, slotIntoDay, weekKey, type Block, type CoachingReview, type LaunchItem, type PlanTask, type SuiviMeta, type SuiviPlan, type SuiviTask } from "@/lib/jp-suivi";
import { cleanNumbers, latest, type WeekNumbers } from "@/lib/jp-suivi-kpis";
import type { PersoPlan } from "@/lib/perso-plan";
import { todayIso } from "@/lib/mandalart-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { JP } from "@/lib/team-tasks-core";

/** Suivi & Challenges de JP : le plan, ses revues et ses chiffres sont dans `app_settings` ; ses tâches restent dans `team_tasks`
 *  (repère « suivi:<code> »), donc aussi dans Ma journée, et « Confier » marche pareil. */

const db = () => getSupabaseAdminClient() as any;
const KEYS = { plan: "suivi_plan", reviews: "suivi_coaching", numbers: "suivi_chiffres" } as const;
const REF = "suivi:";

async function read<T>(key: string): Promise<T | null> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.value) return null;
  return (typeof data.value === "string" ? JSON.parse(data.value) : data.value) as T;
}
async function write(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}
export const getPlan = () => read<SuiviPlan>(KEYS.plan);
/** Le côté perso du plan 300K pour le lancement de saison ; null = pas rangé. Les montants écrits servent à comparer. */
export async function getPersoPlan(): Promise<PersoPlan | null> {
  const plan = await getPlan();
  return plan?.perso ? { ...plan.perso, goal: plan.goalCents / 100, written: plan.money.map((m) => ({ fill: m.fill, nv: m.nv / 100, perso: m.perso / 100, winter: m.winter / 100 })) } : null;
}
async function changePlan<T>(fn: (p: SuiviPlan) => T): Promise<T> {
  const plan = await getPlan();
  if (!plan) throw new Error("Le plan n'est pas encore rangé dans le site.");
  const out = fn(plan);
  await write(KEYS.plan, plan);
  return out;
}

// ───────────────────────── Les tâches ─────────────────────────

const day = (v: unknown) => (v ? String(v).slice(0, 10) : null);
const localDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) : null);

/** Ses tâches du plan ; confiée à quelqu'un d'autre, une tâche n'est plus dans sa journée. */
export async function getSuiviTasks(): Promise<SuiviTask[]> {
  const { data, error } = await db().from("team_tasks").select("id, ref, title, due, status, done_at, suivi").eq("club_id", CLUB_ID).eq("assignee", JP).like("ref", `${REF}%`).not("suivi", "is", null).order("due").limit(1000);
  if (error) throw new Error(error.message);
  return (data as any[]).filter((r) => r.due).map((r) => ({ ...(r.suivi as SuiviMeta), id: r.id, code: r.ref.slice(REF.length), title: r.title, due: day(r.due)!, status: r.status, doneOn: localDay(r.done_at) }));
}
const rowOf = (week: string, t: PlanTask) => ({
  club_id: CLUB_ID, ref: REF + t.code, title: t.title, due: t.due, assignee: JP, created_by: "Site",
  suivi: { week, goal: t.goal ?? null, block: t.block, side: t.side, priority: t.priority, min: t.min, fixed: t.fixed ?? false, planned: t.due, moved: 0 } satisfies SuiviMeta
});
async function addTasks(list: { week: string; task: PlanTask }[]): Promise<number> {
  const { data, error } = await db().from("team_tasks").select("ref").eq("club_id", CLUB_ID).like("ref", `${REF}%`).limit(2000);
  if (error) throw new Error(error.message);
  const known = new Set((data as any[]).map((r) => r.ref));
  const rows = list.filter((x) => !known.has(REF + x.task.code)).map((x) => rowOf(x.week, x.task));
  if (!rows.length) return 0;
  const { error: bad } = await db().from("team_tasks").insert(rows);
  if (bad) throw new Error(bad.message);
  return rows.length;
}
/** « Démarrer mon suivi » : met les tâches du plan dans sa liste. Refait, n'ajoute que ce qui manque. */
export async function startSuivi(): Promise<number> {
  const plan = await getPlan();
  if (!plan) throw new Error("Le plan n'est pas encore rangé dans le site.");
  const added = await addTasks(plan.weeks.flatMap((w) => w.tasks.map((task) => ({ week: w.key, task }))));
  if (!plan.startedOn) await changePlan((p) => void (p.startedOn = todayIso()));
  return added;
}
async function getOne(id: string): Promise<{ due: string; suivi: SuiviMeta }> {
  const { data, error } = await db().from("team_tasks").select("due, suivi").eq("club_id", CLUB_ID).eq("id", id).eq("assignee", JP).not("suivi", "is", null).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Tâche introuvable");
  return { due: day(data.due)!, suivi: data.suivi };
}
async function patch(id: string, values: Record<string, unknown>): Promise<void> {
  const { error } = await db().from("team_tasks").update({ ...values, updated_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", id);
  if (error) throw new Error(error.message);
}
export async function postponeTask(id: string): Promise<void> {
  const t = await getOne(id);
  if (t.suivi.fixed) throw new Error("C'est une date fixe : elle ne se reporte pas.");
  const today = todayIso();
  const to = addDays(today, 1);
  if (t.due >= to) return; // deux touches de suite : un seul report
  await patch(id, { due: to, suivi: movedMeta(t.suivi, today, t.due, to, "demain") });
}
/** « Faire en premier » : la tâche passe devant les autres et le compteur de reports repart à zéro. */
export async function putFirst(id: string): Promise<void> {
  const t = await getOne(id);
  await patch(id, { due: todayIso(), suivi: { ...t.suivi, top: true, moved: 0 } });
}
export async function cutTask(id: string): Promise<void> {
  await getOne(id);
  await patch(id, { status: "abandonne", done_at: null, done_note: "Coupée du suivi" });
}

/** Chaque matin : ce qui n'est pas coché passe à aujourd'hui, et le bloc coaching du vendredi existe toujours. */
export async function applyRollover(today = todayIso()): Promise<{ moved: number; added: number }> {
  const plan = await getPlan();
  if (!plan?.startedOn) return { moved: 0, added: 0 };
  const tasks = await getSuiviTasks();
  const by = new Map(tasks.map((t) => [t.id, t]));
  const moves = rollover(tasks, today);
  for (const m of moves) {
    const { suivi } = await getOne(m.id);
    await patch(m.id, { due: m.to, suivi: { ...movedMeta(suivi, today, m.from, m.to, m.why), top: by.get(m.id)?.top ?? false } });
  }
  const week = weekKey(today);
  const friday = addDays(mondayOf(today), 4);
  const first = plan.weeks[0]?.start;
  const added = first && today >= first && !tasks.some((t) => t.week === week && t.block === "coaching") ? await addTasks([{ week, task: fridayTask(week, friday) }]) : 0;
  return { moved: moves.length, added };
}
const fridayTask = (week: string, due: string): PlanTask => ({ code: `${week}.V`, title: "Bloc coaching : 2 ou 3 exercices, la note sur 10 et une seule simplification", block: "coaching", side: "both", priority: 2, min: 120, due });

// ───────────────────────── Aujourd'hui ─────────────────────────

const nowHm = () => new Date().toLocaleTimeString("en-GB", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit" });

/** Ses blocs des 7 prochains jours : Google Agenda s'il est branché, sinon sa semaine type (et aucun faux avertissement). */
async function getBlocks(plan: SuiviPlan, today: string) {
  const cal = await getCalendarView(today).catch(() => null);
  if (cal?.connected && !cal.error) return { source: "google" as const, blocks: blocksFromCalendar(cal.events) };
  return { source: cal?.connected ? ("panne" as const) : ("type" as const), blocks: blocksFromTypical(plan.typical, today, 7) };
}

export async function getToday(today = todayIso()) {
  const plan = await getPlan();
  if (!plan) return null;
  const [tasks, cal, numbers] = await Promise.all([getSuiviTasks(), getBlocks(plan, today), read<WeekNumbers[]>(KEYS.numbers)]);
  const pick = pickToday(tasks, today);
  const slots = slotIntoDay(pick.todo, cal.blocks, today, nowHm());
  const key = weekKey(today);
  const week = plan.weeks.find((w) => w.key === key) ?? null;
  const month = plan.months.find((m) => m.key === today.slice(0, 7));
  const monday = mondayOf(today);
  return {
    today, started: Boolean(plan.startedOn), weekKey: key, week,
    nextWeek: week ? null : (plan.weeks.find((w) => w.start > today) ?? null),
    tasks, pick, source: cal.source, blocks: cal.blocks,
    slots: Object.fromEntries([...slots].map(([id, b]) => [id, { start: b.start, end: b.end }])) as Record<string, { start: string; end: string }>,
    gaps: cal.source === "google" ? calendarGaps(tasks, cal.blocks, month, today) : [],
    collisions: collisions(tasks).map((c) => ({ task: c.task.title, fixed: c.fixed.title, on: c.fixed.due })),
    /** Les chiffres de la semaine, à partir de l'ouverture des ventes. */
    numbersDue: Boolean(plan.startedOn) && today >= plan.opensOn && !(numbers ?? []).some((n) => n.on >= monday)
  };
}
export type TodayView = NonNullable<Awaited<ReturnType<typeof getToday>>>;

/** Une semaine que le plan n'a pas écrite d'avance (dès S14) : un nom, ce qu'il faut pour gagner, une action par bloc. */
export async function saveWeek(input: { key: string; name: string; win: string; actions: { block: Block; title: string }[] }): Promise<void> {
  const monday = addDays(mondayOf(`${input.key.slice(0, 4)}-01-04`), (Number(input.key.slice(6)) - 1) * 7);
  if (weekKey(monday) !== input.key) throw new Error("Semaine invalide");
  const offset: Record<Block, number> = { promouvoir: 0, construire: 1, terrain: 2, coaching: 4 };
  const week = await changePlan((p) => {
    if (p.weeks.some((w) => w.key === input.key)) throw new Error("Cette semaine a déjà son défi.");
    const tasks = input.actions.filter((a) => a.title.trim().length >= 3).map((a, i): PlanTask => {
      const due = addDays(monday, offset[a.block]);
      const rank = p.months.find((m) => m.key === due.slice(0, 7))?.goals.find((g) => g.block === a.block)?.rank;
      return { code: `${input.key}.${i + 1}`, title: a.title.trim(), block: a.block, side: "both", priority: 2, min: 60, due, goal: rank ? `${due.slice(0, 7)}.${rank}` : null };
    });
    if (!tasks.length) throw new Error("Écris au moins une action.");
    if (!tasks.some((t) => t.block === "coaching")) tasks.push(fridayTask(input.key, addDays(monday, 4)));
    const w = { key: input.key, start: monday, name: input.name, win: input.win, tasks };
    p.weeks = [...p.weeks, w].sort((a, b) => a.start.localeCompare(b.start));
    return w;
  });
  if ((await getPlan())?.startedOn) await addTasks(week.tasks.map((task) => ({ week: week.key, task })));
}
export const setWeekResult = (key: string, result: "gagne" | "rate" | null) =>
  changePlan((p) => {
    const w = p.weeks.find((x) => x.key === key);
    if (!w) throw new Error("Semaine introuvable");
    w.result = result;
  });

// ───────────────────────── Feu vert ─────────────────────────

const PERSO = /gar[cç]on|semi-?priv/i;
export interface FieldLine extends LaunchItem { contract: boolean }

/** Les terrains de l'académie viennent des Contrats de terrain, jamais recopiés ; le plan ajoute seulement ceux qui n'y sont pas. */
export async function getLaunch(today = todayIso()) {
  const plan = await getPlan();
  if (!plan) return null;
  const { getSeasonYear } = await import("@/lib/season-year-repo");
  const year = await getSeasonYear(DEFAULT_LAUNCH_SEASON, true).then((y) => y[0], (e) => (console.error("terrains du feu vert", e), null));
  const contracts: FieldLine[] = (year?.needs ?? []).filter((n) => !n.renew && year!.records[n.key]?.status !== "laisse").map((n) => {
    const perso = n.programs.length > 0 && n.programs.every((p) => PERSO.test(p.name));
    const r = year!.records[n.key];
    return { id: n.key, contract: true, gauge: "terrains", side: perso ? "perso" : "nv", title: n.place.replace(/^Terrain pour /, ""), by: r?.by ?? addDays(plan.opensOn, -1), status: r?.status ?? "a-trouver", core: n.level === "solide" || /projet gar[cç]ons/i.test(n.place), backup: r?.venue ? `Lieu visé : ${r.venue}` : "" };
  });
  const own: FieldLine[] = plan.items.map((i) => ({ ...i, contract: false }));
  const fields = [...contracts, ...own.filter((i) => i.gauge === "terrains")].sort((a, b) => Number(b.core) - Number(a.core) || a.by.localeCompare(b.by));
  const all = [...fields, ...own.filter((i) => i.gauge !== "terrains")];
  const gauges = GAUGES.map((g) => {
    const list = all.filter((i) => i.gauge === g.id && i.core);
    return { ...g, done: list.filter(isReady).length, total: list.length, unread: g.id === "terrains" && !year };
  });
  return {
    today, opensOn: plan.opensOn, daysLeft: Math.round((Date.parse(plan.opensOn) - Date.parse(today)) / 86_400_000),
    fields, others: own.filter((i) => i.gauge !== "terrains"), gauges,
    ready: gauges.every((g) => !g.unread && g.total > 0 && g.done === g.total), held: fields.filter((f) => isHeld({ status: f.status } as never)).length
  };
}
export type LaunchGreen = NonNullable<Awaited<ReturnType<typeof getLaunch>>>;

export async function setItem(id: string, change: { status?: string; on?: string | null }): Promise<void> {
  await changePlan((p) => {
    const i = p.items.find((x) => x.id === id);
    if (!i) throw new Error("Élément introuvable");
    if (change.status) i.status = change.status;
    if (change.on !== undefined) {
      i.on = change.on;
      i.status = change.on ? "fait" : "a-faire";
    }
  });
  // La date choisie devient une date fixe du suivi : « Tenir la rencontre » ne bouge plus.
  if (change.on) {
    const { data } = await db().from("team_tasks").select("id, suivi").eq("club_id", CLUB_ID).eq("ref", `${REF}rencontre`).in("status", ["a_faire", "en_cours"]).maybeSingle();
    if (data) await patch(data.id, { due: change.on, suivi: { ...data.suivi, week: weekKey(change.on), fixed: true, planned: change.on } });
  }
}
export async function setField(key: string, status: Status): Promise<void> {
  const { getSeasonYear, setContractStatus, syncFieldTask } = await import("@/lib/season-year-repo");
  await setContractStatus(DEFAULT_LAUNCH_SEASON, key, status);
  const [y] = await getSeasonYear(DEFAULT_LAUNCH_SEASON, true);
  if (y) await syncFieldTask(y);
}

// ───────────────────────── Vendredi et chiffres ─────────────────────────

export const getReviews = async () => ((await read<CoachingReview[]>(KEYS.reviews)) ?? []).sort((a, b) => b.week.localeCompare(a.week));
export async function saveReview(raw: unknown): Promise<void> {
  const r = cleanReview(raw);
  await write(KEYS.reviews, [...(await getReviews()).filter((x) => x.week !== r.week), r]);
}

const NETWORKS = [
  { scope: "academie", channel: "instagram", label: "Instagram" }, { scope: "academie", channel: "facebook", label: "Facebook" }, { scope: "academie", channel: "tiktok", label: "TikTok" }, { scope: "academie", channel: "youtube", label: "YouTube" },
  { scope: "perso", channel: "instagram", label: "Instagram" }, { scope: "perso", channel: "tiktok", label: "TikTok" }, { scope: "perso", channel: "youtube", label: "YouTube" }
] as const;

export async function getNumbers(today = todayIso()) {
  const plan = await getPlan();
  if (!plan) return null;
  const [{ listChannelStats }, { getReservations }] = await Promise.all([import("@/lib/marketing-posts"), import("@/lib/launch-reservations-repo")]);
  const [log, nv, perso, res] = await Promise.all([
    read<WeekNumbers[]>(KEYS.numbers), listChannelStats("academie"), listChannelStats("perso"),
    getReservations().then((r) => r.baseTotal && { count: r.baseTotal.count, shouldBe: r.baseTotal.shouldBe, capacity: r.base.reduce((n, x) => n + x.capacity, 0), goal: r.baseTotal.goal }, (e) => (console.error("réservations du suivi", e), null))
  ]);
  const followers = NETWORKS.map((n) => {
    const rows = (n.scope === "perso" ? perso : nv).filter((r) => r.channel === n.channel && r.followers !== null);
    const last = rows.at(-1);
    const before = rows.filter((r) => last && r.measured_at <= addDays(last.measured_at, -7)).at(-1);
    return { ...n, followers: last?.followers ?? null, on: last?.measured_at ?? null, gained: last && before ? last.followers! - before.followers! : null, auto: last?.note === "Lu automatiquement" && last.measured_at >= addDays(today, -3) };
  });
  return { today, plan, log: log ?? [], now: latest(log ?? []), followers, nv: res };
}
export type NumbersView = NonNullable<Awaited<ReturnType<typeof getNumbers>>>;

export async function saveNumbers(raw: any): Promise<void> {
  const plan = await getPlan();
  if (!plan) throw new Error("Le plan n'est pas encore rangé dans le site.");
  const n = cleanNumbers({ ...raw, on: todayIso() }, plan.offers);
  const log = (await read<WeekNumbers[]>(KEYS.numbers)) ?? [];
  if (Object.keys(n.sold).length || n.diagnostics !== null || n.families !== null || n.adCents !== null) await write(KEYS.numbers, [...log.filter((x) => x.on !== n.on), latest([...log.filter((x) => x.on === n.on), n])!].slice(-200));
  const { addChannelStat } = await import("@/lib/marketing-stats");
  for (const f of NETWORKS) {
    const v = raw.followers?.[`${f.scope}:${f.channel}`];
    if (Number.isInteger(v) && v >= 0) await addChannelStat({ channel: f.channel, followers: v, note: "Noté dans le suivi" }, f.scope);
  }
}

/** Avancement de chaque semaine et de chaque objectif du mois. */
export async function getPlanWithTasks() {
  const [plan, tasks] = await Promise.all([getPlan(), getSuiviTasks()]);
  return plan ? { plan, tasks, today: todayIso(), open: tasks.filter(isOpen).length } : null;
}

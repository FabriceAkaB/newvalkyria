import "server-only";

import { CLUB_ID } from "@/lib/club";
import { buildNeeds, cleanRecord, isHeld, progress, readRecords, type ContractRecord, type FieldProgram, type Need, type PastRental } from "@/lib/field-contracts";
import { projectIsLive } from "@/lib/launch-calculator";
import { pairOf } from "@/lib/launch-experience";
import { listScenarios } from "@/lib/launch-scenarios-repo";
import { seasonRef } from "@/lib/player-clubs";
import { bestProposal, buildGroups, fieldNeeds, isPotential, isSemi, propose, viewSlab, type FieldNeed } from "@/lib/prelim-schedule";
import { getPrelimBoard } from "@/lib/prelim-schedule-repo";
import { budgetProgram, type BudgetProgram } from "@/lib/program-budget";
import { byCredibility, levelOf } from "@/lib/project-credibility";
import { seasonTitle } from "@/lib/season-title";
import { seasonOf } from "@/lib/season-budget";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getLaunchView, type LaunchProjectView, type LaunchView } from "@/lib/season-launch-repo";
import { usualDates } from "@/lib/salary-18";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const db = () => getSupabaseAdminClient() as any;
const KEY = "contrats_terrain";

export interface YearSeason {
  season: string;
  title: string;
  opensOn: string;
  /** Date habituelle, pas encore choisie dans le lancement. */
  opensGuessed: boolean;
  projects: LaunchProjectView[];
  needs: Need[];
  shared: FieldProgram[];
  /** D'où viennent les plages : un horaire choisi, ou la proposition avec le moins de conflits. */
  schedule: { name: string; chosen: boolean } | null;
  records: Record<string, ContractRecord>;
  /** Filles à ramener : déjà venues ou à l'essai, sans réponse au sondage ; null = pas lu. */
  potential: { ancienne: number; essai: number } | null;
  /** Les budgets écrits dans chaque fiche, puis les achats de toute la saison (trousse, ballons, livraison…). */
  budget: BudgetProgram[];
  bulk: { key: string; label: string; cents: number | null; missing: number }[];
  /** Trousse d'une fille, livraison comprise. */
  kitCents: number;
}

async function readAll(): Promise<Record<string, Record<string, ContractRecord>>> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = typeof data?.value === "string" ? JSON.parse(data.value) : (data?.value ?? {});
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([s, r]) => [s, readRecords(r)]));
}

async function slotsOf(season: string): Promise<{ slots: FieldNeed[]; schedule: YearSeason["schedule"]; potential: YearSeason["potential"] }> {
  const board = await getPrelimBoard(season);
  const ref = seasonRef(season);
  const groups = buildGroups(board.girls, ref);
  const away = board.girls.filter((g) => isPotential(g) && !isSemi(g));
  const potential = { ancienne: away.filter((g) => g.link === "ancienne").length, essai: away.filter((g) => g.link === "essai").length };
  const views = (slabs: Parameters<typeof viewSlab>[0][]) => slabs.map((x) => viewSlab(x, groups, board.weeks, ref));
  const chosen = board.schedules.versions.find((v) => v.id === board.schedules.chosen);
  const best = chosen ?? bestProposal(propose(groups, board.weeks, ref), groups, board.weeks, ref);
  return best ? { slots: fieldNeeds(views(best.slabs), ref), schedule: { name: best.name, chosen: Boolean(chosen) }, potential } : { slots: [], schedule: null, potential };
}

async function rentalsOf(season: string): Promise<PastRental[]> {
  const summer = seasonRef(season).kind === "ete";
  const { data, error } = await db().from("venue_rentals").select("*").like("season_key", summer ? "ete-%" : "automne-hiver-%").order("season_key", { ascending: false });
  if (error) throw new Error(error.message);
  const last = (data as any[])[0]?.season_key;
  return (data as any[]).filter((r) => r.season_key === last).map((r) => ({ id: r.id, venue: r.venue, address: r.address ?? "", space: r.space ?? "", schedule: r.schedule ?? "", hours: Number(r.hours) || 0, totalCents: Number(r.total_cents) || 0, taxIncluded: r.tax_included === true }));
}

const asProgram = (p: LaunchProjectView): FieldProgram => ({ id: p.id, name: p.name, location: p.location, camp: p.format === "camp", level: levelOf(p), when: p.when, capacity: p.capacity, hours: p.field.hours, cents: p.field.cents });

/** Les saisons rangées dans une partie de l'année : « Automne 2027 » va avec l'hiver 2027-2028. */
const labelsOf = (s: string) => [s, ...(/^Hiver/.test(s) ? [s.replace(/^Hiver (20\d\d)-.*/, "Automne $1")] : [])];

/** Achats de la saison : chaque ligne de matériel à part (ballons, cônes…), le reste par poste ; terrain et coachs viennent des fiches. */
function bulkOf(view: LaunchView): YearSeason["bulk"] {
  const equipment = view.data.equipment.map((x) => ({ key: `eq:${x.id}`, label: x.label, cents: x.cents, missing: x.cents === null ? 1 : 0 }));
  const posts = view.money.posts.filter((p) => !["terrain", "coachs", "autres", "materiel"].includes(p.key)).map((p) => ({ key: p.key, label: p.label, cents: p.cents || (p.missing.length ? null : 0), missing: p.missing.length }));
  return [...equipment, ...posts].filter((x) => x.cents !== 0);
}

/** Les deux saisons de la même année (ou une seule), chacune avec ses programmes classés et ses terrains à aller chercher. */
export async function getSeasonYear(season = DEFAULT_LAUNCH_SEASON, alone = false): Promise<YearSeason[]> {
  const [all, scenarios] = await Promise.all([readAll(), listScenarios(200)]);
  return Promise.all((alone ? [season] : [season, pairOf(season)!]).map(async (s) => {
    const [view, { slots, schedule, potential }, rentals] = await Promise.all([getLaunchView(s, false), slotsOf(s).catch((e) => (console.error("horaire préliminaire", e), { slots: [], schedule: null, potential: null })), rentalsOf(s)]);
    const projects = byCredibility(view.projects.filter((p) => p.live));
    const { needs, shared } = buildNeeds(projects.map(asProgram), slots, rentals);
    return { season: s, title: seasonTitle(s), opensOn: view.data.opensOn ?? usualDates(s).opensOn, opensGuessed: !view.data.opensOn, projects, needs, shared, schedule, records: all[s] ?? {}, potential, budget: scenarios.filter((x) => labelsOf(s).includes(seasonOf(x.inputs)) && projectIsLive(x.inputs)).map(budgetProgram), bulk: bulkOf(view), kitCents: view.money.kitCents };
  }));
}

/** Une seule tâche par saison : elle suit le nombre de terrains réservés et se coche toute seule. */
export async function syncFieldTask(y: YearSeason): Promise<void> {
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  const p = progress(y.needs, y.records);
  const open = y.needs.filter((n) => !n.renew && y.records[n.key]?.status !== "laisse" && !(y.records[n.key] && isHeld(y.records[n.key])));
  const due = new Date(Date.parse(`${y.opensOn}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
  await syncRefTask(`terrains:${y.season.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")}`, {
    title: `Terrains, ${y.title} : ${p.total - p.held} à aller chercher`,
    details: `${open.map((n) => `${n.place}${n.programs.length ? ` (${n.programs.map((x) => x.name).join(", ")})` : ""}`).join("\n")}\nhttps://www.newvalkyria.com/admin/lancement/terrains`,
    due, updateDue: true, done: p.total > 0 && p.held === p.total, doneNote: "Tous les terrains sont réservés ou signés"
  });
}

/** Range un seul terrain : les autres sont relus juste avant, jamais écrasés par une page ouverte depuis longtemps. */
export async function saveContract(season: string, key: string, raw: unknown): Promise<ContractRecord> {
  const all = await readAll();
  const next = cleanRecord(raw);
  // Une note ajoutée ailleurs pendant ce temps n'est pas perdue.
  const seen = new Set(next.notes.map((n) => `${n.on}|${n.text}`));
  next.notes = [...(all[season]?.[key]?.notes ?? []).filter((n) => !seen.has(`${n.on}|${n.text}`)), ...next.notes].sort((a, b) => a.on.localeCompare(b.on)).slice(-60);
  all[season] = { ...all[season], [key]: next };
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(all), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return next;
}

/** Changer seulement l'état d'un terrain (feu vert de l'espace JP) : le contact, le prix et les notes restent. */
export async function setContractStatus(season: string, key: string, status: ContractRecord["status"]): Promise<ContractRecord> {
  return saveContract(season, key, { ...((await readAll())[season]?.[key] ?? {}), status });
}

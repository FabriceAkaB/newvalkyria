import "server-only";

import { CLUB_ID } from "@/lib/club";
import { projectIsLive } from "@/lib/launch-calculator";
import { cleanTracker, reservationBoard, type ReservationInput, type Tracker } from "@/lib/launch-reservations";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { BASE_KEY } from "@/lib/project-credibility";
import { usualDates } from "@/lib/salary-18";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const db = () => getSupabaseAdminClient() as any;
const KEY = "reservations_lancement";
type All = Record<string, Record<string, Tracker>>;
async function readAll(): Promise<All> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = typeof data?.value === "string" ? JSON.parse(data.value) : (data?.value ?? {});
  return Object.fromEntries(Object.entries(v as Record<string, Record<string, unknown>>).map(([s, r]) => [s, Object.fromEntries(Object.entries(r ?? {}).map(([k, t]) => [k, cleanTracker(t)]))]));
}

/** Les réservations de la saison, sans aucun montant : Christine le voit aussi. */
export async function getReservations(season = DEFAULT_LAUNCH_SEASON) {
  const today = torontoToday();
  const [view, scenarios, all] = await Promise.all([getLaunchView(season, false), listScenarios(200, today), readAll()]);
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const slugs = new Map(view.createdPrograms.map((p) => [p.name, p.slug]));
  const paid = new Map<string, number>();
  if (slugs.size) {
    const { data, error } = await db().from("session_program_registrations").select("program_slug").in("program_slug", [...slugs.values()]).in("status", ["paid", "confirmed"]).limit(5000);
    if (error) throw new Error(error.message);
    for (const r of data as any[]) paid.set(r.program_slug, (paid.get(r.program_slug) ?? 0) + 1);
  }
  const list: ReservationInput[] = view.projects.flatMap((p) => {
    const s = byId.get(p.id);
    if (!s || !projectIsLive(s.inputs) || !p.capacity) return [];
    const slug = slugs.get(p.name);
    return [{ id: p.id, name: p.name.replace(/\s+/g, " ").trim(), camp: p.format === "camp", base: p.base, capacity: p.capacity, sure: p.sure, probable: p.probable, breakEven: s.results.breakEvenCount, provisional: s.results.provisional, paid: slug ? (paid.get(slug) ?? 0) : null }];
  });
  const usual = usualDates(season);
  const dates = { opensOn: view.data.opensOn ?? usual.opensOn, startsOn: view.data.startsOn ?? usual.startsOn };
  return { season, today, dates, ...reservationBoard(list, all[season] ?? {}, dates, today) };
}
export type ReservationsView = Awaited<ReturnType<typeof getReservations>>;

/** Range le suivi d'un seul programme ; les autres sont relus juste avant. Un nombre noté ailleurs un autre jour n'est jamais perdu. */
export async function saveTracker(season: string, id: string, raw: unknown): Promise<Tracker> {
  const all = await readAll();
  const next = cleanTracker(raw);
  const old = all[season]?.[id]?.log ?? [];
  const merged = cleanTracker({ ...next, log: [...old, ...next.log] });
  all[season] = { ...all[season], [id]: merged };
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(all), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return merged;
}

/** Programme de base ou lieu qui attend : le mot de JP. */
export async function setBase(id: string, base: boolean): Promise<void> {
  const { setScenarioCheck } = await import("@/lib/launch-scenarios-repo");
  await setScenarioCheck(id, BASE_KEY, base);
}

/** Une tâche par semaine tant que la vente est ouverte : noter les réservations, voir ce qui est en retard. Rien n'est envoyé. */
export async function syncReservationTask(): Promise<void> {
  const v = await getReservations();
  if (v.today < v.dates.opensOn || v.today > v.dates.startsOn) return;
  const day = (new Date(`${v.today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = new Date(Date.parse(`${v.today}T12:00:00Z`) - day * 86_400_000).toISOString().slice(0, 10);
  const rows = [...v.base, ...v.waiting];
  const noted = rows.some((r) => r.paid !== null || (r.log.at(-1)?.on ?? "") >= monday);
  const late = rows.filter((r) => r.status === "retard" || r.status === "decider");
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  await syncRefTask("reservations:semaine", { title: `Réservations de la semaine : ${v.baseTotal.count} sur ${v.baseTotal.goal} pour la base`, details: `${late.length ? `À regarder : ${late.map((r) => `${r.name} (${r.count} sur ${r.goal})`).join(", ")}\n` : ""}https://www.newvalkyria.com/admin/lancement/reservations`, due: monday, updateDue: true, done: noted && !late.length, doneNote: "Réservations à jour, rien en retard" });
}

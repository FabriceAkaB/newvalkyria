import { getAdminCoachId } from "@/lib/admin-my-practices";
import { CLUB_ID } from "@/lib/club";
import { getPayrollRows, type PayrollRow } from "@/lib/coach-payroll-data";
import { getCoaches } from "@/lib/coaches-repo";
import { env } from "@/lib/env";
import { addRecord, dayActivities, normalizeEvening, presenceItems, punctuality, reminderEmail, reportItems, toRemind, type CoachPunctuality, type DayActivity, type EveningRecord, type EveningState, type PresenceItem, type ReportItem } from "@/lib/evening-check";
import { getPayBudget } from "@/lib/pay-budget-repo";
import { listPractices, mergeSameSlot } from "@/lib/practices-repo";
import { getResendClient, isEmailConfigured } from "@/lib/resend";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Vérification du soir, côté base : relevés et réglage dans `app_settings` « suivi_soir » (règles : evening-check.ts). */

const KEY = "suivi_soir";
const db = () => getSupabaseAdminClient() as any;
const TZ = "America/Toronto";
const localDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function getEveningState(): Promise<EveningState> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeEvening(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
}
async function saveEveningState(s: EveningState): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(s), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}
export async function setEveningReminder(on: boolean): Promise<void> {
  await saveEveningState({ ...(await getEveningState()), remind: on });
}

export interface EveningBoard {
  day: string;
  activities: DayActivity[];
  presences: PresenceItem[];
  reports: ReportItem[];
  punctuality: CoachPunctuality[];
}

/** L'état du moment, relu à chaque ouverture : le jour choisi, les présences et les rapports des 3 dernières semaines. */
export async function getEveningBoard(nowMs = Date.now(), known?: PayrollRow[]): Promise<EveningBoard> {
  const today = localDay(nowMs);
  // Le matin, « la journée » est celle d'hier.
  const hour = Number(new Date(nowMs).toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
  const day = hour < 12 ? addDays(today, -1) : today;
  const [rows, jp, practices] = await Promise.all([known ?? getPayrollRows(), getAdminCoachId().catch(() => null), listPractices({ from: day, to: day, strict: true })]);
  const reports = reportItems(rows, { nowMs, skipCoachId: jp });
  return {
    day,
    activities: dayActivities(mergeSameSlot(practices).filter((p) => !p.organization), rows, day, nowMs),
    presences: presenceItems(rows, { nowMs, from: addDays(today, -21), skipCoachId: jp }),
    reports,
    punctuality: punctuality(reports)
  };
}

/** À 22 h et 23 h, juste après la lecture de MonClubSportif (cron `mcs-robot`) : un relevé par jour. */
export async function runEveningCheck(mcs: { skipped?: string; error?: string } | null, nowMs = Date.now()): Promise<EveningRecord> {
  const rows = await getPayrollRows();
  const [board, budget] = await Promise.all([getEveningBoard(nowMs, rows), getPayBudget(localDay(nowMs), rows).catch(() => null)]);
  const count = (f: (r: ReportItem) => boolean) => board.reports.filter(f).length;
  const record: EveningRecord = {
    day: localDay(nowMs),
    at: new Date(nowMs).toISOString(),
    mcsProblem: mcs?.error ?? mcs?.skipped ?? null,
    activities: board.activities.length,
    noCoach: board.activities.filter((a) => !a.confirmed.length).length,
    unconfirmed: board.presences.length,
    reportsSoon: count((r) => r.state === "bientot"),
    reportsLate: count((r) => r.state === "en-retard"),
    reportsClosed: count((r) => r.state === "ferme" && !r.doneAt),
    shortOn: budget?.shortOn ?? null
  };
  await saveEveningState(addRecord(await getEveningState(), record));
  return record;
}

/** Rappel aux éducateurs avant la limite (cron `presences-educateurs`) : un courriel par éducateur, une seule fois par
 *  rapport. Ne part que si JP l'a allumé dans « Suivi du soir ». */
export async function remindReports(nowMs = Date.now(), known?: PayrollRow[]): Promise<{ sent: number; skipped?: string }> {
  const state = await getEveningState();
  if (!state.remind) return { sent: 0, skipped: "Rappel éteint." };
  if (!isEmailConfigured()) return { sent: 0, skipped: "Courriels pas configurés." };
  const [rows, coaches, jp] = await Promise.all([known ?? getPayrollRows(), getCoaches(), getAdminCoachId().catch(() => null)]);
  const due = toRemind(reportItems(rows, { nowMs, skipCoachId: jp }), state.reminded);
  let sent = 0;
  for (const coachId of new Set(due.map((i) => i.coachId))) {
    const coach = coaches.find((c) => c.id === coachId);
    if (!coach?.email) continue;
    const mine = due.filter((i) => i.coachId === coachId);
    // Noté avant l'envoi : deux passages en même temps n'écrivent pas deux fois.
    const fresh = await getEveningState();
    if (!fresh.remind) break;
    await saveEveningState({ ...fresh, reminded: [...fresh.reminded, ...mine.map((i) => i.assignmentId)] });
    const res = await getResendClient().emails.send({ from: env.resendFrom, to: coach.email, ...reminderEmail(coach.first_name, mine, env.publicSiteUrl) } as never).catch((e: Error) => ({ error: { message: e.message } }));
    if ((res as { error?: unknown }).error) {
      const now = await getEveningState();
      await saveEveningState({ ...now, reminded: now.reminded.filter((id) => !mine.some((i) => i.assignmentId === id)) });
    } else sent++;
  }
  return { sent };
}

/** Rapports en retard de chaque coach dans une saison (bonus) : coach → nombre. */
export async function getLateReports(from: string, to: string, nowMs = Date.now()): Promise<Map<string, number>> {
  const [rows, jp] = await Promise.all([getPayrollRows(), getAdminCoachId().catch(() => null)]);
  return new Map(punctuality(reportItems(rows, { nowMs, from, to, skipCoachId: jp })).map((c) => [c.coachId, c.late]));
}

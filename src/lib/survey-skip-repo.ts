import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { estimateAnswers, readSkip, SKIP_NOTE_MAX, skipReasonLabel, type PastAnswer, type SkipReason, type SurveySkip } from "@/lib/survey-skip";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** « Le sondage n'a pas pu être complété » : lecture et écriture (règles dans survey-skip.ts). */

function db() {
  return getSupabaseAdminClient() as any;
}

const HERE = ["present", "late", "left_early"];
const COLS = "id, activity_date, start_time, title, category, survey_skipped_reason, survey_skipped_note, survey_skipped_at, survey_skipped_by, survey_skip_approved_at";
const taskRef = (id: string) => `sondage-impossible:${id}`;

async function activityOf(id: string): Promise<any> {
  const { data, error } = await db().from("coach_activities").select(COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Pratique introuvable");
  return data;
}

export interface SkipView {
  skip: SurveySkip | null;
  /** Filles présentes, et celles qui n'ont pas tout répondu. */
  present: number;
  missing: number;
}

export async function getSurveySkip(activityId: string): Promise<SkipView> {
  const [activity, { data }] = await Promise.all([activityOf(activityId), db().from("activity_player_attendance").select("status, practice_rating, fatigue").eq("activity_id", activityId)]);
  const here = ((data ?? []) as any[]).filter((r) => HERE.includes(r.status));
  return { skip: readSkip(activity), present: here.length, missing: here.filter((r) => r.practice_rating == null || r.fatigue == null).length };
}

/** Les pratiques dont le sondage est déclaré « pas complété » ; `approvedOnly` : accepté par JP seulement. */
export async function skippedActivityIds(ids: string[], approvedOnly = false): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data } = await db().from("coach_activities").select("id, survey_skip_approved_at").in("id", ids).not("survey_skipped_at", "is", null);
  return new Set(((data ?? []) as any[]).filter((a) => !approvedOnly || a.survey_skip_approved_at).map((a) => a.id as string));
}

/** Calcule et garde la note estimée de chaque fille présente sans réponse (colonnes à part). */
async function fillEstimates(activityId: string, date: string): Promise<number> {
  const { data: rows, error } = await db().from("activity_player_attendance").select("id, registration_id, status, practice_rating, fatigue").eq("activity_id", activityId);
  if (error) throw new Error(error.message);
  const present = ((rows ?? []) as any[]).filter((r) => HERE.includes(r.status));
  if (!present.length) return 0;
  const { data: past, error: e2 } = await db()
    .from("activity_player_attendance")
    .select("registration_id, practice_rating, fatigue, activity:coach_activities!inner(activity_date, organization)")
    .in("registration_id", present.map((r) => r.registration_id))
    .lt("activity.activity_date", date)
    .is("activity.organization", null)
    .or("practice_rating.not.is.null,fatigue.not.is.null");
  if (e2) throw new Error(e2.message);
  const toPast = (r: any): PastAnswer => ({ registrationId: r.registration_id, rating: r.practice_rating ?? null, fatigue: r.fatigue ?? null });
  const estimates = estimateAnswers(present.map(toPast), ((past ?? []) as any[]).map(toPast));
  for (const e of estimates) {
    const row = present.find((r) => r.registration_id === e.registrationId);
    const { error: e3 } = await db().from("activity_player_attendance").update({ estimated_rating: e.rating, estimated_fatigue: e.fatigue }).eq("id", row.id);
    if (e3) throw new Error(e3.message);
  }
  return estimates.length;
}

/** Déclare le sondage pas complété. JP ou la gérante : accepté tout de suite ; un éducateur : JP accepte (tâche). */
export async function declareSurveySkip(activityId: string, input: { reason: SkipReason; note?: string | null; by: string; approved: boolean }): Promise<SkipView> {
  const a = await activityOf(activityId);
  const date = String(a.activity_date).slice(0, 10);
  if (date > new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })) throw new Error("La pratique n'a pas encore eu lieu.");
  const view = await getSurveySkip(activityId);
  if (!view.present) throw new Error("Marque d'abord les présences.");
  if (!view.missing) throw new Error("Toutes les filles présentes ont répondu au sondage.");
  await fillEstimates(activityId, date);
  const now = new Date().toISOString();
  const approved = input.approved || view.skip?.approved;
  const { error } = await db()
    .from("coach_activities")
    .update({ survey_skipped_reason: input.reason, survey_skipped_note: input.note?.trim().slice(0, SKIP_NOTE_MAX) || null, survey_skipped_at: now, survey_skipped_by: input.by, survey_skip_approved_at: approved ? now : null })
    .eq("id", activityId);
  if (error) throw new Error(error.message);
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "UTC" });
  await syncRefTask(taskRef(activityId), {
    title: `Sondage pas complété : ${a.title ?? a.category ?? "pratique"}, ${day}, à accepter`,
    details: `${input.by} : ${skipReasonLabel(input.reason)}${input.note ? ` (${input.note.trim()})` : ""}. ${view.missing} fille(s) sur ${view.present} sans réponse. Tant que ce n'est pas accepté, le rapport de la pratique attend le sondage.\nhttps://www.newvalkyria.com/admin/coaching/sondage/${activityId}`,
    due: now.slice(0, 10),
    done: Boolean(approved)
  });
  return getSurveySkip(activityId);
}

export async function approveSurveySkip(activityId: string): Promise<SkipView> {
  const { error } = await db().from("coach_activities").update({ survey_skip_approved_at: new Date().toISOString() }).eq("id", activityId).not("survey_skipped_at", "is", null);
  if (error) throw new Error(error.message);
  await syncRefTask(taskRef(activityId), { title: "", done: true, doneNote: "Accepté" });
  return getSurveySkip(activityId);
}

/** Annule : la pratique redevient « à sonder », les notes estimées partent (jamais les vraies réponses). */
export async function cancelSurveySkip(activityId: string): Promise<SkipView> {
  const { error } = await db()
    .from("coach_activities")
    .update({ survey_skipped_reason: null, survey_skipped_note: null, survey_skipped_at: null, survey_skipped_by: null, survey_skip_approved_at: null })
    .eq("id", activityId);
  if (error) throw new Error(error.message);
  const { error: e2 } = await db().from("activity_player_attendance").update({ estimated_rating: null, estimated_fatigue: null }).eq("activity_id", activityId);
  if (e2) throw new Error(e2.message);
  await syncRefTask(taskRef(activityId), { title: "", done: true, doneNote: "Annulé" });
  return getSurveySkip(activityId);
}

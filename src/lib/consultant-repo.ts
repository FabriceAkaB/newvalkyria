import { mergeCalendar, type CalendarItem, type ConsultantReview, type ReviewInput } from "@/lib/consultant-core";
import { getEventsBetween } from "@/lib/mcs-teams-repo";
import { listPractices } from "@/lib/practices-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Espace du consultant (JP, 30 nov. 2026) : lecture de tout le volet technique de l'Académie (jamais les activités hors
 *  Académie ni la démo), et ses analyses dans `consultant_reviews`, à part des évaluations des éducateurs. */

function db() {
  return getSupabaseAdminClient() as any;
}

const UUID = /^[0-9a-f-]{36}$/i;

export interface ConsultantActivity {
  id: string;
  date: string;
  start: string;
  end: string;
  location: string | null;
  category: string | null;
  type: string;
  title: string;
  isMatch: boolean;
  raw: any;
}

const toActivity = (a: any): ConsultantActivity => ({
  id: a.id,
  date: String(a.activity_date).slice(0, 10),
  start: String(a.start_time).slice(0, 5),
  end: String(a.end_time ?? a.start_time).slice(0, 5),
  location: a.location ?? null,
  category: a.category ?? null,
  type: a.activity_type,
  title: a.title || (a.category ? `${a.activity_type} ${a.category}` : a.activity_type),
  isMatch: a.activity_type === "Match" || a.activity_type === "Tournoi",
  raw: a
});

/** Une activité de l'Académie, peu importe sa date ; jamais une activité hors Académie (organization) ni la démo. */
export async function getConsultantActivity(id: string): Promise<ConsultantActivity | null> {
  if (!UUID.test(id)) return null;
  const { data } = await db().from("coach_activities").select("*").eq("id", id).is("organization", null).maybeSingle();
  return data ? toActivity(data) : null;
}

/** Les diapos d'une pratique de l'Académie (et aucun autre document : paie, contrat, facture). */
export async function isAcademyDeck(documentId: string): Promise<boolean> {
  if (!UUID.test(documentId)) return false;
  const { data } = await db().from("documents").select("entity_type, entity_id, category").eq("id", documentId).maybeSingle();
  return data?.entity_type === "coach_activity" && data.category === "Pratique" && Boolean(await getConsultantActivity(data.entity_id));
}

const TYPES = ["Pratique", "Camp", "Match", "Tournoi", "Activité privée", "Évaluation"];

export async function listConsultantActivities(from: string, to: string): Promise<ConsultantActivity[]> {
  const { data, error } = await db().from("coach_activities").select("*").is("organization", null).in("activity_type", TYPES).gte("activity_date", from).lte("activity_date", to).order("activity_date").order("start_time").limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map(toActivity);
}

/** Activités de JP hors académie copiées dans MonClubSportif. */
const PERSO = /st-?gabriel|saint-gabriel|fc elevate|cadet/i;

/** Tout ce qui s'est fait et se fera : activités du site, horaire de la saison et matchs de MonClubSportif. */
export async function getConsultantCalendar(from: string, to: string): Promise<CalendarItem[]> {
  const [acts, practices, events] = await Promise.all([listConsultantActivities(from, to), listPractices({ from, to }).catch(() => []), getEventsBetween(from, to).catch(() => [])]);
  const site: CalendarItem[] = acts.map((a) => ({ key: a.id, date: a.date, start: a.start, label: a.title.replace(/^Filles\s+/i, ""), kind: a.isMatch ? "match" : a.type === "Activité privée" ? "privee" : "pratique", activityId: a.id }));
  const planned: CalendarItem[] = practices.filter((p) => !p.organization).map((p) => ({ key: p.key, date: p.date, start: p.start, label: p.group.replace(/^Filles\s+/i, ""), kind: "pratique", activityId: p.activityId }));
  const matches: CalendarItem[] = events
    .filter((e) => (e.type === "Match" || e.type === "Tournoi") && e.start && !PERSO.test(`${e.title} ${e.team}`) && !/annul/i.test(`${e.title} ${e.opponent ?? ""}`))
    .map((e) => ({ key: `${e.team_id}-${e.key}`, date: e.date, start: String(e.start).slice(0, 5), label: `${e.team}${e.opponent && !/déterminer/i.test(e.opponent) ? ` contre ${e.opponent}` : ""}`, kind: "match", activityId: null }));
  return mergeCalendar(site, [...planned, ...matches]);
}

/* ── Ses analyses ──────────────────────────────────────────────────────────── */

const toReview = (r: any): ConsultantReview => ({ id: r.id, coachId: r.coach_id, activityId: r.activity_id, registrationId: r.registration_id ?? null, positionCode: r.position_code ?? null, criteria: r.criteria ?? {}, strengths: r.strengths ?? null, toImprove: r.to_improve ?? null, comment: r.comment ?? null, updatedAt: r.updated_at });

export async function getReviews(activityId: string, coachId?: string): Promise<ConsultantReview[]> {
  let q = db().from("consultant_reviews").select("*").eq("activity_id", activityId).order("updated_at", { ascending: false });
  if (coachId) q = q.eq("coach_id", coachId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map(toReview);
}

export interface ReviewWithContext extends ConsultantReview {
  activity: { date: string; title: string; isMatch: boolean };
  playerName: string | null;
  author: string;
}

export async function listReviews(opts: { coachId?: string; limit?: number } = {}): Promise<ReviewWithContext[]> {
  let q = db()
    .from("consultant_reviews")
    .select("*, activity:coach_activities(activity_date, title, category, activity_type), registration:registrations(player_first_name, player_last_name), coach:coaches(first_name, last_name)")
    .order("updated_at", { ascending: false })
    .limit(opts.limit ?? 500);
  if (opts.coachId) q = q.eq("coach_id", opts.coachId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({
    ...toReview(r),
    activity: { date: String(r.activity?.activity_date ?? "").slice(0, 10), title: r.activity?.title || r.activity?.category || r.activity?.activity_type || "Activité", isMatch: ["Match", "Tournoi"].includes(r.activity?.activity_type) },
    playerName: r.registration ? `${String(r.registration.player_first_name ?? "").trim()} ${String(r.registration.player_last_name ?? "").trim()}`.trim() : null,
    author: `${r.coach?.first_name ?? ""} ${r.coach?.last_name ?? ""}`.trim()
  }));
}

export async function saveReview(coachId: string, activityId: string, input: ReviewInput): Promise<void> {
  if (input.registrationId) {
    const { data: reg } = await db().from("registrations").select("id").eq("id", input.registrationId).maybeSingle();
    if (!reg) throw new Error("Joueuse introuvable.");
  }
  const values = { position_code: input.positionCode, criteria: input.criteria, strengths: input.strengths, to_improve: input.toImprove, comment: input.comment, updated_at: new Date().toISOString() };
  let q = db().from("consultant_reviews").select("id").eq("coach_id", coachId).eq("activity_id", activityId);
  q = input.registrationId ? q.eq("registration_id", input.registrationId) : q.is("registration_id", null);
  const { data: existing } = await q.maybeSingle();
  const { error } = existing
    ? await db().from("consultant_reviews").update(values).eq("id", existing.id)
    : await db().from("consultant_reviews").insert({ coach_id: coachId, activity_id: activityId, registration_id: input.registrationId, ...values });
  if (error) throw new Error(error.message);
}

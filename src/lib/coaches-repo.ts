import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

/** « consultant » (JP, 30 nov. 2026) : consulte tout, ne modifie rien, jamais dans la paie, la borne ni MonClubSportif. */
export type CoachStatus = "active" | "inactive" | "consultant";
export type AssignmentStatus = "present" | "absent" | "replaced" | "cancelled";

export interface Coach {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  status: CoachStatus;
  role: string;
  default_hourly_rate_cents: number;
  hired_on: string | null;
  notes: string | null;
  username: string | null;
  /** Filme les joueuses et dépose leurs vidéos de progression depuis son portail (JP, 19 nov. 2026). */
  is_videographer?: boolean;
  created_at: string;
  updated_at: string;
}

/** Colonnes sûres à renvoyer côté client — ne JAMAIS inclure password_hash
 *  ici (finirait dans les props envoyées au navigateur). */
const COACH_SAFE_COLUMNS =
  "id, first_name, last_name, phone, email, status, role, default_hourly_rate_cents, hired_on, notes, username, is_videographer, created_at, updated_at";

export interface CoachTypeRate {
  id: string;
  coach_id: string;
  activity_type: string;
  hourly_rate_cents: number;
}

export interface CoachActivity {
  id: string;
  activity_date: string;
  start_time: string;
  end_time: string;
  location: string | null;
  category: string | null;
  activity_type: string;
  title: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  /** Référence structurée vers un terrain configuré (voir terrains-repo.ts) —
   *  `location` reste le texte libre affiché, `terrain_id` permet la
   *  détection de conflit. Nullable : facultatif pour une activité "hors terrain". */
  terrain_id: string | null;
  /** Lien vers le film de la séance/du match (ex. YouTube, Hudl). */
  video_url: string | null;
  /** Pratique donnée par JP hors de l'Académie (CF Montréal, St-Gabriel…) ; null pour l'Académie. */
  organization?: string | null;
  /** Moment surprise prévu pour la pratique (briefing de 5 minutes, P1.4.01). */
  surprise_moment?: string | null;
}

export interface CoachAssignment {
  id: string;
  activity_id: string;
  coach_id: string;
  status: AssignmentStatus;
  arrival_time: string | null;
  departure_time: string | null;
  hourly_rate_cents: number | null;
  confirmed: boolean;
  /** Quand et par qui la présence a été confirmée (l'éducateur dans son portail, ou l'admin). */
  confirmed_at?: string | null;
  confirmed_by?: "educateur" | "admin" | null;
  /** Relance envoyée à l'éducateur 24 h après l'activité (présence ou rapport manquant). */
  reminder_sent_at?: string | null;
  /** Prise de connaissance de la pratique dans le portail : éléments vus (deck:…, block:…) et confirmation. */
  practice_read_items?: string[] | null;
  practice_read_at?: string | null;
  /** Heures approuvées par JP : comptent pour la paie même si le rapport de la pratique n'est pas complet. */
  pay_approved_at?: string | null;
  pay_approved_by?: string | null;
  /** Heure de rapport accordée à la main par JP (ex. William, assistant, qui a rempli des rapports journaliers). */
  report_hour_granted_at?: string | null;
  report_hour_granted_by?: string | null;
  /** Montant ajouté par JP à la paie de cette séance, avec sa raison (ex. rapport d'après-match). */
  extra_pay_cents?: number | null;
  extra_pay_label?: string | null;
  /** null = versé avec la séance ; false = encore à verser alors que la séance est payée. */
  extra_pay_paid?: boolean | null;
  paid: boolean;
  paid_on: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  payment_notes: string | null;
  created_at: string;
  updated_at: string;
}

export const ACTIVITY_TYPES = ["Pratique", "Match", "Tournoi", "Camp", "Évaluation", "Activité privée", "Réunion", "Autre"] as const;
export const COACH_ROLES = ["Entraîneur principal", "Assistant", "Gardien", "Autre"] as const;

/* ── Coaches ───────────────────────────────────────────────────── */

/** Les éducateurs (le consultant n'en est pas un : il n'est dans aucune liste, voir getConsultants). */
export async function getCoaches(): Promise<Coach[]> {
  const { data, error } = await db().from("coaches").select(COACH_SAFE_COLUMNS).neq("status", "consultant").order("first_name", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Coach[];
}

export async function getConsultants(): Promise<Coach[]> {
  const { data, error } = await db().from("coaches").select(COACH_SAFE_COLUMNS).eq("status", "consultant").order("first_name", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Coach[];
}

export async function getCoach(id: string): Promise<Coach | null> {
  const { data, error } = await db().from("coaches").select(COACH_SAFE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Coach | null;
}

export interface CreateCoachInput {
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  role: string;
  defaultHourlyRateCents: number;
  hiredOn: string | null;
  notes: string | null;
}

export async function createCoach(input: CreateCoachInput): Promise<string> {
  const { data, error } = await db()
    .from("coaches")
    .insert({
      first_name: input.firstName,
      last_name: input.lastName,
      phone: input.phone,
      email: input.email,
      role: input.role,
      default_hourly_rate_cents: input.defaultHourlyRateCents,
      hired_on: input.hiredOn,
      notes: input.notes
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function updateCoach(
  id: string,
  patch: Partial<{
    firstName: string;
    lastName: string;
    phone: string | null;
    email: string | null;
    status: CoachStatus;
    role: string;
    defaultHourlyRateCents: number;
    hiredOn: string | null;
    notes: string | null;
    isVideographer: boolean;
  }>
): Promise<void> {
  const columnPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.firstName !== undefined) columnPatch.first_name = patch.firstName;
  if (patch.lastName !== undefined) columnPatch.last_name = patch.lastName;
  if (patch.phone !== undefined) columnPatch.phone = patch.phone;
  if (patch.email !== undefined) columnPatch.email = patch.email;
  if (patch.status !== undefined) columnPatch.status = patch.status;
  if (patch.role !== undefined) columnPatch.role = patch.role;
  if (patch.defaultHourlyRateCents !== undefined) columnPatch.default_hourly_rate_cents = patch.defaultHourlyRateCents;
  if (patch.hiredOn !== undefined) columnPatch.hired_on = patch.hiredOn;
  if (patch.notes !== undefined) columnPatch.notes = patch.notes;
  if (typeof patch.isVideographer === "boolean") columnPatch.is_videographer = patch.isVideographer;

  const { error } = await db().from("coaches").update(columnPatch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteCoach(id: string): Promise<void> {
  const { error } = await db().from("coaches").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ── Taux par type d'activité ─────────────────────────────────── */

export async function getCoachTypeRates(coachId: string): Promise<CoachTypeRate[]> {
  const { data, error } = await db().from("coach_type_rates").select("*").eq("coach_id", coachId);
  if (error) throw new Error(error.message);
  return (data ?? []) as CoachTypeRate[];
}

export async function setCoachTypeRate(coachId: string, activityType: string, hourlyRateCents: number): Promise<void> {
  const { error } = await db()
    .from("coach_type_rates")
    .upsert({ coach_id: coachId, activity_type: activityType, hourly_rate_cents: hourlyRateCents }, { onConflict: "coach_id,activity_type" });
  if (error) throw new Error(error.message);
}

export async function deleteCoachTypeRate(id: string): Promise<void> {
  const { error } = await db().from("coach_type_rates").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function getAllCoachTypeRates(): Promise<CoachTypeRate[]> {
  const { data, error } = await db().from("coach_type_rates").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []) as CoachTypeRate[];
}

/* ── Activités ────────────────────────────────────────────────── */

export async function getActivities(filters?: { from?: string; to?: string }): Promise<CoachActivity[]> {
  let query = db().from("coach_activities").select("*").order("activity_date", { ascending: false }).order("start_time", { ascending: false });
  if (filters?.from) query = query.gte("activity_date", filters.from);
  if (filters?.to) query = query.lte("activity_date", filters.to);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as CoachActivity[];
}

export async function getActivity(id: string): Promise<CoachActivity | null> {
  const { data, error } = await db().from("coach_activities").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as CoachActivity | null;
}

export interface CreateActivityInput {
  activityDate: string;
  startTime: string;
  endTime: string;
  location: string | null;
  category: string | null;
  activityType: string;
  title: string | null;
  notes: string | null;
  terrainId?: string | null;
  videoUrl?: string | null;
}

export async function createActivity(input: CreateActivityInput): Promise<string> {
  const { data, error } = await db()
    .from("coach_activities")
    .insert({
      activity_date: input.activityDate,
      start_time: input.startTime,
      end_time: input.endTime,
      location: input.location,
      category: input.category,
      activity_type: input.activityType,
      title: input.title,
      notes: input.notes,
      terrain_id: input.terrainId ?? null,
      video_url: input.videoUrl ?? null
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function updateActivity(id: string, patch: Partial<CreateActivityInput>): Promise<void> {
  const columnPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.activityDate !== undefined) columnPatch.activity_date = patch.activityDate;
  if (patch.startTime !== undefined) columnPatch.start_time = patch.startTime;
  if (patch.endTime !== undefined) columnPatch.end_time = patch.endTime;
  if (patch.location !== undefined) columnPatch.location = patch.location;
  if (patch.category !== undefined) columnPatch.category = patch.category;
  if (patch.activityType !== undefined) columnPatch.activity_type = patch.activityType;
  if (patch.title !== undefined) columnPatch.title = patch.title;
  if (patch.notes !== undefined) columnPatch.notes = patch.notes;
  if (patch.terrainId !== undefined) columnPatch.terrain_id = patch.terrainId;
  if (patch.videoUrl !== undefined) columnPatch.video_url = patch.videoUrl;

  const { error } = await db().from("coach_activities").update(columnPatch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteActivity(id: string): Promise<void> {
  const { error } = await db().from("coach_activities").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ── Assignations (présence, heures, taux, paiement) ─────────────── */

export async function getActivityAssignments(activityId: string): Promise<(CoachAssignment & { coach: Coach })[]> {
  const { data, error } = await db()
    .from("coach_assignments")
    .select(`*, coach:coaches(${COACH_SAFE_COLUMNS})`)
    .eq("activity_id", activityId);
  if (error) throw new Error(error.message);
  return (data ?? []) as (CoachAssignment & { coach: Coach })[];
}

export async function getCoachAssignments(coachId: string): Promise<(CoachAssignment & { activity: CoachActivity })[]> {
  const { data, error } = await db()
    .from("coach_assignments")
    .select("*, activity:coach_activities(*)")
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as (CoachAssignment & { activity: CoachActivity })[]).sort(
    (a, b) => b.activity.activity_date.localeCompare(a.activity.activity_date)
  );
}

/** Toutes les assignations, avec entraîneur ET activité joints — utilisé par
 *  le tableau de bord/paie pour agréger sans faire un aller-retour par
 *  activité. */
export async function getAllAssignments(): Promise<(CoachAssignment & { coach: Coach; activity: CoachActivity })[]> {
  const { data, error } = await db()
    .from("coach_assignments")
    .select(`*, coach:coaches(${COACH_SAFE_COLUMNS}), activity:coach_activities(*)`);
  if (error) throw new Error(error.message);
  return (data ?? []) as (CoachAssignment & { coach: Coach; activity: CoachActivity })[];
}

export async function assignCoach(activityId: string, coachId: string, activityStartTime: string, activityEndTime: string): Promise<CoachAssignment> {
  const { data, error } = await db()
    .from("coach_assignments")
    .insert({ activity_id: activityId, coach_id: coachId, arrival_time: activityStartTime, departure_time: activityEndTime })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as CoachAssignment;
}

export async function updateAssignment(
  id: string,
  patch: Partial<{
    status: AssignmentStatus;
    arrivalTime: string | null;
    departureTime: string | null;
    hourlyRateCents: number | null;
    confirmed: boolean;
    confirmedBy: "educateur" | "admin";
    paid: boolean;
    extraPaid: boolean;
    paidOn: string | null;
    paymentMethod: string | null;
    paymentReference: string | null;
    paymentNotes: string | null;
  }>
): Promise<void> {
  const columnPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) columnPatch.status = patch.status;
  if (patch.arrivalTime !== undefined) columnPatch.arrival_time = patch.arrivalTime;
  if (patch.departureTime !== undefined) columnPatch.departure_time = patch.departureTime;
  if (patch.hourlyRateCents !== undefined) columnPatch.hourly_rate_cents = patch.hourlyRateCents;
  if (patch.confirmed !== undefined) {
    columnPatch.confirmed = patch.confirmed;
    columnPatch.confirmed_at = patch.confirmed ? new Date().toISOString() : null;
    columnPatch.confirmed_by = patch.confirmed ? (patch.confirmedBy ?? "admin") : null;
  }
  if (patch.paid !== undefined) columnPatch.paid = patch.paid;
  if (patch.extraPaid !== undefined) columnPatch.extra_pay_paid = patch.extraPaid;
  if (patch.paidOn !== undefined) columnPatch.paid_on = patch.paidOn;
  if (patch.paymentMethod !== undefined) columnPatch.payment_method = patch.paymentMethod;
  if (patch.paymentReference !== undefined) columnPatch.payment_reference = patch.paymentReference;
  if (patch.paymentNotes !== undefined) columnPatch.payment_notes = patch.paymentNotes;

  const { error } = await db().from("coach_assignments").update(columnPatch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function removeAssignment(id: string): Promise<void> {
  const { error } = await db().from("coach_assignments").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

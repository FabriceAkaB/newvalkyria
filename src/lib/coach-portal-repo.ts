import { stripSkippedGestures } from "@/lib/ball-mastery-skip-repo";
import { getPlannedSummaries } from "@/lib/planned-exercises-repo";
import { methodWindow } from "@/lib/coach-access-core";
import { cleanNote, computeReport, feedbackByWeek, hasReportHour, PARTICIPATED, QUICK_CRITERIA, REPORT_REQUIRED_TYPES, REPORT_RULE_START, watchReasons, type FeedbackWeek, type ReportStatus } from "@/lib/coach-report";
import type { CoachActivity, CoachAssignment } from "@/lib/coaches-repo";
import { addSeen, practiceReadItems, practiceReadStatus, readLabel, type ReadItem, type ReadStatus } from "@/lib/practice-read";
import { briefingLines, type SheetAnswers } from "@/lib/player-sheet";
import { getSheetsForRegistrations } from "@/lib/player-sheet-repo";
import { alignAttendance, NO_ANSWER } from "@/lib/player-attendance";
import { getBulletinPresence } from "@/lib/bulletin-presence-read";
import { bulletinReadiness, currentPeriod, evaluatedPractices, periodRange } from "@/lib/bulletin-report";
import type { SurveyAnswer } from "@/lib/practice-survey";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { skippedActivityIds } from "@/lib/survey-skip-read";

function db() {
  return getSupabaseAdminClient() as any;
}

/* ── Activités du coach ───────────────────────────────────────────── */

export interface CoachActivityWithAssignment {
  activity: CoachActivity;
  assignment: CoachAssignment;
  otherCoaches: { id: string; first_name: string; last_name: string }[];
}

export async function getCoachActivities(coachId: string): Promise<CoachActivityWithAssignment[]> {
  const { data, error } = await db()
    .from("coach_assignments")
    .select("*, activity:coach_activities(*)")
    .eq("coach_id", coachId);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as (CoachAssignment & { activity: CoachActivity })[];
  const activityIds = rows.map((r) => r.activity_id);
  if (activityIds.length === 0) return [];

  const { data: allAssignments, error: err2 } = await db()
    .from("coach_assignments")
    .select("activity_id, coach:coaches(id, first_name, last_name)")
    .in("activity_id", activityIds);
  if (err2) throw new Error(err2.message);

  const othersByActivity = new Map<string, { id: string; first_name: string; last_name: string }[]>();
  for (const row of (allAssignments ?? []) as any[]) {
    const list = othersByActivity.get(row.activity_id) ?? [];
    if (row.coach.id !== coachId) list.push(row.coach);
    othersByActivity.set(row.activity_id, list);
  }

  return rows
    .map((r) => ({ activity: r.activity, assignment: r, otherCoaches: othersByActivity.get(r.activity_id) ?? [] }))
    .sort((a, b) => `${b.activity.activity_date} ${b.activity.start_time}`.localeCompare(`${a.activity.activity_date} ${a.activity.start_time}`));
}

export async function getCoachActivityById(coachId: string, activityId: string): Promise<CoachActivityWithAssignment | null> {
  const all = await getCoachActivities(coachId);
  return all.find((a) => a.activity.id === activityId) ?? null;
}

/* ── Pratiques du jour : accès de toute l'équipe ─────────────────── */

/** Fenêtre où toute l'équipe d'éducateurs (et JP) voit une pratique de l'Académie, même sans y être assignée :
 *  des 30 derniers jours (JP, 27 nov. 2026 : revoir la pratique, sa vidéo, évaluer) jusqu'à la fin de la semaine en cours (la suivante dès le samedi) :
 *  la méthode ne s'ouvre que semaine par semaine (coach-access-core.ts). `after` ne sert plus que de plafond. */
export const TEAM_ACCESS_DAYS = { before: 30, after: 14 };
const TEAM_ACCESS_TYPES = ["Pratique", "Camp"];
const isoDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const shiftDay = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Une pratique de l'Académie (pas une activité hors Académie, pas un match) dans la fenêtre d'accès d'équipe. */
export function isTeamPractice(a: { activity_date: string; activity_type: string; organization?: string | null }, today = isoDay(new Date())): boolean {
  const d = String(a.activity_date).slice(0, 10);
  return !a.organization && TEAM_ACCESS_TYPES.includes(a.activity_type) && d >= shiftDay(today, -TEAM_ACCESS_DAYS.before) && d <= shiftDay(today, TEAM_ACCESS_DAYS.after) && d <= methodWindow(today).to;
}

export type CoachActivityAccess = Omit<CoachActivityWithAssignment, "assignment"> & { assignment: CoachAssignment | null; guest: boolean };

/** L'activité si l'éducateur y est assigné, ou, pour une pratique de l'Académie proche, en accès d'équipe
 *  (voir la pratique, la lire, noter les exercices et les joueuses ; pas de présence ni de paie). */
export async function getCoachActivityAccess(coachId: string, activityId: string): Promise<CoachActivityAccess | null> {
  const mine = await getCoachActivityById(coachId, activityId);
  if (mine) return { ...mine, guest: false };
  const [{ data: activity }, { data: coach }] = await Promise.all([
    db().from("coach_activities").select("*").eq("id", activityId).maybeSingle(),
    db().from("coaches").select("id, status").eq("id", coachId).maybeSingle()
  ]);
  if (!activity || !coach || coach.status === "inactive" || !isTeamPractice(activity)) return null;
  const { data: others } = await db().from("coach_assignments").select("coach:coaches(id, first_name, last_name)").eq("activity_id", activityId);
  return { activity: activity as CoachActivity, assignment: null, guest: true, otherCoaches: ((others ?? []) as any[]).map((o) => o.coach).filter(Boolean) };
}

/** Les pratiques de l'Académie d'aujourd'hui, pour toute l'équipe (« Pratiques du jour » du portail). */
export async function getTeamPracticesOn(date: string): Promise<CoachActivity[]> {
  const { data, error } = await db().from("coach_activities").select("*").eq("activity_date", date).is("organization", null).in("activity_type", TEAM_ACCESS_TYPES).order("start_time");
  if (error) throw new Error(error.message);
  return (data ?? []) as CoachActivity[];
}

/* ── Joueuses des groupes de ce coach ─────────────────────────────── */

/** Catégorie d'une activité sans le préfixe « Filles » ni le suffixe « avancé » (activités créées depuis Pratiques). */
export const cleanCategory = (c: string | null | undefined) => (c ?? "").replace(/^Filles\s+/i, "").replace(/\s*avancé$/i, "").trim() || null;

export interface CoachPlayer {
  registrationId: string;
  firstName: string;
  lastName: string;
  birthYear: string | null;
  advancedGroup: boolean;
  status: string;
}

/** Toutes les joueuses inscrites (payées/confirmées) dans une catégorie où
 *  ce coach a au moins une activité — dérivé dynamiquement, sans table de
 *  rattachement séparée. */
export async function getCoachPlayers(coachId: string, seasonId: string): Promise<CoachPlayer[]> {
  const activities = await getCoachActivities(coachId);
  const categories = Array.from(new Set(activities.map((a) => cleanCategory(a.activity.category)).filter((c): c is string => Boolean(c))));
  if (categories.length === 0) return [];

  const { data, error } = await db()
    .from("registrations")
    .select("id, player_first_name, player_last_name, category_id, advanced_group, status")
    .eq("season_id", seasonId)
    .eq("is_trial", false)
    .in("status", ["paid", "confirmed"])
    .in("category_id", categories);
  if (error) throw new Error(error.message);

  return ((data ?? []) as any[])
    .map((r) => ({
      registrationId: r.id,
      firstName: r.player_first_name ?? "",
      lastName: r.player_last_name ?? "",
      birthYear: r.category_id,
      advancedGroup: r.advanced_group,
      status: r.status
    }))
    .sort((a, b) => a.lastName.localeCompare(b.lastName));
}

/** Fiche minimale d'une joueuse — volontairement limitée (jamais de prix,
 *  paiement ou coordonnées parent) : c'est tout ce dont un entraîneur a
 *  besoin pour la fiche joueuse. */
export interface PlayerProfile {
  registrationId: string;
  firstName: string;
  lastName: string;
  birthYear: string | null;
  advancedGroup: boolean;
}

export async function getPlayerProfile(registrationId: string): Promise<PlayerProfile | null> {
  const { data, error } = await db()
    .from("registrations")
    .select("id, player_first_name, player_last_name, category_id, advanced_group")
    .eq("id", registrationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    registrationId: data.id,
    firstName: data.player_first_name ?? "",
    lastName: data.player_last_name ?? "",
    birthYear: data.category_id,
    advancedGroup: data.advanced_group
  };
}

/* ── Effectif attendu (joueuses de la catégorie + essais du jour) ──── */

export interface RosterPlayer {
  registrationId: string;
  firstName: string;
  lastName: string;
  birthYear: string | null;
  isTrial: boolean;
  advancedGroup: boolean;
  /** Photo de la fiche joueuse (déposée par la famille), pour que l'éducateur reconnaisse chaque fille. */
  photoUrl: string | null;
  /** Autorisation photo de la famille (players.image_consent) : sans elle, pas de photo de championne. */
  imageConsent?: boolean | null;
}

export interface RosterSlot {
  id: string;
  day: string;
  start_time: string;
  cats: string[];
  /** Plage du groupe avancé (lundi 2016-2017, mercredi 2014-2015). */
  advanced_only?: boolean;
}

export interface RosterRegistration {
  id: string;
  player_first_name: string | null;
  player_last_name: string | null;
  category_id: string | null;
  is_trial: boolean;
  trial_date: string | null;
  /** Essai donné pour une activité précise (pratique ou match, JP 8 déc. 2026) : elle est attendue là, peu importe son groupe. */
  trial_activity_id?: string | null;
  advanced_group: boolean;
  status: string;
  time_slot_template_id: string | null;
  /** Programme de la saison (TV, NV, PV…) : le programme 2013-2012 (PV) n'est pas évalué à chaque pratique. */
  program_id?: string | null;
  players?: { photo_url: string | null; image_consent?: boolean | null } | null;
}

const WEEK_DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const toMinutes = (t: string) => {
  const [h, m] = String(t).split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Joueuses attendues à une activité. Si l'activité tombe sur une plage de la saison (même jour, début à
 *  15 minutes près, même année de naissance), ce sont les inscrites de cette plage — et non toute la catégorie,
 *  qui peut être répartie sur plusieurs soirs. Sinon, toutes les inscrites de la catégorie. Plus les essais du jour. */
export function rosterForActivity(activity: { id?: string | null; activity_date: string; start_time: string; category: string | null }, slots: RosterSlot[], regs: RosterRegistration[]): RosterPlayer[] {
  const category = cleanCategory(activity.category);
  // Une fille à l'essai à cette activité précise y est toujours, même sans catégorie d'âge (JP, 8 déc. 2026).
  const trialHere = (r: RosterRegistration) => Boolean(activity.id && r.is_trial && r.trial_activity_id === activity.id && !["cancelled", "unavailable"].includes(r.status));
  if (!category) return regs.filter(trialHere).map(toRosterPlayer);
  const years = category.match(/\d{4}/g) ?? [];
  const date = String(activity.activity_date).slice(0, 10);
  const day = WEEK_DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
  const start = toMinutes(activity.start_time);
  const atTime = slots.filter((s) => s.day === day && Math.abs(toMinutes(s.start_time) - start) <= 15);
  const matched = years.length ? atTime.filter((s) => s.cats.some((c) => years.some((y) => c.includes(y)))) : atTime;
  const slotIds = new Set(matched.map((s) => s.id));
  // Pratique d'équipe sans plage à cette heure (ex. « Équipe 2015 AV » le dimanche, JP 19 nov. 2026) : les filles de ces
  // années, du groupe avancé (AV), intermédiaire (INT) ou des deux (« AV et INT »).
  const team = !slotIds.size && /^équipe\b/i.test(category) && years.length > 0;
  const wantAv = /\bAV\b/.test(category) || !/\bINT\b/.test(category);
  const wantInt = /\bINT\b/.test(category) || !/\bAV\b/.test(category);
  const advancedSlots = new Set(slots.filter((s) => s.advanced_only).map((s) => s.id));
  const isAdvanced = (r: RosterRegistration) => Boolean(r.advanced_group) || (r.time_slot_template_id ? advancedSlots.has(r.time_slot_template_id) : false);
  const inTeam = (r: RosterRegistration) => years.some((y) => String(r.category_id ?? "").includes(y)) && (isAdvanced(r) ? wantAv : wantInt);
  const inGroup = (r: RosterRegistration) =>
    team ? inTeam(r) : slotIds.size ? (r.time_slot_template_id ? slotIds.has(r.time_slot_template_id) : r.category_id === category) : r.category_id === category;

  return regs
    .filter((r) =>
      r.is_trial
        ? trialHere(r) ||
          // Sans activité précise (ancien essai, ou activité inconnue de l'appelant) : le jour et le groupe d'âge.
          ((!r.trial_activity_id || !activity.id) && String(r.trial_date ?? "").slice(0, 10) === date && !["cancelled", "unavailable"].includes(r.status) && inGroup(r))
        : ["paid", "confirmed"].includes(r.status) && inGroup(r)
    )
    .map(toRosterPlayer)
    .sort((a, b) => Number(a.isTrial) - Number(b.isTrial) || a.firstName.localeCompare(b.firstName, "fr"));
}

export const toRosterPlayer = (r: RosterRegistration): RosterPlayer => ({
  registrationId: r.id,
  firstName: r.player_first_name ?? "",
  lastName: r.player_last_name ?? "",
  birthYear: r.category_id,
  isTrial: r.is_trial,
  advancedGroup: r.advanced_group,
  photoUrl: r.players?.photo_url ?? null,
  imageConsent: r.players?.image_consent ?? null
});

/** Dès le 16 déc. 2026 (JP, 15 déc. : « toutes les filles de l'académie évaluées après chaque entraînement, sauf le
 *  programme 2013-2012 ») : une fille que MonClubSportif met à cette pratique (`mcs_expected`) ou que les présences
 *  disent présente y est aussi à évaluer, même inscrite à une autre plage. Avant cette date, rien ne change (paie et
 *  rapports déjà faits). Le programme PV (2013-2012) n'est jamais ajouté. */
export const ROSTER_PRESENT_FROM = "2026-12-16";
const NOT_EVALUATED_PROGRAMS = ["PV"];
export function withPresentGirls(activity: { activity_date: string }, roster: RosterPlayer[], regs: RosterRegistration[], ids: Iterable<string>): RosterPlayer[] {
  if (String(activity.activity_date).slice(0, 10) < ROSTER_PRESENT_FROM) return roster;
  const have = new Set(roster.map((p) => p.registrationId));
  const want = new Set(ids);
  const extra = regs
    .filter((r) => want.has(r.id) && !have.has(r.id) && !r.is_trial && ["paid", "confirmed"].includes(r.status) && !NOT_EVALUATED_PROGRAMS.includes(String(r.program_id ?? "")))
    .map(toRosterPlayer);
  if (!extra.length) return roster;
  return [...roster, ...extra].sort((a, b) => Number(a.isTrial) - Number(b.isTrial) || a.firstName.localeCompare(b.firstName, "fr"));
}

const HERE_STATUSES = ["present", "late", "left_early"];

/** Filles que MonClubSportif met à ces pratiques ou que les présences disent présentes, par activité. */
async function presentGirlsByActivity(ids: string[], attendance?: { activity_id: string; registration_id: string; status: string }[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (!ids.length) return out;
  const add = (a: string, r: string) => (out.get(a) ?? out.set(a, new Set()).get(a)!).add(r);
  const [{ data: acts }, att] = await Promise.all([
    db().from("coach_activities").select("id, mcs_expected").in("id", ids),
    attendance ? Promise.resolve(attendance) : db().from("activity_player_attendance").select("activity_id, registration_id, status").in("activity_id", ids).then((r: any) => (r.data ?? []) as any[])
  ]);
  for (const a of (acts ?? []) as any[]) for (const r of (a.mcs_expected ?? []) as string[]) add(a.id, r);
  for (const r of att) if (HERE_STATUSES.includes(r.status)) add(r.activity_id, r.registration_id);
  return out;
}

/** Activité des comptes de démonstration : son effectif vient seulement de la saison « demo » (jamais de vraies joueuses). */
const isDemoActivity = (a: { organization?: string | null }) => /^Démo/.test(String(a.organization ?? ""));

const ROSTER_COLUMNS = "id, player_first_name, player_last_name, category_id, is_trial, trial_date, trial_activity_id, advanced_group, status, time_slot_template_id, program_id, players(photo_url, image_consent)";

export async function loadRosterSources(seasonId: string = SEASON_DB_ID): Promise<{ slots: RosterSlot[]; regs: RosterRegistration[] }> {
  const [{ data: templates, error: e1 }, { data: cats, error: e2 }, { data: regs, error: e3 }] = await Promise.all([
    db().from("time_slot_templates").select("id, day, start_time, active, advanced_only").eq("active", true),
    db().from("time_slot_template_categories").select("time_slot_template_id, category_id"),
    db().from("registrations").select(ROSTER_COLUMNS).eq("season_id", seasonId).not("status", "in", "(cancelled,unavailable)")
  ]);
  if (e1 || e2 || e3) throw new Error((e1 ?? e2 ?? e3).message);
  const slots = ((templates ?? []) as any[]).map((t) => ({
    id: t.id,
    day: t.day,
    start_time: String(t.start_time),
    cats: ((cats ?? []) as any[]).filter((c) => c.time_slot_template_id === t.id).map((c) => String(c.category_id)),
    advanced_only: Boolean(t.advanced_only)
  }));
  return { slots, regs: (regs ?? []) as RosterRegistration[] };
}

export async function getActivityRoster(activity: { id?: string | null; activity_date: string; start_time: string; category: string | null; organization?: string | null }, seasonId: string = SEASON_DB_ID): Promise<RosterPlayer[]> {
  if (isDemoActivity(activity)) {
    const { regs } = await loadRosterSources("demo");
    return regs.filter((r) => ["paid", "confirmed"].includes(r.status)).map(toRosterPlayer);
  }
  const { slots, regs } = await loadRosterSources(seasonId);
  const roster = rosterForActivity(activity, slots, regs);
  if (!activity.id || String(activity.activity_date).slice(0, 10) < ROSTER_PRESENT_FROM) return roster;
  const present = await presentGirlsByActivity([activity.id]).catch(() => new Map<string, Set<string>>());
  return withPresentGirls(activity, roster, regs, present.get(activity.id) ?? []);
}

/** Ancienne signature (catégorie + date) : passe par la même règle que getActivityRoster. */
export async function getExpectedRoster(seasonId: string, category: string | null, activityDate: string, startTime = "00:00"): Promise<RosterPlayer[]> {
  return getActivityRoster({ activity_date: activityDate, start_time: startTime, category }, seasonId);
}

/* ── Présences des joueuses ──────────────────────────────────────── */

export type PlayerAttendanceStatus = "present" | "absent" | "injured" | "late" | "left_early";

export interface PlayerAttendance {
  id: string;
  activity_id: string;
  registration_id: string;
  status: PlayerAttendanceStatus;
  /** Routine de fin : note de la pratique donnée par la joueuse, sur 10. */
  practice_rating: number | null;
  /** Routine de fin : fatigue de la joueuse, sur 10. */
  fatigue: number | null;
  /** Sondage de fin : ce qu'elle aimerait avoir plus (clés de WANTS_MORE) et un mot libre. */
  wants_more?: string[] | null;
  wants_more_note?: string | null;
  /** Borne : apprentissage, compréhension, confiance (sur 10). */
  learning?: number | null;
  understanding?: number | null;
  confidence?: number | null;
}

export async function getActivityAttendance(activityId: string): Promise<PlayerAttendance[]> {
  const { data, error } = await db().from("activity_player_attendance").select("*").eq("activity_id", activityId);
  if (error) throw new Error(error.message);
  return (data ?? []) as PlayerAttendance[];
}

/** Présence marquée par l'éducateur (ou la borne). MonClubSportif fait foi : à la prochaine lecture, une réponse dans MCS
 *  (présente, en retard, absente) remplace cette marque ; sans réponse dans MCS, elle reste (`status_source`). */
export async function setPlayerAttendance(activityId: string, registrationId: string | string[], status: PlayerAttendanceStatus, source: "educateur" | "borne" = "educateur"): Promise<void> {
  const ids = Array.isArray(registrationId) ? registrationId : [registrationId];
  if (!ids.length) return;
  const now = new Date().toISOString();
  const { error } = await db()
    .from("activity_player_attendance")
    .upsert(ids.map((id) => ({ activity_id: activityId, registration_id: id, status, status_source: source, updated_at: now })), { onConflict: "activity_id,registration_id" });
  if (error) throw new Error(error.message);
}

/** Sondage de fin : plaisir et fatigue (sur 10) et ce que la joueuse aimerait avoir plus, saisis par l'éducateur ou JP.
 *  Crée la ligne de présence (présente) si elle n'avait pas encore été marquée. */
export async function setPlayerFeedback(activityId: string, registrationId: string, answer: SurveyAnswer): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await db()
    .from("activity_player_attendance")
    .upsert(
      {
        activity_id: activityId,
        registration_id: registrationId,
        practice_rating: answer.practiceRating,
        fatigue: answer.fatigue,
        wants_more: answer.wantsMore,
        wants_more_note: answer.wantsMoreNote,
        ...(answer.learning !== undefined ? { learning: answer.learning } : {}),
        ...(answer.understanding !== undefined ? { understanding: answer.understanding } : {}),
        ...(answer.confidence !== undefined ? { confidence: answer.confidence } : {}),
        ...(answer.coachHelped !== undefined ? { coach_helped: answer.coachHelped, coach_helpers: answer.coachHelpers ?? [] } : {}),
        ...(answer.peerHelped !== undefined ? { peer_helped: answer.peerHelped, peer_helpers: answer.peerHelpers ?? [] } : {}),
        feedback_at: now,
        updated_at: now
      },
      { onConflict: "activity_id,registration_id" }
    );
  if (error) throw new Error(error.message);
}

/* ── Évaluations ──────────────────────────────────────────────────── */

export interface PlayerEvaluation {
  id: string;
  activity_id: string;
  registration_id: string;
  coach_id: string;
  ratings: Record<string, number>;
  comment: string | null;
  /** Gestes que la joueuse trouve difficiles (ball mastery du jour ou autre). */
  gestures?: string[] | null;
  /** Note de chaque geste du ball mastery, de 1 (incapable) à 10 (parfait). */
  gesture_scores?: Record<string, number> | null;
  created_at: string;
}

/** Critères connus, dans l'ordre d'affichage : d'abord les 3 échelles de l'évaluation rapide (après chaque
 *  pratique), puis les critères de l'ancienne grille détaillée, gardés pour l'historique. */
export const EVALUATION_CRITERIA = [
  ...QUICK_CRITERIA,
  "Effort", "Écoute", "Concentration", "Technique", "Dribble", "Passe", "Contrôle",
  "Tir", "Vitesse", "Compréhension du jeu", "Progression", "Confiance", "Communication", "Intensité", "Esprit d'équipe"
] as const;

export async function getActivityEvaluations(activityId: string): Promise<PlayerEvaluation[]> {
  const { data, error } = await db().from("player_evaluations").select("*").eq("activity_id", activityId);
  if (error) throw new Error(error.message);
  return (data ?? []) as PlayerEvaluation[];
}

export async function getPlayerEvaluations(registrationId: string): Promise<(PlayerEvaluation & { activity: CoachActivity; coach: { first_name: string; last_name: string } })[]> {
  const { data, error } = await db()
    .from("player_evaluations")
    .select("*, activity:coach_activities(*), coach:coaches(first_name, last_name)")
    .eq("registration_id", registrationId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  // Ball mastery pas fait ce jour-là : ses gestes ne comptent pas (bulletin, résumé de saison, fiche de la joueuse).
  return (await stripSkippedGestures((data ?? []) as any[])) as any;
}

export async function saveEvaluation(input: {
  activityId: string;
  registrationId: string;
  coachId: string;
  ratings: Record<string, number>;
  comment: string | null;
  gestures?: string[];
  gestureScores?: Record<string, number>;
}): Promise<void> {
  const { error } = await db()
    .from("player_evaluations")
    .upsert(
      {
        activity_id: input.activityId,
        registration_id: input.registrationId,
        coach_id: input.coachId,
        ratings: input.ratings,
        comment: input.comment,
        ...(input.gestureScores ? { gesture_scores: input.gestureScores } : {}),
        ...(input.gestures ? { gestures: input.gestures } : {}),
        updated_at: new Date().toISOString()
      },
      { onConflict: "activity_id,registration_id,coach_id" }
    );
  if (error) throw new Error(error.message);
}

/* ── Objectifs individuels ───────────────────────────────────────── */

export interface PlayerObjective {
  id: string;
  registration_id: string;
  objective: string;
  active: boolean;
  created_at: string;
}

export async function getPlayerObjectives(registrationId: string): Promise<PlayerObjective[]> {
  const { data, error } = await db()
    .from("player_objectives")
    .select("*")
    .eq("registration_id", registrationId)
    .eq("active", true)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as PlayerObjective[];
}

export async function addPlayerObjective(registrationId: string, objective: string, coachId: string): Promise<void> {
  const { error } = await db().from("player_objectives").insert({ registration_id: registrationId, objective, created_by: coachId });
  if (error) throw new Error(error.message);
}

export async function deactivatePlayerObjective(id: string): Promise<void> {
  const { error } = await db().from("player_objectives").update({ active: false }).eq("id", id);
  if (error) throw new Error(error.message);
}

/* ── Routines maison ──────────────────────────────────────────────
 *  Liste d'exercices de la bibliothèque partagée assignée à une joueuse
 *  pour pratiquer entre les séances — même convention que les objectifs
 *  (désactivation, pas de suppression, pour garder l'historique). */

export interface PlayerRoutine {
  id: string;
  registration_id: string;
  title: string;
  notes: string | null;
  exercise_ids: string[];
  active: boolean;
  created_at: string;
}

export async function getPlayerRoutines(registrationId: string): Promise<PlayerRoutine[]> {
  const { data, error } = await db()
    .from("player_routines")
    .select("*")
    .eq("registration_id", registrationId)
    .eq("active", true)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as PlayerRoutine[];
}

export async function addPlayerRoutine(registrationId: string, input: { title: string; notes: string | null; exerciseIds: string[] }, coachId: string): Promise<void> {
  const { error } = await db().from("player_routines").insert({
    registration_id: registrationId,
    title: input.title,
    notes: input.notes,
    exercise_ids: input.exerciseIds,
    created_by: coachId
  });
  if (error) throw new Error(error.message);
}

export async function deactivatePlayerRoutine(id: string): Promise<void> {
  const { error } = await db().from("player_routines").update({ active: false }).eq("id", id);
  if (error) throw new Error(error.message);
}

/* ── Historique de présence d'une joueuse ────────────────────────── */

/** « unknown » : attendue dans MonClubSportif, sans réponse ni marque (ligne ajoutée à la lecture, pas en base). */
export type HistoryAttendanceStatus = PlayerAttendanceStatus | "unknown";
export type HistoryAttendance = Omit<PlayerAttendance, "status"> & { status: HistoryAttendanceStatus; activity: CoachActivity; noAnswer?: boolean };

/** Les présences d'une joueuse, MonClubSportif faisant foi (règles : player-attendance.ts) : sans les pratiques annulées
 *  dans MCS ni les absences notées à une pratique où MCS ne l'attendait pas, avec « pas de réponse » pour chaque pratique
 *  passée où MCS l'attendait sans que rien ne soit noté. */
export async function getPlayerAttendanceHistory(registrationId: string): Promise<HistoryAttendance[]> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [{ data, error }, { data: expected }] = await Promise.all([
    db().from("activity_player_attendance").select("*, activity:coach_activities(*)").eq("registration_id", registrationId).order("created_at", { ascending: false }),
    db().from("coach_activities").select("*").contains("mcs_expected", [registrationId]).lt("activity_date", today).limit(1000)
  ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as any[];
  const asAlign = (a: any) => (a ? { id: a.id, date: String(a.activity_date).slice(0, 10), mcsExpected: Array.isArray(a.mcs_expected) ? a.mcs_expected : null, mcsCancelled: !!a.mcs_cancelled } : null);
  const exp = ((expected ?? []) as any[]);
  const { keep, missing } = alignAttendance(
    registrationId,
    rows.map((r) => ({ activityId: r.activity_id, status: String(r.status), activity: asAlign(r.activity) })),
    exp.map((a) => asAlign(a)!),
    today
  );
  const byId = new Map(exp.map((a) => [a.id, a]));
  const added = missing.map((m) => ({
    id: `mcs:${m.id}`,
    activity_id: m.id,
    registration_id: registrationId,
    status: NO_ANSWER as HistoryAttendanceStatus,
    practice_rating: null,
    fatigue: null,
    created_at: `${m.date}T12:00:00.000Z`,
    activity: byId.get(m.id),
    noAnswer: true
  }));
  return [...keep.map((i) => rows[i]), ...added] as HistoryAttendance[];
}


/* ── Bulletin de progression — agrégat en lecture seule des données déjà
 *  enregistrées ci-dessus (présences, évaluations, objectifs). N'invente
 *  jamais rien : une moyenne n'est calculée que sur les critères réellement
 *  notés au moins une fois, aucun texte n'est généré automatiquement. ── */

export interface BulletinCriterionAverage {
  criterion: string;
  average: number;
  count: number;
}

export interface BulletinTrend {
  criterion: string;
  /** Moyenne des 3 premières évaluations de la saison et des 3 dernières (null s'il en manque). */
  start: number | null;
  recent: number | null;
}

export interface BulletinData {
  player: PlayerProfile;
  /** « unknown » : attendue dans MonClubSportif, sans réponse. */
  attendanceCounts: Record<HistoryAttendanceStatus, number>;
  /** Le bulletin en cours (mi-saison ou fin) : au moins 4 pratiques évaluées pour qu'il soit produit. */
  readiness: { ready: boolean; count: number; min: number; message: string | null; label: string };
  totalActivities: number;
  criteriaAverages: BulletinCriterionAverage[];
  /** Évolution des 3 échelles de l'évaluation rapide sur la saison. */
  trends: BulletinTrend[];
  /** Routine de fin : moyenne des notes de pratique et de la fatigue données par la joueuse (sur 10). */
  feedback: { count: number; rating: number | null; fatigue: number | null };
  evaluations: (PlayerEvaluation & { activity: CoachActivity; coach: { first_name: string; last_name: string } })[];
  objectives: PlayerObjective[];
  /** Les notes des éducateurs sont des notes de travail internes (elles peuvent parler d'autres enfants) :
   *  la version parent ne les contient pas. */
  showNotes: boolean;
}

export async function getBulletinData(registrationId: string, audience: "equipe" | "parent" = "equipe"): Promise<BulletinData | null> {
  const player = await getPlayerProfile(registrationId);
  if (!player) return null;

  const [attendance, evaluations, objectives, { data: reg }] = await Promise.all([
    getPlayerAttendanceHistory(registrationId),
    getPlayerEvaluations(registrationId),
    getPlayerObjectives(registrationId),
    db().from("registrations").select("season_id").eq("id", registrationId).maybeSingle()
  ]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const range = periodRange(reg?.season_id ?? null, currentPeriod(reg?.season_id ?? null, today), today);
  const evaluated = evaluatedPractices(
    evaluations.map((e: any) => ({ date: String(e.activity?.activity_date ?? "").slice(0, 10), activityId: e.activity_id ?? null, coachId: e.coach_id ?? null, ratings: e.ratings ?? {} })),
    range.from,
    range.to
  );

  const mcsPresence = await getBulletinPresence(registrationId, currentPeriod(reg?.season_id ?? null, today)).catch(() => null);
  const attendanceCounts: Record<HistoryAttendanceStatus, number> = { present: 0, absent: 0, injured: 0, late: 0, left_early: 0, unknown: 0 };
  for (const a of attendance) attendanceCounts[a.status] += 1;

  const sums = new Map<string, { sum: number; count: number }>();
  for (const ev of evaluations) {
    for (const [criterion, value] of Object.entries(ev.ratings)) {
      const s = sums.get(criterion) ?? { sum: 0, count: 0 };
      s.sum += value;
      s.count += 1;
      sums.set(criterion, s);
    }
  }
  const criteriaAverages: BulletinCriterionAverage[] = EVALUATION_CRITERIA.filter((c) => sums.has(c)).map((c) => {
    const s = sums.get(c)!;
    return { criterion: c, average: Math.round((s.sum / s.count) * 10) / 10, count: s.count };
  });

  const chronological = [...evaluations].sort((a, b) => String(a.activity?.activity_date).localeCompare(String(b.activity?.activity_date)));
  const avg = (vals: number[]) => (vals.length ? Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 10) / 10 : null);
  const trends: BulletinTrend[] = QUICK_CRITERIA.map((c) => {
    const vals = chronological.map((e) => Number(e.ratings?.[c])).filter((v) => v >= 1 && v <= 5);
    return { criterion: c, start: vals.length >= 4 ? avg(vals.slice(0, 3)) : null, recent: vals.length >= 4 ? avg(vals.slice(-3)) : null };
  }).filter((t) => t.start !== null);

  const ratings = attendance.map((a) => a.practice_rating).filter((v): v is number => v != null);
  const fatigues = attendance.map((a) => a.fatigue).filter((v): v is number => v != null);

  return {
    player,
    attendanceCounts,
    readiness: { ...bulletinReadiness(evaluated, mcsPresence?.present ?? attendanceCounts.present + attendanceCounts.late + attendanceCounts.left_early), label: range.label },
    totalActivities: attendance.length,
    criteriaAverages,
    trends,
    feedback: { count: Math.max(ratings.length, fatigues.length), rating: avg(ratings), fatigue: avg(fatigues) },
    evaluations: audience === "parent" ? evaluations.map((e) => ({ ...e, comment: null })) : evaluations,
    objectives,
    showNotes: audience !== "parent"
  };
}

/* ── Accès de l'éducateur ─────────────────────────────────────────────
 *  Dossier des joueuses (JP, 26 nov. 2026) : toute l'équipe active de l'Académie voit le dossier de chaque fille
 *  inscrite à l'Académie (comme « Pratiques du jour »), pas seulement celles de ses groupes. Les essais restent limités
 *  au jour d'une activité de l'éducateur. Jamais de prix, de paiement ni de coordonnées du parent. */

export async function coachCanSeePlayer(coachId: string, registrationId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(registrationId)) return false;
  const [activities, { data: reg }, { data: coach }] = await Promise.all([
    getCoachActivities(coachId),
    db().from("registrations").select("id, category_id, is_trial, trial_date, season_id, status").eq("id", registrationId).maybeSingle(),
    db().from("coaches").select("status").eq("id", coachId).maybeSingle()
  ]);
  if (!reg) return false;
  // Comptes de démo : les joueuses de la saison « demo » seulement, pour l'éducateur qui a une pratique de démo.
  if (reg.season_id === "demo") return activities.some((a) => isDemoActivity(a.activity));
  if (coach && coach.status !== "inactive" && !reg.is_trial && ["paid", "confirmed"].includes(reg.status)) return true;
  const categories = new Set(activities.map((a) => cleanCategory(a.activity.category)).filter(Boolean));
  if (reg.category_id && categories.has(reg.category_id)) return true;
  return Boolean(reg.is_trial && reg.trial_date && activities.some((a) => String(a.activity.activity_date).slice(0, 10) === String(reg.trial_date).slice(0, 10)));
}

/** Écrire dans le dossier (objectifs, routines, mot du bulletin) : les éducateurs qui ont des rapports à remplir
 *  (« Entraîneur principal ») ; les assistants lisent seulement (rien à remplir). */
export async function coachCanEditPlayer(coachId: string, registrationId: string): Promise<boolean> {
  const [{ data: coach }, canSee] = await Promise.all([db().from("coaches").select("role").eq("id", coachId).maybeSingle(), coachCanSeePlayer(coachId, registrationId)]);
  return canSee && hasReportHour(coach?.role);
}

/** Joueuse d'un objectif ou d'une routine, pour vérifier l'accès avant de le retirer. */
export async function registrationOfItem(table: "player_objectives" | "player_routines", id: string): Promise<string | null> {
  const { data } = await db().from(table).select("registration_id").eq("id", id).maybeSingle();
  return (data?.registration_id as string | undefined) ?? null;
}

/** L'activité de ce coach et ses joueuses attendues, ou null si l'activité ne lui appartient pas. */
export async function getCoachActivityWithRoster(coachId: string, activityId: string): Promise<(CoachActivityAccess & { roster: RosterPlayer[] }) | null> {
  const entry = await getCoachActivityAccess(coachId, activityId);
  if (!entry) return null;
  return { ...entry, roster: await getActivityRoster(entry.activity) };
}

/* ── Contrôle de qualité des notes ─────────────────────────────────── */

const playerName = (r: { player_first_name?: string | null; player_last_name?: string | null } | null | undefined) =>
  `${r?.player_first_name ?? ""} ${r?.player_last_name ?? ""}`.replace(/\s+/g, " ").trim() || "une joueuse";

/** Notes déjà écrites pour les autres joueuses de cette activité (tous les éducateurs). */
export async function getActivityNotes(activityId: string, exceptRegistrationId: string): Promise<{ playerName: string; note: string }[]> {
  const { data, error } = await db()
    .from("player_evaluations")
    .select("registration_id, comment, registration:registrations(player_first_name, player_last_name)")
    .eq("activity_id", activityId)
    .neq("registration_id", exceptRegistrationId)
    .not("comment", "is", null);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({ playerName: playerName(r.registration), note: cleanNote(r.comment) }));
}

/** Notes écrites par ce même éducateur dans ses autres séances des 6 derniers mois. */
export async function getCoachPreviousNotes(coachId: string, exceptActivityId: string): Promise<{ playerName: string; note: string; date: string }[]> {
  const since = new Date(Date.now() - 183 * 86400000).toISOString();
  const { data, error } = await db()
    .from("player_evaluations")
    .select("comment, activity_id, activity:coach_activities(activity_date), registration:registrations(player_first_name, player_last_name)")
    .eq("coach_id", coachId)
    .neq("activity_id", exceptActivityId)
    .not("comment", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({ playerName: playerName(r.registration), note: cleanNote(r.comment), date: String(r.activity?.activity_date ?? "").slice(0, 10) }));
}

/* ── Rapports des activités (présences + évaluations), en lot ───────── */

export interface ReportActivity {
  id: string;
  activity_date: string;
  start_time: string;
  category: string | null;
  activity_type: string;
  organization?: string | null;
  title?: string | null;
}

/** Rapport de chaque activité soumise à la règle (pratiques depuis REPORT_RULE_START). Les autres n'y sont pas. */
export async function getActivityReports(activities: ReportActivity[]): Promise<Map<string, ReportStatus>> {
  const concerned = activities.filter((a) => String(a.activity_date).slice(0, 10) >= REPORT_RULE_START && REPORT_REQUIRED_TYPES.includes(a.activity_type) && !a.organization && !/gar[cç]on/i.test(`${a.title ?? ""} ${a.category ?? ""}`));
  const out = new Map<string, ReportStatus>();
  if (!concerned.length) return out;
  // Pratiques où JP a dit qu'aucun rapport n'est possible : rien d'exigé (pas d'heure retenue, pas de relance).
  const { data: waivedRows } = await db().from("coach_activities").select("id").in("id", concerned.map((a) => a.id)).not("report_waived_at", "is", null);
  const waived = new Set(((waivedRows ?? []) as { id: string }[]).map((r) => r.id));
  for (let i = concerned.length - 1; i >= 0; i--) if (waived.has(concerned[i].id)) concerned.splice(i, 1);
  if (!concerned.length) return out;
  const ids = concerned.map((a) => a.id);
  const [{ slots, regs }, { data: att, error: e1 }, { data: evals, error: e2 }, { data: debriefs }] = await Promise.all([
    loadRosterSources(),
    db().from("activity_player_attendance").select("activity_id, registration_id, status, practice_rating, fatigue").in("activity_id", ids),
    db().from("player_evaluations").select("activity_id, registration_id, ratings, comment").in("activity_id", ids),
    db().from("practice_debriefs").select("activity_id, coach_id, went_well, to_improve").in("activity_id", ids)
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2).message);
  // « Exercices prévus : faits ? » (compte à partir du 26 nov. 2026).
  const planned = await getPlannedSummaries(ids).catch(() => new Map<string, { total: number; answered: number }>());
  const skipped = await skippedActivityIds(ids, true);
  const present = await presentGirlsByActivity(ids.filter((id) => String(concerned.find((a) => a.id === id)?.activity_date).slice(0, 10) >= ROSTER_PRESENT_FROM), (att ?? []) as any[]).catch(() => new Map<string, Set<string>>());
  for (const a of concerned) {
    const roster = withPresentGirls(a, rosterForActivity(a, slots, regs), regs, present.get(a.id) ?? []);
    out.set(
      a.id,
      computeReport({
        activity: a,
        roster: roster.map((p) => ({ registrationId: p.registrationId, name: `${p.firstName} ${p.lastName}`.trim() })),
        attendance: ((att ?? []) as any[]).filter((r) => r.activity_id === a.id),
        evaluations: ((evals ?? []) as any[]).filter((r) => r.activity_id === a.id),
        debriefs: ((debriefs ?? []) as any[]).filter((r) => r.activity_id === a.id).map((r) => ({ coachId: r.coach_id, wentWell: r.went_well, toImprove: r.to_improve })),
        planned: planned.get(a.id),
        surveySkipped: skipped.has(a.id)
      })
    );
  }
  return out;
}

/** Relance de présence envoyée (une seule par assignation). */
export async function markPresenceReminded(assignmentIds: string[]): Promise<void> {
  if (!assignmentIds.length) return;
  const { error } = await db().from("coach_assignments").update({ reminder_sent_at: new Date().toISOString() }).in("id", assignmentIds);
  if (error) throw new Error(error.message);
}

/* ── Routine de fin : appréciation des joueuses par semaine ─────────── */

export async function getFeedbackWeeks(sinceISO?: string): Promise<FeedbackWeek[]> {
  let q = db()
    .from("activity_player_attendance")
    .select("practice_rating, fatigue, status, activity:coach_activities(activity_date)")
    .or("practice_rating.not.is.null,fatigue.not.is.null");
  if (sinceISO) q = q.gte("feedback_at", sinceISO);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return feedbackByWeek(
    ((data ?? []) as any[])
      .filter((r) => PARTICIPATED.includes(r.status) && r.activity?.activity_date)
      .map((r) => ({ date: String(r.activity.activity_date).slice(0, 10), practice_rating: r.practice_rating, fatigue: r.fatigue }))
  );
}

/* ── Briefing de 5 minutes avant la séance (P1.4.01) ─────────────────
 *  Les fiches joueuses à connaître avant de commencer : filles à suivre (attitude, fatigue, baisse),
 *  objectifs individuels, essais du jour, absentes la dernière fois. */

export interface BriefingPlayer {
  registrationId: string;
  name: string;
  isTrial: boolean;
  objectives: string[];
  watch: string[];
  absentLastTime: boolean;
  /** Gestes difficiles notés à sa dernière pratique. */
  gestures?: string[];
  /** Fiche joueuse remplie par le parent (P4.1.03) : « aime … · stressée par … », et la santé à part. */
  sheet?: string | null;
  health?: string | null;
}

export async function getBriefing(activity: { id: string; activity_date: string }, roster: RosterPlayer[]): Promise<BriefingPlayer[]> {
  const ids = roster.map((p) => p.registrationId);
  if (!ids.length) return [];
  const date = String(activity.activity_date).slice(0, 10);
  const [{ data: objectives }, { data: evals }, { data: att }, sheets] = await Promise.all([
    db().from("player_objectives").select("registration_id, objective").in("registration_id", ids).eq("active", true),
    db().from("player_evaluations").select("activity_id, registration_id, ratings, gestures, gesture_scores, activity:coach_activities(activity_date)").in("registration_id", ids).then(async (r: any) => ({ ...r, data: r.data ? await stripSkippedGestures(r.data) : r.data })),
    db().from("activity_player_attendance").select("registration_id, status, practice_rating, fatigue, activity_id, activity:coach_activities(activity_date)").in("registration_id", ids),
    getSheetsForRegistrations(ids).catch(() => new Map<string, SheetAnswers>())
  ]);
  const before = (r: any) => {
    const d = String(r.activity?.activity_date ?? "").slice(0, 10);
    return d && d < date ? d : null;
  };
  return roster
    .map((p) => {
      const ev = ((evals ?? []) as any[]).filter((e) => e.registration_id === p.registrationId && before(e)).sort((a, b) => before(a)!.localeCompare(before(b)!));
      const at = ((att ?? []) as any[]).filter((a) => a.registration_id === p.registrationId && before(a) && a.activity_id !== activity.id).sort((a, b) => before(a)!.localeCompare(before(b)!));
      const fiche = briefingLines(sheets.get(p.registrationId));
      return {
        registrationId: p.registrationId,
        name: `${p.firstName} ${p.lastName}`.trim(),
        sheet: fiche.sheet,
        health: fiche.health,
        isTrial: p.isTrial,
        objectives: ((objectives ?? []) as any[]).filter((o) => o.registration_id === p.registrationId).map((o) => String(o.objective)),
        watch: watchReasons({
          evaluations: ev.map((e) => ({ date: before(e)!, ratings: e.ratings })),
          feedback: at.filter((a) => a.practice_rating != null || a.fatigue != null).map((a) => ({ date: before(a)!, practice_rating: a.practice_rating, fatigue: a.fatigue }))
        }),
        absentLastTime: at.length > 0 && at[at.length - 1].status === "absent",
        gestures: (() => {
          const last = ev.length ? before(ev[ev.length - 1]) : null;
          return [...new Set(ev.filter((e) => before(e) === last).flatMap((e) => (Array.isArray(e.gestures) ? (e.gestures as string[]) : [])))];
        })()
      };
    })
    .filter((p) => p.isTrial || p.objectives.length || p.watch.length || p.absentLastTime || p.gestures.length || p.sheet || p.health)
    // Les essais d'abord (à accueillir, souvent avec leur fiche), puis les filles à suivre.
    .sort((a, b) => Number(b.isTrial) - Number(a.isTrial) || b.watch.length - a.watch.length || a.name.localeCompare(b.name, "fr"));
}

export async function setSurpriseMoment(activityId: string, text: string | null): Promise<void> {
  const { error } = await db().from("coach_activities").update({ surprise_moment: text?.trim().slice(0, 1000) || null, updated_at: new Date().toISOString() }).eq("id", activityId);
  if (error) throw new Error(error.message);
}

/* ── Prise de connaissance de la pratique (étape « Avant ») ──────── */

/** Ce que l'éducateur doit voir pour une activité : les diapos « Pratique » déposées et chaque exercice du plan. */
export async function getPracticeReadItems(activityIds: string[]): Promise<Map<string, ReadItem[]>> {
  const out = new Map<string, ReadItem[]>();
  if (!activityIds.length) return out;
  const [{ data: docs }, { data: blocks }] = await Promise.all([
    db().from("documents").select("id, entity_id, file_name, uploaded_at").eq("entity_type", "coach_activity").eq("category", "Pratique").in("entity_id", activityIds).order("uploaded_at"),
    db().from("activity_session_blocks").select("id, activity_id, block_order, block_type, custom_title, exercise_id").in("activity_id", activityIds).order("block_order")
  ]);
  const exerciseIds = [...new Set(((blocks ?? []) as any[]).map((b) => b.exercise_id).filter(Boolean))];
  const { data: exercises } = exerciseIds.length ? await db().from("exercises").select("id, title").in("id", exerciseIds) : { data: [] };
  const title = new Map(((exercises ?? []) as any[]).map((e) => [e.id, String(e.title)]));
  for (const id of activityIds) {
    out.set(
      id,
      practiceReadItems({
        decks: ((docs ?? []) as any[]).filter((d) => d.entity_id === id).map((d) => ({ id: d.id, fileName: String(d.file_name) })),
        blocks: ((blocks ?? []) as any[]).filter((b) => b.activity_id === id).map((b) => ({ id: b.id, title: b.custom_title || title.get(b.exercise_id) || b.block_type }))
      })
    );
  }
  return out;
}

/** Note qu'un élément (diapos ou exercice) a été vu par l'éducateur de cette assignation. */
export async function markPracticeSeen(assignmentId: string, key: string): Promise<string[]> {
  const { data, error } = await db().from("coach_assignments").select("practice_read_items").eq("id", assignmentId).single();
  if (error) throw new Error(error.message);
  const next = addSeen(data?.practice_read_items, key);
  const { error: e2 } = await db().from("coach_assignments").update({ practice_read_items: next, updated_at: new Date().toISOString() }).eq("id", assignmentId);
  if (e2) throw new Error(e2.message);
  return next;
}

/** « J'ai pris connaissance de la pratique » : seulement une fois les diapos et chaque exercice vus. */
export async function confirmPracticeRead(assignmentId: string, activityId: string): Promise<string> {
  const [items, { data, error }] = await Promise.all([
    getPracticeReadItems([activityId]).then((m) => m.get(activityId) ?? []),
    db().from("coach_assignments").select("practice_read_items, practice_read_at").eq("id", assignmentId).single()
  ]);
  if (error) throw new Error(error.message);
  if (data?.practice_read_at) return data.practice_read_at as string;
  const status = practiceReadStatus(items, (data?.practice_read_items ?? []) as string[], null);
  if (!status.hasContent) throw new Error("La pratique n'est pas encore déposée : rien à confirmer pour l'instant.");
  if (!status.canConfirm) throw new Error(`Il reste à voir : ${status.missing.map((m) => m.label).join(", ")}.`);
  const now = new Date().toISOString();
  const { error: e2 } = await db().from("coach_assignments").update({ practice_read_at: now, updated_at: now }).eq("id", assignmentId);
  if (e2) throw new Error(e2.message);
  return now;
}

export interface PracticeReadRow {
  activityId: string;
  coachId: string;
  coachName: string;
  status: ReadStatus;
  readAt: string | null;
  label: string;
  /** « present » (prévu ou venu) ou « absent » (absent dans MonClubSportif : pas payé). */
  attendance: string;
}

/** Pour JP : qui a pris connaissance de quelle pratique (éducateurs assignés, présence non annulée). */
export async function getPracticeReads(activityIds: string[]): Promise<PracticeReadRow[]> {
  if (!activityIds.length) return [];
  const [items, { data, error }] = await Promise.all([
    getPracticeReadItems(activityIds),
    db().from("coach_assignments").select("activity_id, coach_id, status, practice_read_items, practice_read_at, coach:coaches(first_name, last_name)").in("activity_id", activityIds)
  ]);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[])
    .filter((a) => a.status !== "cancelled" && a.status !== "replaced")
    .map((a) => {
      const status = practiceReadStatus(items.get(a.activity_id) ?? [], (a.practice_read_items ?? []) as string[], a.practice_read_at);
      return {
        activityId: a.activity_id,
        coachId: a.coach_id,
        coachName: `${a.coach?.first_name ?? ""} ${a.coach?.last_name ?? ""}`.trim() || "Éducateur",
        status,
        readAt: a.practice_read_at ?? null,
        label: readLabel(status, a.practice_read_at ?? null),
        attendance: String(a.status ?? "present")
      };
    });
}

import { CoachDashboard, type DashboardActivity, type ToComplete } from "@/components/coach-dashboard";
import { getPartyBoard } from "@/lib/birthday-party-repo";
import { canSpend } from "@/lib/attentions";
import { getAttentionBudget } from "@/lib/attentions-repo";
import { requireCoach } from "@/lib/coach-auth";
import { getMatchesToEvaluate } from "@/lib/match-game-repo";
import { cleanCategory, getActivityReports, getCoachActivities, getPracticeReadItems, getTeamPracticesOn, loadRosterSources, rosterForActivity } from "@/lib/coach-portal-repo";
import { practiceReadStatus } from "@/lib/practice-read";
import { hasReportHour, hasStarted, REPORT_RULE_START, reportMissing } from "@/lib/coach-report";
import { listObservations } from "@/lib/coach-observations-repo";
import { getCoach } from "@/lib/coaches-repo";
import { getSeasonThemes, mondayOfWeek, themeFor } from "@/lib/season-themes-repo";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Mes pratiques — Espace Technique" };
export const dynamic = "force-dynamic";

export default async function CoachDashboardPage() {
  const coachId = await requireCoach();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

  const [coach, allActivities, sources, themes, observations] = await Promise.all([
    getCoach(coachId),
    getCoachActivities(coachId),
    loadRosterSources(),
    getSeasonThemes(SEASON_DB_ID).catch(() => []),
    listObservations({ coachId, sharedOnly: true }).catch(() => [])
  ]);
  const activities = allActivities.filter((a) => a.assignment.status !== "cancelled" && a.assignment.status !== "replaced");
  const ids = activities.map((a) => a.activity.id);
  const { data: blocks } = ids.length
    ? await (getSupabaseAdminClient() as any).from("activity_session_blocks").select("activity_id, duration_minutes").in("activity_id", ids)
    : { data: [] };
  const readItems = await getPracticeReadItems(activities.filter((a) => a.activity.activity_type !== "Match").map((a) => a.activity.id)).catch(() => new Map());
  const readOf = (a: (typeof activities)[number]) => {
    const items = readItems.get(a.activity.id) ?? [];
    if (!items.length) return null;
    return practiceReadStatus(items, (a.assignment.practice_read_items ?? []) as string[], a.assignment.practice_read_at ?? null).confirmed ? ("lue" as const) : ("a-lire" as const);
  };
  const themeOf = (date: string, category: string | null) => themeFor(themes.find((t) => String(t.week_start_date).slice(0, 10) === mondayOfWeek(new Date(`${date}T12:00:00`))), cleanCategory(category));

  const view: DashboardActivity[] = activities.map((a) => {
    const date = String(a.activity.activity_date).slice(0, 10);
    const roster = rosterForActivity(a.activity, sources.slots, sources.regs);
    const own = ((blocks ?? []) as any[]).filter((b) => b.activity_id === a.activity.id);
    return {
      id: a.activity.id,
      date,
      startTime: String(a.activity.start_time).slice(0, 5),
      endTime: String(a.activity.end_time).slice(0, 5),
      location: a.activity.location,
      category: a.activity.category,
      activityType: a.activity.activity_type,
      title: a.activity.title,
      otherCoaches: a.otherCoaches.map((c) => c.first_name),
      expectedCount: roster.filter((p) => !p.isTrial).length,
      trialCount: roster.filter((p) => p.isTrial).length,
      blocks: own.length,
      minutes: own.reduce((s, b) => s + (b.duration_minutes ?? 0), 0),
      theme: themeOf(date, a.activity.category),
      read: readOf(a)
    };
  });

  // À compléter : activités commencées dont ma présence ou le rapport manque (les heures attendent).
  const started = activities.filter((a) => {
    const date = String(a.activity.activity_date).slice(0, 10);
    return date >= REPORT_RULE_START && hasStarted(date, String(a.activity.start_time).slice(0, 5));
  });
  const reports = await getActivityReports(started.map((a) => a.activity)).catch(() => new Map());
  const toComplete: ToComplete[] = started
    .map((a) => {
      const report = reports.get(a.activity.id);
      const missing: string[] = [];
      // Les assistants n'ont pas de rapport à remplir (même règle que la page de la pratique) : seulement leur présence.
      if (hasReportHour(coach?.role)) missing.push(...reportMissing(report, a.assignment.coach_id));
      if (!a.assignment.confirmed) missing.push("confirmer ta présence");
      return { activity: view.find((v) => v.id === a.activity.id)!, missing };
    })
    .filter((x) => x.missing.length > 0)
    .sort((x, y) => `${x.activity.date} ${x.activity.startTime}`.localeCompare(`${y.activity.date} ${y.activity.startTime}`));

  // Pratiques du jour : toute l'équipe voit les pratiques de l'Académie d'aujourd'hui, assignée ou non.
  const teamActs = await getTeamPracticesOn(today).catch(() => []);
  const { data: teamBlocks } = teamActs.length
    ? await (getSupabaseAdminClient() as any).from("activity_session_blocks").select("activity_id").in("activity_id", teamActs.map((a) => a.id))
    : { data: [] };
  const teamToday = teamActs.map((a) => ({
    id: a.id,
    startTime: String(a.start_time).slice(0, 5),
    endTime: String(a.end_time).slice(0, 5),
    title: a.title || (a.category ? `${a.activity_type} ${a.category}` : a.activity_type),
    location: a.location,
    mine: ids.includes(a.id),
    blocks: ((teamBlocks ?? []) as any[]).filter((b) => b.activity_id === a.id).length,
    theme: themeOf(today, a.category)
  }));

  // La fête de quelqu'un d'autre se prépare ; la sienne reste une surprise.
  const [matchesToEvaluate, parties] = await Promise.all([getMatchesToEvaluate(coachId, today).catch(() => []), getPartyBoard({ today, horizon: 10, excludeCoachId: coachId }).catch(() => null)]);
  const attentions = await getAttentionBudget().then((b) => canSpend(b, coachId), () => false);

  return (
    <CoachDashboard
      teamToday={teamToday}
      matchesToEvaluate={matchesToEvaluate}
      parties={parties?.people ?? []}
      attentions={attentions}
      coachId={coachId}
      coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"}
      today={view.filter((a) => a.date === today).sort((a, b) => a.startTime.localeCompare(b.startTime))}
      upcoming={view.filter((a) => a.date > today).sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))}
      toComplete={toComplete}
      reportsRequired={hasReportHour(coach?.role)}
      lastFeedback={
        observations[0]
          ? { date: observations[0].observed_on, total: observations[0].total, strengths: observations[0].strengths, toImprove: observations[0].to_improve, nextFocus: observations[0].next_focus, videoUrl: observations[0].video_url }
          : null
      }
    />
  );
}

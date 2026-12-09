import { notFound } from "next/navigation";

import { AdminCoachActiviteDetail } from "@/components/admin-coach-activite-detail";
import { PracticeChange } from "@/components/practice-change";
import { getPracticeChangeInfo } from "@/lib/practice-replace-repo";
import { PlannedExercisesCard } from "@/components/planned-exercises-card";
import { GroupTalkList } from "@/components/group-talk-report";
import { getTalksForActivity } from "@/lib/group-talk-repo";
import { PracticeTournament } from "@/components/practice-tournament";
import { getPlannedExercises } from "@/lib/planned-exercises-repo";
import { requireAdmin } from "@/lib/admin-auth";
import { allInOneHref } from "@/lib/admin-my-practices";
import { getPracticeReads } from "@/lib/coach-portal-repo";
import { getDocumentsForEntity } from "@/lib/documents-repo";
import { getActivity, getActivityAssignments, getAllCoachTypeRates, getCoaches } from "@/lib/coaches-repo";
import { getExercisesForPlanning } from "@/lib/exercises-repo";
import { getDebriefs } from "@/lib/practice-debriefs-repo";
import { getConvocations, getLineup, getMatchDetails, getMatchEvaluations, getMatchRoster, getPlaytimeSegments } from "@/lib/match-repo";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getBlocksForActivity } from "@/lib/session-plan-repo";

export const metadata = { title: "Activité — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function AdminCoachActiviteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const showPay = role === "admin";
  const { id } = await params;

  const activity = await getActivity(id);
  if (!activity) notFound();

  const isMatch = activity.activity_type === "Match";

  const [assignments, coaches, typeRates, blocks, exercises, matchRoster, matchDetails, matchConvocations, matchLineup, matchPlaytime, matchEvaluations] = await Promise.all([
    getActivityAssignments(id),
    getCoaches(),
    getAllCoachTypeRates(),
    getBlocksForActivity(id),
    // Banque Valkyria : approuvés d'abord, sans les exercices qui ne peuvent pas aller dans cette séance
    getBlocksForActivity(id).then((b) => getExercisesForPlanning(activity.activity_date, b.map((x) => x.exercise_id))),
    isMatch ? getMatchRoster(SEASON_DB_ID, activity.category, activity.activity_date) : Promise.resolve([]),
    isMatch ? getMatchDetails(id) : Promise.resolve(null),
    isMatch ? getConvocations(id) : Promise.resolve([]),
    isMatch ? getLineup(id) : Promise.resolve([]),
    isMatch ? getPlaytimeSegments(id) : Promise.resolve([]),
    isMatch ? getMatchEvaluations(id) : Promise.resolve([])
  ]);

  const reads = isMatch ? [] : await getPracticeReads([id]).catch(() => []);
  const decks = ((await getDocumentsForEntity("coach_activity", id).catch(() => [])) as any[]).filter((d) => d.category === "Pratique").map((d) => ({ id: d.id as string, fileName: d.file_name as string }));
  const debriefs = isMatch ? [] : await getDebriefs([id]).catch(() => []);
  // Changer la pratique (JP, 30 nov. 2026) : pratiques de l'Académie seulement, passées comme à venir.
  const change = !isMatch && !(activity as any).organization && ["Pratique", "Camp"].includes(String(activity.activity_type)) ? await getPracticeChangeInfo(id, String(activity.activity_date).slice(0, 10)).catch(() => null) : null;
  const planned = isMatch ? null : await getPlannedExercises(id).catch(() => null);
  const talks = isMatch ? [] : await getTalksForActivity(id).catch(() => []);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const practiceReads = Object.fromEntries(reads.map((r) => [r.coachId, { label: r.label, confirmed: r.status.confirmed }]));

  return (
    <>
    {!isMatch ? (
      <div className="admin-content" style={{ paddingBottom: 0 }}>
        <div className="admin-stat-card" style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <p style={{ margin: 0, color: "var(--adm-text)" }}>Tu étais coach à cette pratique ? Regarde-la, évalue les filles et remplis ton rapport (sondage, retour 2 + 2) sur un seul écran de l&apos;espace coach.</p>
          <a href={allInOneHref(id)} className="admin-btn-primary" style={{ textDecoration: "none" }}>Regarder, évaluer et faire mon rapport</a>
        </div>
        {change ? (
          <div style={{ marginTop: 12 }}>
            <PracticeChange key={change.docs.map((d) => d.id).join()} activityId={id} info={change} />
          </div>
        ) : null}
        {planned?.blocks.length ? (
          <div style={{ marginTop: 12 }}>
            {/* « Exercices prévus : faits ? » : la réponse des éducateurs (ball mastery compris), modifiable par JP, aussi pour les pratiques passées. */}
            <PlannedExercisesCard
              activityId={id}
              initial={planned}
              className="admin-stat-card"
              buttonClassName="admin-btn-ghost"
              statusUrl={`/api/admin/coaching/exercices-prevus?activite=${id}`}
              saveUrl="/api/admin/coaching/exercices-prevus"
              saveBody={{ activityId: id }}
              canAnswer={String(activity.activity_date).slice(0, 10) <= today}
            />
          </div>
        ) : null}
      </div>
    ) : null}
    {!isMatch && ["Pratique", "Camp"].includes(String(activity.activity_type)) ? (
      <div className="admin-content" style={{ paddingBottom: 0 }}>
        {/* Tournoi de fin de pratique (JP, 26 nov. 2026) : le même que sur la borne et dans le portail. */}
        <PracticeTournament endpoint={`/api/admin/coaching/tournoi/${id}`} />
      </div>
    ) : null}
    <AdminCoachActiviteDetail
      practiceReads={practiceReads}
      decks={decks}
      activity={activity}
      showPay={showPay}
      // La gérante ne reçoit jamais les taux ni la paie (même cachés à l'écran, ils ne partent pas au navigateur).
      initialAssignments={showPay ? assignments : assignments.map((a: any) => ({ ...a, hourly_rate_cents: null, paid: false, paid_on: null, payment_method: null, payment_reference: null, payment_notes: null, coach: { ...a.coach, default_hourly_rate_cents: 0 } }))}
      coaches={showPay ? coaches : coaches.map((c: any) => ({ ...c, default_hourly_rate_cents: 0 }))}
      typeRates={showPay ? typeRates : []}
      initialBlocks={blocks}
      exercises={exercises}
      matchRoster={matchRoster}
      initialMatchDetails={matchDetails}
      initialMatchConvocations={matchConvocations}
      initialMatchLineup={matchLineup}
      initialMatchPlaytime={matchPlaytime}
      initialMatchEvaluations={matchEvaluations}
    />
    {talks.length ? (
      <div className="admin-content" style={{ paddingTop: 0 }}>
        {/* Causerie de groupe enregistrée sur la borne (JP, 29 nov. 2026) : le rapport, et « Retenir » une suite. */}
        <GroupTalkList talks={talks} admin />
      </div>
    ) : null}
    {debriefs.length ? (
      <div className="admin-content" style={{ paddingTop: 0 }}>
        <section className="admin-section">
          <p className="admin-section-title">Retour des éducateurs sur la pratique</p>
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {debriefs.map((d) => (
              <div key={d.id} className="admin-stat-card" style={{ display: "grid", gap: "0.35rem" }}>
                <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>{d.coachName}</p>
                {d.wentWell ? <p style={{ margin: 0, color: "var(--adm-text-2)" }}><strong style={{ color: "var(--adm-good)" }}>Bien fait :</strong> {d.wentWell}</p> : null}
                {d.toImprove ? <p style={{ margin: 0, color: "var(--adm-text-2)" }}><strong style={{ color: "var(--adm-warn)" }}>Moins bien :</strong> {d.toImprove}</p> : null}
                {d.nextTime ? <p style={{ margin: 0, color: "var(--adm-text-2)" }}><strong style={{ color: "var(--adm-info)" }}>On change :</strong> {d.nextTime}</p> : null}
              </div>
            ))}
          </div>
        </section>
      </div>
    ) : null}
    </>
  );
}

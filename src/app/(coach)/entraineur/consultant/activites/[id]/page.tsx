import { MatchBubbles } from "@/components/match-bubbles";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsultantActivityReview, ConsultantDecks, ConsultantPlayerReviews, type ReviewPlayer } from "@/components/consultant-review";
import { JournalView } from "@/components/consultant-journal";
import { ConsultantShell, frDay, frTime, todayMontreal } from "@/components/consultant-shell";
import { ExerciseDiagramView } from "@/components/exercise-diagram";
import { GroupTalkList } from "@/components/group-talk-report";
import { GameSummaryTable } from "@/components/kiosk-match";
import { MatchEvaluationSheet, type SheetPlayer } from "@/components/match-evaluation-sheet";
import { MatchPlayer } from "@/components/match-player";
import { LessonsView } from "@/components/match-results-admin";
import { SurveyBlockDetail } from "@/components/survey-results";
import { requireConsultant } from "@/lib/coach-auth";
import { cleanCategory, getActivityAttendance, getActivityRoster } from "@/lib/coach-portal-repo";
import { QUICK_CRITERIA } from "@/lib/coach-report";
import { getConsultantActivity, getReviews, type ConsultantActivity } from "@/lib/consultant-repo";
import { getDocumentsForEntity } from "@/lib/documents-repo";
import { getExercisesForPlanning } from "@/lib/exercises-repo";
import { getTalksForActivity } from "@/lib/group-talk-repo";
import { cleanCriteria } from "@/lib/match-evaluation";
import { EVAL_CODE } from "@/lib/match-game";
import { getGameSummary, matchVideosFor } from "@/lib/match-game-repo";
import { getConvocations, getLineup, getMatchRoster, getRosterPlayersByIds } from "@/lib/match-repo";
import { getMatchSheet } from "@/lib/match-results";
import { evalLabel, hasScore, minutesLabel } from "@/lib/match-results-core";
import { videosForActivity } from "@/lib/match-videos";
import { getPlannedExercises } from "@/lib/planned-exercises-repo";
import { getDebriefs } from "@/lib/practice-debriefs-repo";
import { planBlocks } from "@/lib/practice-plan-view";
import { getSurveyBlock } from "@/lib/practice-survey-results-repo";
import { getPracticeReports } from "@/lib/player-reports-repo";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getThemeForDate, themeFor } from "@/lib/season-themes-repo";
import { getBlocksForActivity } from "@/lib/session-plan-repo";

export const metadata = { title: "Activité — Espace consultant" };
export const dynamic = "force-dynamic";

const num = { textAlign: "right" as const };
const n1 = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("fr-CA", { maximumFractionDigits: 1 }));

/** Une pratique ou un match, au complet et en lecture seule, peu importe la date ; puis l'analyse du consultant. */
export default async function ConsultantActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await requireConsultant();
  const { id } = await params;
  const a = await getConsultantActivity(id);
  if (!a) notFound();
  return (
    <ConsultantShell
      coachId={coachId}
      eyebrow={<><Link href={`/entraineur/consultant/calendrier?mois=${a.date.slice(0, 7)}`}>Calendrier</Link> · {frDay(a.date)}, {frTime(a.start)} à {frTime(a.end)}{a.location ? ` · ${a.location.split(/\s[–-]\s/)[0]}` : ""}</>}
      title={a.title}
    >
      {a.isMatch ? <MatchBody a={a} coachId={coachId} /> : <PracticeBody a={a} coachId={coachId} />}
    </ConsultantShell>
  );
}

function Videos({ videos }: { videos: { id: string; title: string }[] }) {
  if (!videos.length) return (
    <section className="mda-card" id="video">
      <h2 className="mda-h2" style={{ margin: 0 }}>Vidéo</h2>
      <p className="mda-sub" style={{ margin: "4px 0 0" }}>Pas de vidéo.</p>
    </section>
  );
  return (
    <section className="mda-card" id="video" style={{ display: "grid", gap: 10, scrollMarginTop: 80 }}>
      <h2 className="mda-h2" style={{ margin: 0 }}>Vidéo</h2>
      {videos.map((v) => <MatchPlayer key={v.id} id={v.id} endpoint={`/api/coach/videos/${v.id}`} label={`Regarder ${v.title}`} />)}
    </section>
  );
}

async function PracticeBody({ a, coachId }: { a: ConsultantActivity; coachId: string }) {
  const id = a.id;
  const blocks = await getBlocksForActivity(id);
  const [exercises, theme, roster, attendance, decks, videos, planned, reports, debriefs, talks, survey, reviews] = await Promise.all([
    getExercisesForPlanning(a.date, blocks.map((b) => b.exercise_id)),
    getThemeForDate(SEASON_DB_ID, new Date(`${a.date}T12:00:00`)).catch(() => null),
    getActivityRoster(a.raw).catch(() => []),
    getActivityAttendance(id).catch(() => []),
    getDocumentsForEntity("coach_activity", id).catch(() => []),
    videosForActivity(id).catch(() => []),
    getPlannedExercises(id).catch(() => null),
    getPracticeReports(id).catch(() => []),
    getDebriefs([id]).catch(() => []),
    getTalksForActivity(id).catch(() => []),
    getSurveyBlock(id).catch(() => ({ block: null, results: null })),
    getReviews(id, coachId)
  ]);
  const today = todayMontreal();
  const plan = planBlocks(blocks, exercises as unknown as Record<string, unknown>[], a.start, Math.max(roster.length, 1));
  const answer = new Map((planned?.blocks ?? []).map((b) => [b.id, b.answer]));
  const themeText = theme ? themeFor(theme, cleanCategory(a.category)) ?? theme.theme : null;
  const pdfs = (decks as any[]).filter((d) => d.category === "Pratique").map((d) => ({ id: d.id as string, fileName: d.file_name as string }));
  const status = new Map(attendance.map((x) => [x.registration_id, x.status]));
  const here = roster.filter((p) => ["present", "late", "left_early"].includes(String(status.get(p.registrationId))));
  const extraIds = attendance.filter((x) => ["present", "late", "left_early"].includes(x.status) && !roster.some((p) => p.registrationId === x.registration_id)).map((x) => x.registration_id);
  const extras = await getRosterPlayersByIds(extraIds).catch(() => []);
  const girls: ReviewPlayer[] = [...(here.length ? here : roster), ...extras].map((p) => ({ registrationId: p.registrationId, name: `${p.firstName} ${p.lastName}`.trim(), photoUrl: p.photoUrl, review: reviews.find((r) => r.registrationId === p.registrationId) ?? null })).sort((x, y) => x.name.localeCompare(y.name, "fr"));
  return (
    <>
      {themeText ? <section className="mda-card"><p className="mda-label" style={{ margin: 0 }}>Thème</p><p className="mda-h2" style={{ margin: "4px 0 0" }}>{themeText}</p></section> : null}
      <ConsultantDecks decks={pdfs} />
      {plan.length ? (
        <section className="mda-card" style={{ display: "grid", gap: 16 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>Le plan, bloc par bloc</h2>
          {plan.map((b, i) => (
            <details key={b.id} style={{ borderTop: "1px solid var(--adm-line)", paddingTop: 10 }}>
              <summary style={{ cursor: "pointer" }}>
                <strong style={{ color: "var(--adm-text)" }}>{i + 1}. {b.title}</strong>
                <span className="mda-muted"> · {b.type} · {b.minutes} min{answer.get(b.id) === "oui" ? " · fait" : answer.get(b.id) === "non" ? " · pas fait" : ""}</span>
              </summary>
              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                {b.rows.map((r) => <p key={r.label} style={{ margin: 0, whiteSpace: "pre-line" }}><strong>{r.label} :</strong> {r.value}</p>)}
                {b.diagram ? <div style={{ maxWidth: 420 }}><ExerciseDiagramView diagram={b.diagram as never} /></div> : null}
              </div>
            </details>
          ))}
        </section>
      ) : pdfs.length ? null : (
        <div className="mda-card"><p style={{ margin: 0 }}>{a.date < today ? "Aucun plan déposé pour cette pratique." : "Le plan de cette pratique n'est pas encore prêt."}</p></div>
      )}
      <Videos videos={videos} />
      {attendance.length ? <section className="mda-card"><h2 className="mda-h2" style={{ margin: 0 }}>Présences</h2><p style={{ margin: "4px 0 0" }}>{attendance.filter((x) => ["present", "late", "left_early"].includes(x.status)).length} présentes, {attendance.filter((x) => x.status === "absent").length} absentes{attendance.some((x) => x.status === "injured") ? `, ${attendance.filter((x) => x.status === "injured").length} blessée(s)` : ""}.</p></section> : null}
      {survey.block && survey.results ? <SurveyBlockDetail block={survey.block} coachNames={survey.results.coachNames} girlNames={survey.results.girlNames} viewerId={coachId} /> : null}
      {reports.length ? (
        <section className="mda-card-flush">
          <div className="mda-card-head"><h2 className="mda-h2">Les évaluations des éducateurs</h2></div>
          <div className="admin-table-wrap" style={{ margin: 0, border: 0 }}>
            <table className="admin-table">
              <thead><tr><th>Joueuse</th><th>Éducateur</th>{QUICK_CRITERIA.map((c) => <th key={c} style={num}>{c}</th>)}<th>Observation</th></tr></thead>
              <tbody>
                {[...reports].sort((x, y) => x.name.localeCompare(y.name, "fr")).flatMap((r) => r.evaluations.map((e, i) => (
                  <tr key={`${r.registrationId}-${e.coachId}`}>
                    <td style={{ fontWeight: 600 }}>{i ? "" : <Link href={`/entraineur/joueuses/${r.registrationId}`}>{r.name}</Link>}</td>
                    <td>{e.coachName}</td>
                    {QUICK_CRITERIA.map((c) => <td key={c} style={num} className="mda-tnum">{n1(e.ratings[c])}</td>)}
                    <td style={{ whiteSpace: "normal", minWidth: 240 }}>{e.comment ?? "—"}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      {debriefs.map((d) => <section key={d.id} className="mda-card" style={{ display: "grid", gap: 8 }}><h2 className="mda-h2" style={{ margin: 0 }}>Le rapport de {d.coachName}</h2><JournalView r={d} /></section>)}
      {talks.length ? <GroupTalkList talks={talks} /> : null}
      <ConsultantActivityReview activityId={id} initial={reviews.find((r) => !r.registrationId) ?? null} isMatch={false} />
      {girls.length ? <ConsultantPlayerReviews activityId={id} players={girls} /> : null}
    </>
  );
}

async function MatchBody({ a, coachId }: { a: ConsultantActivity; coachId: string }) {
  const id = a.id;
  const [sheet, summary, roster, convocations, lineup, reviews, videos] = await Promise.all([
    getMatchSheet(id).catch(() => null),
    getGameSummary(id).catch(() => null),
    getMatchRoster(SEASON_DB_ID, a.category, a.date).catch(() => []),
    getConvocations(id).catch(() => []),
    getLineup(id).catch(() => []),
    getReviews(id, coachId),
    matchVideosFor(id, a.date, a.category || a.title).catch(() => [])
  ]);
  const known = new Set(roster.map((r) => r.registrationId));
  const extras = await getRosterPlayersByIds([...new Set([...convocations.map((c) => c.registration_id), ...lineup.map((l) => l.registration_id), ...reviews.map((r) => r.registrationId)])].filter((x): x is string => Boolean(x) && !known.has(x!))).catch(() => []);
  const players: SheetPlayer[] = [...roster, ...extras]
    .map((r) => {
      const mine = reviews.find((e) => e.registrationId === r.registrationId) ?? null;
      const slot = lineup.find((l) => l.registration_id === r.registrationId) ?? null;
      const code = summary?.players.find((p) => p.playerId === r.registrationId)?.byPosition[0]?.code ?? null;
      return {
        registrationId: r.registrationId,
        firstName: r.firstName,
        lastName: r.lastName,
        photoUrl: r.photoUrl,
        convocation: convocations.find((c) => c.registration_id === r.registrationId)?.status ?? null,
        lineupPosition: slot?.position_code ?? (code ? EVAL_CODE[code] ?? null : null),
        inLineup: Boolean(slot),
        saved: mine ? { positionCode: mine.positionCode, criteria: cleanCriteria(mine.criteria), strengths: mine.strengths ?? "", toImprove: mine.toImprove ?? "", comment: mine.comment ?? "" } : null
      };
    })
    .sort((x, y) => `${x.firstName} ${x.lastName}`.localeCompare(`${y.firstName} ${y.lastName}`, "fr"));
  const m = sheet?.card;
  return (
    <>
      {m && (hasScore(m) || m.summary || m.opponent) ? (
        <section className="mda-card" style={{ display: "grid", gap: 8 }}>
          <MatchBubbles opponent={m.opponent} logo={m.opponentLogo} ourName={m.ourName} size={56} />
          <p className="mda-h2" style={{ margin: 0 }}>{m.category ?? m.ourName} {hasScore(m) ? `${m.scoreUs} à ${m.scoreThem}` : "contre"} {m.opponent ?? "adversaire à confirmer"}</p>
          {m.summary ? <p style={{ margin: 0, whiteSpace: "pre-line" }}>{m.summary}</p> : null}
        </section>
      ) : null}
      <Videos videos={videos} />
      {sheet && !sheet.lessons.empty ? <section className="mda-card"><LessonsView lessons={sheet.lessons} /></section> : null}
      {summary ? <section className="mda-card" style={{ display: "grid", gap: 12 }}><h2 className="mda-h2" style={{ margin: 0 }}>Temps de jeu et changements</h2><GameSummaryTable summary={summary} team={a.category || "Nous"} opponent={m?.opponent ?? null} logo={m?.opponentLogo} ourName={m?.ourName} /></section> : null}
      {sheet?.roster.length ? (
        <section className="mda-card-flush">
          <div className="mda-card-head"><h2 className="mda-h2">Les joueuses et les évaluations des éducateurs</h2></div>
          <div className="admin-table-wrap" style={{ margin: 0, border: 0 }}>
            <table className="admin-table">
              <thead><tr><th>Joueuse</th><th style={num}>Minutes</th><th style={num}>Note</th><th>Commentaires</th></tr></thead>
              <tbody>{sheet.roster.map((r) => <tr key={r.registrationId}><td style={{ fontWeight: 600 }}><Link href={`/entraineur/joueuses/${r.registrationId}`}>{r.name}</Link></td><td style={num} className="mda-tnum">{minutesLabel(r.minutes)}</td><td style={num} className="mda-tnum">{evalLabel(r.evalAvg)}</td><td style={{ whiteSpace: "normal", minWidth: 220 }}>{r.comments.join(" / ") || "—"}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      ) : null}
      <ConsultantActivityReview activityId={id} initial={reviews.find((r) => !r.registrationId) ?? null} isMatch />
      <MatchEvaluationSheet activityId={id} title="Évaluer une joueuse" subtitle="La fiche en 14 points, seulement pour celles que tu veux. Rangé à part des évaluations des éducateurs." players={players} endpoint={`/api/coach/consultant/${id}`} storageKey={`nv-consultant-${id}`} backHref={null} />
    </>
  );
}

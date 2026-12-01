import { MatchBubbles } from "@/components/match-bubbles";
import { getMatchFaces } from "@/lib/match-faces";
import { notFound } from "next/navigation";

import { CoachTopbar } from "@/components/coach-topbar";
import { MatchEvaluationSheet, type SheetPlayer } from "@/components/match-evaluation-sheet";
import { requireCoach } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";
import { MatchPlayer } from "@/components/match-player";
import { cleanCriteria } from "@/lib/match-evaluation";
import { EVAL_CODE } from "@/lib/match-game";
import { getCoachMatchAccess, getGameSummary, matchVideosFor } from "@/lib/match-game-repo";
import { getConvocations, getLineup, getMatchDetails, getMatchEvaluations, getMatchRoster, getRosterPlayersByIds } from "@/lib/match-repo";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";

export const metadata = { title: "Évaluer le match — Espace Technique" };
export const dynamic = "force-dynamic";

/** « Évaluer le match » (JP, 22 nov. 2026) : fiche en 10 points par joueuse présente, avec sa photo et son poste ;
 *  une fois la page ouverte, elle se remplit même sans réseau (envoi dès que le réseau revient). */
export default async function EvaluerMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Le consultant a sa propre page de l'activité (lecture seule).
  const coachId = await requireCoach({ consultant: `/entraineur/consultant/activites/${id}` });
  // Toute l'équipe peut finir son évaluation après le match (JP, 29 nov. 2026), aussi commencée sur la borne.
  const entry = await getCoachMatchAccess(coachId, id);
  if (!entry) notFound();
  const a = entry.activity;
  const date = String(a.activity_date).slice(0, 10);

  const [coach, roster, convocations, lineup, evaluations, details, videos, gameSummary] = await Promise.all([
    getCoach(coachId),
    getMatchRoster(SEASON_DB_ID, a.category, date),
    getConvocations(id),
    getLineup(id),
    getMatchEvaluations(id),
    getMatchDetails(id).catch(() => null),
    matchVideosFor(id, date, a.category || a.title).catch(() => []),
    getGameSummary(id).catch(() => null)
  ]);

  // Une joueuse convoquée ou évaluée hors de l'effectif de l'équipe (remplaçante d'un autre groupe) apparaît aussi.
  const known = new Set(roster.map((r) => r.registrationId));
  const extraIds = [...new Set([...convocations.map((c) => c.registration_id), ...lineup.map((l) => l.registration_id), ...evaluations.map((e) => e.registration_id)])].filter((x) => !known.has(x));
  const extras = await getRosterPlayersByIds(extraIds).catch(() => []);
  const players: SheetPlayer[] = [...roster, ...extras]
    .map((r) => {
      const mine = evaluations.find((e) => e.registration_id === r.registrationId && e.coach_id === coachId) ?? null;
      const slot = lineup.find((l) => l.registration_id === r.registrationId) ?? null;
      // Le poste : celui de l'alignement, sinon le dernier noté par un éducateur pour ce match.
      const lastPos =
        evaluations.find((e) => e.registration_id === r.registrationId && e.position_code)?.position_code ??
        // Sinon le poste où elle a le plus joué (gestion du match sur la borne).
        ((code) => (code ? EVAL_CODE[code] ?? null : null))(gameSummary?.players.find((p) => p.playerId === r.registrationId)?.byPosition[0]?.code ?? null);
      return {
        registrationId: r.registrationId,
        firstName: r.firstName,
        lastName: r.lastName,
        photoUrl: r.photoUrl,
        convocation: convocations.find((c) => c.registration_id === r.registrationId)?.status ?? null,
        lineupPosition: slot?.position_code ?? lastPos,
        inLineup: !!slot,
        saved: mine
          ? { positionCode: mine.position_code, criteria: cleanCriteria(mine.criteria), strengths: mine.strengths ?? "", toImprove: mine.to_improve ?? "", comment: mine.comment ?? "" }
          : null
      };
    })
    .sort((x, y) => `${x.firstName} ${x.lastName}`.localeCompare(`${y.firstName} ${y.lastName}`, "fr"));

  const when = new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const face = (await getMatchFaces().catch(() => null))?.byActivity(id) ?? null;
  const opponent = face?.opponent ? ` · contre ${face.opponent}` : "";
  const score = details && details.final_score_us !== null && details.final_score_them !== null ? ` · ${details.final_score_us} à ${details.final_score_them}` : "";

  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"} />
      <div className="admin-content">
        <div className="admin-section coach-page">
          {/* Grand écran : la vidéo à gauche (elle reste visible), les fiches à droite ; sinon l'une sous l'autre. */}
          <style>{`.nv-eval-wrap{display:grid;gap:16px}@media (min-width:1100px){.nv-eval-wrap{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start}.nv-eval-video{position:sticky;top:12px}}`}</style>
          <div className="nv-eval-wrap">
          {videos.length ? (
            <div className="coach-card nv-eval-video" style={{ display: "grid", gap: 8 }}>
              <p className="coach-card__label" style={{ margin: 0 }}>Le match en vidéo : évalue en le regardant</p>
              {videos.map((v) => (
                <MatchPlayer key={v.id} id={v.id} endpoint={`/api/coach/videos/${v.id}`} label={videos.length > 1 ? `Regarder ${v.title}` : "Regarder le match"} />
              ))}
            </div>
          ) : null}
          <div>
          {videos.length ? null : <p className="coach-sub" style={{ marginBottom: 12 }}>La vidéo du match apparaîtra ici dès qu&apos;elle sera rangée (caméra Veo).</p>}
          <MatchEvaluationSheet header={<div style={{ marginBottom: 12 }}><MatchBubbles opponent={face?.opponent ?? null} logo={face?.logo} size={56} /></div>} backHref={entry.assigned ? `/entraineur/activites/${id}` : "/entraineur/dashboard"} activityId={id} title={`${a.title || a.category || "Match"}${opponent}${score}`} subtitle={`${when} · ${String(a.start_time).slice(0, 5).replace(":", " h ")}`} players={players} />
          </div>
          </div>
        </div>
      </div>
    </>
  );
}

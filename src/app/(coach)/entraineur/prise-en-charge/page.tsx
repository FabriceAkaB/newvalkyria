import { CoachCareBoard } from "@/components/coach-care";
import { CoachTopbar } from "@/components/coach-topbar";
import { requireCoach } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";
import { getCareBoard } from "@/lib/player-care-repo";

export const metadata = { title: "Mes joueuses à suivre — Espace Technique" };
export const dynamic = "force-dynamic";

/** Joueuses prises en charge (JP, 20 déc. 2026) : aux 2 ou 3 premières séances, 1 ou 2 filles à part, puis on les suit. */
export default async function CoachCarePage() {
  const coachId = await requireCoach();
  const [coach, board] = await Promise.all([getCoach(coachId), getCareBoard()]);
  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"} />
      <div className="admin-content">
        <div className="admin-section coach-page coach-page--wide">
          <p className="coach-eyebrow">Une fille, un coach de référence</p>
          <h1 className="coach-title coach-title--xl">Mes joueuses à suivre</h1>
          <p className="coach-sub coach-prose">
            Aux 2 ou 3 premières séances de la saison, prends 1 ou 2 filles à part. Écoute, note ce qu&apos;elle te dit, et fais-lui sentir toute la saison que tu t&apos;en souviens.
          </p>
          <CoachCareBoard entries={board.entries} girls={board.girls} coachId={coachId} today={board.today} />
        </div>
      </div>
    </>
  );
}

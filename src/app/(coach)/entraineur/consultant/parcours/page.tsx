import { CoachTopbar } from "@/components/coach-topbar";
import { ParcoursView } from "@/components/parcours-view";
import { requireConsultant } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";

export const metadata = { title: "Parcours Valkyria — Espace consultant" };
export const dynamic = "force-dynamic";

export default async function ConsultantParcours() {
  const coach = await getCoach(await requireConsultant());
  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Consultant"} />
      <div className="admin-content">
        <ParcoursView />
      </div>
    </>
  );
}

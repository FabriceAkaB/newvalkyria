import { CoachTopbar } from "@/components/coach-topbar";
import { GroupTalkHistory } from "@/components/group-talk-history";
import { requireCoach } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";
import { getTalkHistory } from "@/lib/group-talk-repo";

export const metadata = { title: "Causeries — Espace Technique" };
export const dynamic = "force-dynamic";

/** Portail : les rapports des causeries de groupe (lecture seule, toute l'équipe active) : ce que les filles ont
 *  proposé, ce qu'elles aimeraient améliorer et pourquoi, et ce qui a été décidé, groupe par groupe. */
export default async function CoachGroupTalksPage({ searchParams }: { searchParams: Promise<{ groupe?: string }> }) {
  const coachId = await requireCoach({ consultant: true });
  const group = (await searchParams).groupe?.trim() || null;
  const coach = await getCoach(coachId);
  const active = Boolean(coach && coach.status !== "inactive");
  const { talks, groups } = active ? await getTalkHistory({ group }) : { talks: [], groups: [] };
  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"} />
      <div className="admin-content">
        <div className="coach-page coach-page--wide">
          <p className="coach-eyebrow">À la fin de la pratique</p>
          <h1 className="coach-title coach-title--xl">Causeries de groupe</h1>
          <p className="coach-sub" style={{ maxWidth: 680 }}>
            Sur la borne iPad, onglet « Causerie » : appuie sur « Commencer la causerie », touche le prénom de la fille qui parle, puis « Finir ». Sans réseau, tout reste sur l&apos;iPad et part tout seul ensuite. Ici, ce que chaque groupe a proposé et ce qui a été décidé.
          </p>
          <div style={{ marginTop: 16 }}>
            <GroupTalkHistory action="/entraineur/causeries" talks={talks} groups={groups} group={group} activityHref={(id) => `/entraineur/activites/${id}`} />
          </div>
        </div>
      </div>
    </>
  );
}

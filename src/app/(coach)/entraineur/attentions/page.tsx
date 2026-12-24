import { redirect } from "next/navigation";

import { CoachAttentions } from "@/components/coach-attentions";
import { CoachTopbar } from "@/components/coach-topbar";
import { attentionMoney, canSpend } from "@/lib/attentions";
import { getAttentionBudget, listAttentions } from "@/lib/attentions-repo";
import { requireCoach } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";
import { getCareBoard } from "@/lib/player-care-repo";

export const metadata = { title: "Petites attentions — Espace Technique" };
export const dynamic = "force-dynamic";

/** Petites attentions (JP, 23 déc. 2026) : seulement les responsables de terrain choisis par JP, une fois le budget ouvert. */
export default async function CoachAttentionsPage() {
  const coachId = await requireCoach();
  const budget = await getAttentionBudget();
  if (!canSpend(budget, coachId)) redirect("/entraineur/dashboard");
  const [coach, list, care] = await Promise.all([getCoach(coachId), listAttentions(budget.season), getCareBoard()]);
  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"} />
      <div className="admin-content">
        <div className="admin-section coach-page">
          <p className="coach-eyebrow">{budget.season}</p>
          <h1 className="coach-title coach-title--xl">Petites attentions</h1>
          <p className="coach-sub coach-prose">Tu vois un petit problème qui gâche la pratique d&apos;une fille ? Règle-le tout de suite.</p>
          <CoachAttentions leftCents={attentionMoney(budget, list).leftCents} maxCents={budget.maxCents} girls={care.girls.map((g) => g.name)} mine={list.filter((x) => x.coachId === coachId)} />
        </div>
      </div>
    </>
  );
}

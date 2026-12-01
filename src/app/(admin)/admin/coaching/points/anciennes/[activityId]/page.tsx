import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminTopbar } from "@/components/admin-topbar";
import { ChampionsBoard } from "@/components/champions-board";
import { requireAdmin } from "@/lib/admin-auth";
import { championCandidates } from "@/lib/champions-request";
import { getConsultantActivity } from "@/lib/consultant-repo";
import { getKioskPlan } from "@/lib/kiosk-practice-repo";
import { getActivityChampions, getRules } from "@/lib/player-points-repo";

export const metadata = { title: "Gagnantes d'une pratique — Coaching", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function PracticeWinnersPage({ params }: { params: Promise<{ activityId: string }> }) {
  await requireAdmin();
  const { activityId } = await params;
  const a = await getConsultantActivity(activityId);
  if (!a || a.isMatch) notFound();
  const [players, posts, rules, plan] = await Promise.all([championCandidates(activityId), getActivityChampions(activityId), getRules(), getKioskPlan(activityId).catch(() => null)]);
  const games = (plan?.blocks ?? []).filter((b) => !/retour au calme|échauffement/i.test(b.type)).map((b) => b.title.slice(0, 80));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow"><Link href="/admin/coaching/points/anciennes">Ajouter des gagnantes</Link></p>
            <h1 className="mda-h1">{a.title}</h1>
            <p className="mda-lead">{new Date(`${a.date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}, {a.start.replace(":", " h ")}</p>
          </header>
          <ChampionsBoard activityId={activityId} endpoint={`/api/admin/coaching/championnes/${activityId}`} players={players} games={[...new Set([...games, "Tournoi"])]} rules={rules} initial={posts} />
        </div>
      </div>
    </>
  );
}

import { notFound } from "next/navigation";

import { PlayerClubs } from "@/components/player-clubs";
import { requireAdmin } from "@/lib/admin-auth";
import { getClubGirls, getClubWeeks } from "@/lib/player-clubs-repo";
import { seasonRef } from "@/lib/player-clubs";
import { getSeason } from "@/lib/season-admin-repo";

export const metadata = { title: "D'où viennent nos filles — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le club de chaque inscrite de la saison et les soirs de chaque équipe de club (JP, 26 déc. 2026). */
export default async function PlayerClubsPage({ params }: { params: Promise<{ seasonId: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { seasonId } = await params;
  if (!(await getSeason(seasonId))) notFound();
  const [girls, weeks] = await Promise.all([getClubGirls(seasonId), getClubWeeks()]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <PlayerClubs firstGirls={girls} firstWeeks={weeks} season={seasonRef(seasonId)} />
      </div>
    </div>
  );
}

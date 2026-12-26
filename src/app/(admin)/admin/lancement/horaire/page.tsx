import { PrelimScheduleBoard } from "@/components/prelim-schedule";
import { requireAdmin } from "@/lib/admin-auth";
import { SEASON_CHOICES } from "@/lib/launch-calculator";
import { getPrelimBoard } from "@/lib/prelim-schedule-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";

export const metadata = { title: "Horaire préliminaire — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'horaire d'une saison à venir, avant de louer les terrains (JP, 26 déc. 2026). */
export default async function PrelimSchedulePage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const { saison } = await searchParams;
  const season = saison && SEASON_CHOICES.includes(saison) ? saison : DEFAULT_LAUNCH_SEASON;
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <PrelimScheduleBoard key={season} board={await getPrelimBoard(season)} />
      </div>
    </div>
  );
}

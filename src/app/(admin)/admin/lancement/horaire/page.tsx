import { LaunchYearLink } from "@/components/launch-year-link";
import { PrelimScheduleBoard } from "@/components/prelim-schedule";
import { requireAdmin } from "@/lib/admin-auth";
import { SEASON_CHOICES } from "@/lib/launch-calculator";
import { getPrelimBoard } from "@/lib/prelim-schedule-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";

export const metadata = { title: "Propositions et clubs — Calendrier préliminaire", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'horaire d'une saison à venir, avant de louer les terrains (JP, 26 déc. 2026). */
export default async function PrelimSchedulePage({ searchParams }: { searchParams: Promise<{ saison?: string; vue?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const { saison, vue } = await searchParams;
  const season = saison && SEASON_CHOICES.includes(saison) ? saison : DEFAULT_LAUNCH_SEASON;
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        {role === "admin" ? <LaunchYearLink text="Ici, des propositions calculées d'après nos filles et leurs clubs. L'horaire approuvé du lancement est dans" href={`/admin/lancement/calendrier-preliminaire?semaine=${season.startsWith("Été") ? "ete" : "A"}`} label="Semaine type 2027" /> : null}
        <PrelimScheduleBoard key={season} board={await getPrelimBoard(season, role === "admin")} canApply={role === "admin"} firstView={vue === "clubs" ? "clubs" : "notre"} />
      </div>
    </div>
  );
}

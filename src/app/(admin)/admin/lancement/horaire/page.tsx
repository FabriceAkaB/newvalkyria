import { PlanWeekEmbed } from "@/components/launch-plan-embed";
import { LaunchYearLink } from "@/components/launch-year-link";
import { PrelimScheduleBoard } from "@/components/prelim-schedule";
import { requireAdmin } from "@/lib/admin-auth";
import { SEASON_CHOICES } from "@/lib/launch-calculator";
import { getPrelimBoard } from "@/lib/prelim-schedule-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";

export const metadata = { title: "Horaire préliminaire — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'horaire d'une saison à venir, avant de louer les terrains (JP, 26 déc. 2026). */
export default async function PrelimSchedulePage({ searchParams }: { searchParams: Promise<{ saison?: string; vue?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const { saison, vue } = await searchParams;
  const season = saison && SEASON_CHOICES.includes(saison) ? saison : DEFAULT_LAUNCH_SEASON;
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        {role === "admin" ? <LaunchYearLink text="Été 2027 approuvé : Élite le samedi dès 17 h 00, clinique du vendredi de 18 h 00 à 19 h 30." /> : null}
        <PrelimScheduleBoard key={season} board={await getPrelimBoard(season, role === "admin")} canApply={role === "admin"} firstView={vue === "clubs" ? "clubs" : "notre"} />
        {role === "admin" ? <PlanWeekEmbed key={season} winter={season.startsWith("Hiver")} /> : null}
      </div>
    </div>
  );
}

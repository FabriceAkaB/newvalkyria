import { PlanWeekEmbed } from "@/components/launch-plan-embed";
import { LaunchYearLink } from "@/components/launch-year-link";
import { notFound } from "next/navigation";

import { SeasonInYear } from "@/components/season-year";
import { YearNav } from "@/components/year-nav";
import { requireAdmin } from "@/lib/admin-auth";
import { launchYears } from "@/lib/pay-by-year";
import { PARTS, partSeason, type YearPart } from "@/lib/season-title";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "Une saison de l'année — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** « Année 2027 › Automne 2027 » (JP, 27 déc. 2026) : ses budgets additionnés, puis ses programmes. */
export default async function LaunchYearSeasonPage({ params }: { params: Promise<{ an: string; saison: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const { an, saison } = await params;
  const year = Number(an);
  const years = launchYears(new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }));
  if (!years.includes(year) || !PARTS.includes(saison as YearPart)) notFound();
  const part = saison as YearPart;
  const [y] = await getSeasonYear(partSeason(part, year), true);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <SeasonInYear key={y.season} y={y} contracts={year === years[0]} nav={<YearNav year={year} years={years} active={part} />} />
        {year === 2027 ? <><LaunchYearLink /><PlanWeekEmbed winter={!y.season.startsWith("Été")} /></> : null}
      </div>
    </div>
  );
}

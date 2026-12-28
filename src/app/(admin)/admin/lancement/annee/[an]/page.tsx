import { notFound } from "next/navigation";

import { LaunchYearLink } from "@/components/launch-year-link";

import { PayOfYear } from "@/components/pay-of-year";
import { YearBudget } from "@/components/program-budget";
import { SeasonYear } from "@/components/season-year";
import { YearNav } from "@/components/year-nav";
import { requireAdmin } from "@/lib/admin-auth";
import { launchYears, seasonsNeeded, seasonsOfYear } from "@/lib/pay-by-year";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { partOf, partTitle } from "@/lib/season-title";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "L'année et ta paie — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Une année : ses deux saisons à ouvrir, leurs budgets, leur résumé, puis la paie de JP du 1er janvier au 31 décembre. */
export default async function LaunchYearPage({ params }: { params: Promise<{ an: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const year = Number((await params).an);
  const years = launchYears(new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }));
  if (!years.includes(year)) notFound();
  const [seasons, input] = await Promise.all([getSeasonYear(seasonsOfYear(year)[0]), getSalaryInput(seasonsNeeded(year))]);
  const parts = seasons.map((y) => ({ y, at: partOf(y.season)! })).map(({ y, at }) => ({ title: partTitle(at.part, at.year), href: `/admin/lancement/annee/${at.year}/${at.part}`, list: y.budget, bulk: y.bulk }));
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <SeasonYear seasons={seasons} year={year} nav={<YearNav year={year} years={years} active="annee" />}>
          <YearBudget parts={parts} />
          <PayOfYear input={input} year={year} />
          {year === 2027 ? <LaunchYearLink text="Le budget approuvé de 2027 et ta paie à 70, 85 et 100 % sont dans" /> : null}
        </SeasonYear>
      </div>
    </div>
  );
}

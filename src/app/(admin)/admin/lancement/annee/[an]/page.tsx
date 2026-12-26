import { notFound } from "next/navigation";

import { PayOfYear } from "@/components/pay-of-year";
import { SeasonYear } from "@/components/season-year";
import { requireAdmin } from "@/lib/admin-auth";
import { launchYears, seasonsNeeded, seasonsOfYear } from "@/lib/pay-by-year";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "L'année et ta paie — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Une année : ses deux saisons en simulation, leur résumé, puis la paie de JP du 1er janvier au 31 décembre. */
export default async function LaunchYearPage({ params }: { params: Promise<{ an: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const year = Number((await params).an);
  const years = launchYears(new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }));
  if (!years.includes(year)) notFound();
  const [seasons, input] = await Promise.all([getSeasonYear(seasonsOfYear(year)[0]), getSalaryInput(seasonsNeeded(year))]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <SeasonYear seasons={seasons} year={year} years={years}><PayOfYear input={input} year={year} /></SeasonYear>
      </div>
    </div>
  );
}

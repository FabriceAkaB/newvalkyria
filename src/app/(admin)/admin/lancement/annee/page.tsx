import { YearList, type YearCard } from "@/components/season-year";
import { requireAdmin } from "@/lib/admin-auth";
import { projectIsLive } from "@/lib/launch-calculator";
import { coverYear, launchYears, payOfYear, seasonResults, seasonsNeeded, simulationsFor, yearHypothesis } from "@/lib/pay-by-year";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { computeSalary } from "@/lib/salary-season";
import { seasonTitle } from "@/lib/season-title";

export const metadata = { title: "Année par année — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Le lancement regroupé par année (JP, 26 déc. 2026) : on choisit l'année, puis on voit ses deux saisons et sa paie. */
export default async function LaunchYearsPage() {
  await requireAdmin({ roles: ["admin"] });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const years = launchYears(today);
  const input = await getSalaryInput(seasonsNeeded(years[years.length - 1]));
  const cards = years.map((year): YearCard => {
    const plan = coverYear(input, input.plan, year);
    const view = computeSalary(input, plan, yearHypothesis(input, 0.7, false));
    const pay = payOfYear(view, plan, year);
    return {
      year, wantNet: pay.want.net, canNet: pay.can.net, auto: pay.auto, withSimsNet: simulationsFor(input, year).length ? payOfYear(computeSalary(input, plan, yearHypothesis(input, 0.7, true)), plan, year).can.net : null,
      seasons: seasonResults(view, year).map((s) => ({ title: seasonTitle(s.season), programs: input.packs.find((p) => p.season === s.season)?.list.filter((x) => projectIsLive(x.inputs)).length ?? 0, leftCents: s.source === "vide" ? null : s.leftCents, estimated: s.source === "estimation" }))
    };
  });
  return (
    <div className="admin-content">
      <div className="admin-section mda"><YearList cards={cards} /></div>
    </div>
  );
}

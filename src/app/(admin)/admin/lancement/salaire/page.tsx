import { Suspense } from "react";

import { LaunchPlanPay } from "@/components/launch-plan-pay";
import { LaunchYearLink } from "@/components/launch-year-link";
import { PayBoard } from "@/components/pay-board";
import { requireAdmin } from "@/lib/admin-auth";
import { getSalaryInput } from "@/lib/salary-18-repo";

export const metadata = { title: "Ma paie — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Ma rémunération : ce que JP veut, ce que l'académie peut payer, ses impôts et sa capacité hypothécaire (JP, 25 déc. 2026). */
export default async function SalaryPage() {
  await requireAdmin({ roles: ["admin"] });
  const input = await getSalaryInput();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <LaunchYearLink text="Ta paie sur les deux saisons, à 70 %, 85 % et 100 %, avec New Valkyria et tes activités perso séparées." />
        <PayBoard input={input} />
        <Suspense fallback={<p className="mda-muted">Calcul de ta paie annuelle…</p>}><LaunchPlanPay /></Suspense>
      </div>
    </div>
  );
}

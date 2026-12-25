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
        <PayBoard input={input} />
      </div>
    </div>
  );
}

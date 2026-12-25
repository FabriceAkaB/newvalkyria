import { SalaryBoard } from "@/components/salary-board";
import { requireAdmin } from "@/lib/admin-auth";
import { getSalaryInput } from "@/lib/salary-18-repo";

export const metadata = { title: "Ton salaire sur 18 mois — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Combien JP se paie, mois par mois, sur trois saisons de suite (JP, 24 déc. 2026). */
export default async function SalaryPage() {
  await requireAdmin({ roles: ["admin"] });
  const input = await getSalaryInput();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <SalaryBoard input={input} />
      </div>
    </div>
  );
}

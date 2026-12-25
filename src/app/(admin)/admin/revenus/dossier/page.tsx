import { FinanceFileBoard } from "@/components/finance-file";
import { requireAdmin } from "@/lib/admin-auth";
import { getFinanceFile } from "@/lib/finance-file-repo";

export const metadata = { title: "Dossier financier — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** La boussole : ce qui est solide, ce qui manque, la vraie position, le test de résistance, le prévu contre le réel. */
export default async function FinanceFilePage() {
  await requireAdmin({ roles: ["admin"] });
  const f = await getFinanceFile();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <FinanceFileBoard f={f} />
      </div>
    </div>
  );
}

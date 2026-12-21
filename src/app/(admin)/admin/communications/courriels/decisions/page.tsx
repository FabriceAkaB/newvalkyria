import { AdminTopbar } from "@/components/admin-topbar";
import { JpDecisions } from "@/components/jp-decisions";
import { requireAdmin } from "@/lib/admin-auth";
import { getDecisions } from "@/lib/jp-decisions-repo";

export const metadata = { title: "Mes décisions | Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Comment JP règle chaque situation (21 déc. 2026). JP seulement : plusieurs décisions parlent d'argent. */
export default async function JpDecisionsPage() {
  await requireAdmin({ roles: ["admin"] });
  const list = await getDecisions();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <JpDecisions list={list} />
        </div>
      </div>
    </>
  );
}

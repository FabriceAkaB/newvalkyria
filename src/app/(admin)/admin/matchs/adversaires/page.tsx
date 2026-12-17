import { AdminOpponents } from "@/components/admin-opponents";
import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getClubs } from "@/lib/match-opponents-repo";

export const metadata = { title: "Carnet des clubs — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Carnet des clubs adverses (JP, 27 nov. 2026 ; carnet d'adresses et notes des échanges : Christine, 16 déc. 2026). */
export default async function OpponentsPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { vue } = await searchParams;
  const clubs = await getClubs();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <AdminOpponents clubs={clubs} archives={vue === "archives"} origin={env.publicSiteUrl} />
      </div>
    </>
  );
}

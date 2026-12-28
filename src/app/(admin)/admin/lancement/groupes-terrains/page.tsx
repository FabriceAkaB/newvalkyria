import { GroupsFields } from "@/components/launch-plan-embed";
import { requireAdmin } from "@/lib/admin-auth";
import { getAgeCounts } from "@/lib/age-pyramid-repo";

export const metadata = { title: "Groupes et terrains — Lancement de saison", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function GroupsFieldsPage() {
  await requireAdmin({ roles: ["admin"] });
  const ages = await getAgeCounts().catch((e) => (console.error("années de naissance", e), null));
  return (
    <div className="admin-content">
      <div className="admin-section mda"><GroupsFields ages={ages} /></div>
    </div>
  );
}

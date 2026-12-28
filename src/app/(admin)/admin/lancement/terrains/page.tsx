import { FieldContracts } from "@/components/field-contracts";
import { PlanFieldsEmbed } from "@/components/launch-plan-embed";
import { requireAdmin } from "@/lib/admin-auth";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "Contrats de terrain — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Quels terrains aller chercher pour que la saison ouvre, l'été puis l'automne-hiver (JP, 26 déc. 2026). */
export default async function FieldContractsPage() {
  await requireAdmin({ roles: ["admin"] });
  const seasons = await getSeasonYear();
  return (
    <div className="admin-content">
      <div className="admin-section mda"><FieldContracts seasons={seasons} /><PlanFieldsEmbed /></div>
    </div>
  );
}

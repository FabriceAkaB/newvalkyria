import { SeasonYear } from "@/components/season-year";
import { requireAdmin } from "@/lib/admin-auth";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "Été et automne-hiver — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Les deux simulations de l'année côte à côte, du plus crédible au plus risqué (JP, 26 déc. 2026). */
export default async function SeasonYearPage() {
  await requireAdmin({ roles: ["admin"] });
  const seasons = await getSeasonYear();
  return (
    <div className="admin-content">
      <div className="admin-section mda"><SeasonYear seasons={seasons} /></div>
    </div>
  );
}

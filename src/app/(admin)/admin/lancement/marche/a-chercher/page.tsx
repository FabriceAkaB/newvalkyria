import { PlayerMarkets } from "@/components/market-players";
import { requireAdmin } from "@/lib/admin-auth";
import { getMarketPage } from "@/lib/market-repo";

export const metadata = { title: "Marchés à aller chercher — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Où ouvrir une succursale (JP, 26 déc. 2026). Aucun montant. */
export default async function MarketsToWinPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { map, care, report } = await getMarketPage();
  return (
    <div className="admin-content">
      <div className="admin-section mda">{report ? <PlayerMarkets report={report} cities={map.cities} care={care} /> : <p>Le relevé des joueuses par club n&apos;est pas là.</p>}</div>
    </div>
  );
}

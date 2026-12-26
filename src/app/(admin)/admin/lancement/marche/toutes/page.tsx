import { MarketMap } from "@/components/market-map";
import { requireAdmin } from "@/lib/admin-auth";
import { getMarketPage } from "@/lib/market-repo";

export const metadata = { title: "Toutes les filles — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** La population, à part des joueuses : toutes les filles de 8 à 14 ans, qu'elles jouent ou pas. */
export default async function EveryGirlPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { map, care } = await getMarketPage();
  return (
    <div className="admin-content">
      <div className="admin-section mda"><MarketMap {...map} care={care} /></div>
    </div>
  );
}

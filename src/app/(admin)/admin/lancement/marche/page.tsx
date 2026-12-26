import { MarketBoard } from "@/components/market-board";
import { PlayersBoard } from "@/components/market-players";
import { requireAdmin } from "@/lib/admin-auth";
import { getMarketPage } from "@/lib/market-repo";

export const metadata = { title: "Marché potentiel — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Combien de filles jouent déjà autour de nous, et qui peut nous en amener (JP, 26 déc. 2026). Aucun montant. */
export default async function MarketPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { map, care, board } = await getMarketPage();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <PlayersBoard cities={map.cities} care={care} />
        {board ? <div style={{ marginTop: 32 }}><MarketBoard {...board} /></div> : null}
      </div>
    </div>
  );
}

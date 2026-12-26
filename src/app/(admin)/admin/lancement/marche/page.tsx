import Link from "next/link";

import { MarketBoard } from "@/components/market-board";
import { requireAdmin } from "@/lib/admin-auth";
import { getMarket } from "@/lib/market-repo";

export const metadata = { title: "Marché potentiel — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Combien de filles jouent autour de nous, et qui peut nous en amener (JP, 26 déc. 2026). Aucun montant. */
export default async function MarketPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const data = await getMarket();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        {data ? <MarketBoard {...data} /> : <p className="mda-muted">Aucun relevé pour l&apos;instant. <Link href="/admin/lancement/horaire">Voir l&apos;horaire préliminaire</Link></p>}
      </div>
    </div>
  );
}

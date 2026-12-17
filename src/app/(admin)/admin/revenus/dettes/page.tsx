import Link from "next/link";

import { MoneyBoard } from "@/components/money-board";
import { requireAdmin } from "@/lib/admin-auth";
import { getMoneyOverview, syncDebtsTask } from "@/lib/debts-charges-repo";

export const metadata = { title: "Dettes et charges — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Dettes et charges de l'entreprise (JP, 16 déc. 2026), à côté de la situation perso de JP sans jamais les mélanger.
 *  Les dépenses ponctuelles et récurrentes restent dans Vue d'ensemble (revenue_expenses) : ici, les dettes (marge,
 *  prêts, cartes) et les charges pas encore entrées. Admin seulement. */
export default async function BusinessDebtsPage() {
  await requireAdmin({ roles: ["admin"] });
  const o = await getMoneyOverview();
  await syncDebtsTask(o.items).catch(() => null);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Finances · entreprise et perso, séparés</p>
          <h1 className="mda-h1">Dettes et charges</h1>
          <p className="mda-lead">
            Ce que New Valkyria doit (marge de crédit, prêts, cartes) et ses charges fixes, à côté de ta situation perso. Les charges récurrentes déjà entrées dans{" "}
            <Link href="/admin/revenus">Vue d&apos;ensemble</Link> comptent déjà : ne les note pas deux fois. Ton côté perso se remplit dans Espace JP → Mes finances.
          </p>
        </header>
        <MoneyBoard initial={o.items} side="entreprise" business={o.business} />
      </div>
    </div>
  );
}

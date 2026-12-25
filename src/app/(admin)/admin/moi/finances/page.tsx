import Link from "next/link";

import { MoneyBoard } from "@/components/money-board";
import { requireAdmin } from "@/lib/admin-auth";
import { getMoneyOverview, syncDebtsTask } from "@/lib/debts-charges-repo";

export const metadata = { title: "Mes finances — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Mes finances (JP, 16 déc. 2026) : ma situation perso à côté de celle de l'entreprise, jamais mélangées. Ici, le côté
 *  perso se remplit ; le côté entreprise se remplit dans Finances → Dettes et charges. Admin seulement. */
export default async function MyFinancesPage() {
  await requireAdmin({ roles: ["admin"] });
  const o = await getMoneyOverview();
  await syncDebtsTask(o.items).catch(() => null);
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1100 }}>
        <header>
          <p className="mda-eyebrow">Espace JP · perso et entreprise, séparés</p>
          <h1 className="mda-h1">Mes finances</h1>
          <p className="mda-lead">
            À gauche ton argent à toi, à droite celui de New Valkyria : chaque total ne compte qu&apos;un seul côté. Ici tu notes tes dettes, tes charges et tes revenus perso ;
            ceux de l&apos;entreprise se notent dans Finances → Dettes et charges. Un montant que tu n&apos;as pas encore donné reste « — ».
          </p>
          <p style={{ margin: "10px 0 0" }}>
            <Link href="/admin/lancement/salaire" style={{ color: "var(--adm-accent)", fontWeight: 500 }}>
              Ma paie : ce que je me verse, mes impôts et ma capacité pour une maison
            </Link>
          </p>
        </header>
        <MoneyBoard initial={o.items} side="perso" business={o.business} />
      </div>
    </div>
  );
}

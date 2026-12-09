import { AcademyAccounts } from "@/components/admin-academy-accounts";
import { AdminTopbar } from "@/components/admin-topbar";
import { getAcademyAccounts } from "@/lib/academy-accounts-repo";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Comptes de l'académie — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Comptes en ligne de New Valkyria (fiche Google, réseaux, site, paiements) : liens, identifiants et numéros. Seul JP y a accès. */
export default async function AcademyAccountsPage() {
  await requireAdmin({ roles: ["admin"] });
  const accounts = await getAcademyAccounts();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Outils · sécurité</p>
            <h1 className="mda-h1">Comptes de l&apos;académie</h1>
            <p className="mda-lead">Chaque compte en ligne de New Valkyria au même endroit : le lien, l&apos;identifiant et les numéros. Les mots de passe n&apos;y sont jamais : ils vont dans l&apos;onglet « Coffre des mots de passe », chiffré et réservé à toi.</p>
          </header>
          <AcademyAccounts initial={accounts} />
        </div>
      </div>
    </>
  );
}

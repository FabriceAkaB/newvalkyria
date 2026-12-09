import { PasswordVault } from "@/components/admin-password-vault";
import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { listVault } from "@/lib/password-vault-repo";

export const metadata = { title: "Coffre des mots de passe — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Coffre des mots de passe (JP, 9 déc. 2026) : admin seulement, la gérante n'y a pas accès. Tout est chiffré ;
 *  un mot de passe ne s'affiche qu'au clic et chaque lecture est notée dans le journal d'audit. */
export default async function VaultPage() {
  await requireAdmin({ roles: ["admin"] });
  const entries = await listVault();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ maxWidth: 900 }}>
          <header>
            <p className="mda-eyebrow">Outils · sécurité · toi seulement</p>
            <h1 className="mda-h1">Coffre des mots de passe</h1>
            <p className="mda-lead">
              Tes courriels et mots de passe au même endroit, chiffrés. Seul le compte administrateur y entre : la gérante et les éducateurs ne le voient pas. Un mot de passe
              ne s&apos;affiche qu&apos;au clic, se cache après 20 secondes, et chaque lecture est notée dans le journal d&apos;audit.
            </p>
          </header>
          <PasswordVault initial={entries} />
        </div>
      </div>
    </>
  );
}

import { ParentIrritants } from "@/components/admin-parent-irritants";
import { requireAdmin } from "@/lib/admin-auth";
import { getIrritantState } from "@/lib/parent-irritants-repo";

export const metadata = { title: "Problèmes des parents — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Qu'est-ce qu'on est prêts à faire pour régler ce qui dérange les parents ? » (JP, 18 déc. 2026). Chaque problème
 *  nommé dans les sondages, ses solutions par axe (changer la chose, la perception, l'attente, en faire un avantage,
 *  donner le contrôle), et le choix de JP pour chacune. Sert à bâtir l'été 2027 et l'hiver 2027-2028. */
export default async function ParentProblemsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const state = await getIrritantState();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Voix des familles · sondage du bulletin, 50 parents</p>
          <h1 className="mda-h1">Problèmes des parents : ce qu&apos;on est prêts à faire</h1>
          <p className="mda-lead">
            Chaque problème que les parents nous ont nommé (sondages de l&apos;été 2026 et de mi-saison, réponses aux invitations, tournois, voyage), avec plusieurs façons de le régler : changer la chose elle-même, la façon dont on la vit (comme l&apos;horaire des trains affiché sur le quai), et ce qu&apos;on ferait si on était payés 1 M$. Chaque idée montre son coût (payé une fois ou à chaque séance) et sa valeur pour les parents : on cherche le grand impact à petit coût, ce qui rend l&apos;offre irrésistible. Pour chaque idée, choisissez « On le fait » et pour quand, « Plus tard » ou « Non ». Ce que vous retenez bâtit l&apos;été 2027 et l&apos;hiver 2027-2028.
          </p>
        </header>
        <ParentIrritants initial={state} />
      </div>
    </div>
  );
}

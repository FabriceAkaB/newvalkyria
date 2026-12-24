import { ParentIrritants } from "@/components/admin-parent-irritants";
import { requireAdmin } from "@/lib/admin-auth";
import { getIrritantState, getParentComments } from "@/lib/parent-irritants-repo";

export const metadata = { title: "Problèmes des parents — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Qu'est-ce qu'on est prêts à faire pour régler ce qui dérange les parents ? » (JP, 18 déc. 2026). Chaque problème
 *  nommé dans les sondages, ses solutions par axe (changer la chose, la perception, l'attente, en faire un avantage,
 *  donner le contrôle), et le choix de JP pour chacune. Sert à bâtir l'été 2027 et l'hiver 2027-2028. */
export default async function ParentProblemsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [state, comments] = await Promise.all([getIrritantState(), getParentComments()]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Voix des familles · ce que les parents nous ont dit</p>
          <h1 className="mda-h1">Problèmes des parents : ce qu&apos;on est prêts à faire</h1>
          <p className="mda-lead">
            Ouvre un problème, lis leurs mots, puis choisis : « On le fait », « On l&apos;a déjà », « Plus tard » ou « Non ». Ce que tu retiens devient une tâche et sert au lancement de la prochaine saison.
          </p>
        </header>
        <ParentIrritants initial={state} comments={comments} />
      </div>
    </div>
  );
}

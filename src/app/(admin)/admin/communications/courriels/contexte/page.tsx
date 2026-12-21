import { AgentRights, KnowledgeBase } from "@/components/admin-inbox-agent";
import { AdminTopbar } from "@/components/admin-topbar";
import { getAcademyKnowledge } from "@/lib/academy-knowledge-repo";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Boîte de contexte d'Annie — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Boîte de contexte d'Annie (JP, 21 déc. 2026) : toutes les informations utiles au même endroit, ce qu'elle a le droit
 *  de dire et ce qui reste interne. Elle se nourrit du site et des réponses de JP et de Christine (à accepter). */
export default async function ContextBoxPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const kb = await getAcademyKnowledge();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Annie</p>
            <h1 className="mda-h1">Boîte de contexte</h1>
            <p className="mda-lead">Tout ce qu&apos;Annie sait. Ce qui n&apos;est pas ici, elle ne l&apos;invente pas : le courriel attend JP.</p>
          </header>
          <AgentRights />
          <KnowledgeBase sections={kb.sections} entries={kb.entries} />
        </div>
      </div>
    </>
  );
}

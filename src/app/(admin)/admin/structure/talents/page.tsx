import { TalentsBoard } from "@/components/talents-board";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getTalents } from "@/lib/talents-repo";

export const metadata = { title: "Talents — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Recruter des talents (JP, 23 déc. 2026) : mon équipe par corps, et les personnes que je voudrais. Christine y a accès. */
export default async function TalentsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { members, talents, today } = await getTalents();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <h1 className="mda-h1">Talents</h1>
          <p className="mda-lead">Ceux que j&apos;ai, ceux que je veux. Touche une carte pour ouvrir sa fiche.</p>
        </header>
        <TalentsBoard members={members} talents={talents} today={today} site={env.publicSiteUrl} />
      </div>
    </div>
  );
}

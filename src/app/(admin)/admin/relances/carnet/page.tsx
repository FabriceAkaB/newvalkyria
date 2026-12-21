import { ClientBook } from "@/components/client-book";
import { requireAdmin } from "@/lib/admin-auth";
import { getClientBook } from "@/lib/client-book-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";

export const metadata = { title: "Carnet des familles — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Toutes les familles depuis le début (JP, 21 déc. 2026) : ne se vide jamais en changeant de saison. */
export default async function ClientBookPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const families = await getClientBook();
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Gardé d&apos;une saison à l&apos;autre</p>
          <h1 className="mda-h1">Carnet des familles</h1>
          <p className="mda-lead">Toutes les familles qui sont venues, ont essayé ou nous ont écrit, avec l&apos;âge de leurs enfants. Choisis une année pour savoir à qui proposer un nouveau programme.</p>
        </header>
        <ClientBook families={families} season={DEFAULT_LAUNCH_SEASON.replace("Été", "l'été")} />
      </div>
    </div>
  );
}

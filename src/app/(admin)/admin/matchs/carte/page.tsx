import { AdminTopbar } from "@/components/admin-topbar";
import { ClubMap } from "@/components/club-map";
import { requireAdmin } from "@/lib/admin-auth";
import { buildMap } from "@/lib/club-map-core";
import { toMapInput } from "@/lib/match-opponents";
import { getClubs } from "@/lib/match-opponents-repo";

export const metadata = { title: "Carte des clubs — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Carte des clubs (JP, 18 déc. 2026) : nous, nos adversaires, nos partenaires et les clubs voisins, chacun sa couleur.
 *  Tout vient de la fiche du club (getClubs), la même que le carnet. `?club=<clé>` ouvre un club. */
export default async function ClubMapPage({ searchParams }: { searchParams: Promise<{ club?: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [{ club }, clubs] = await Promise.all([searchParams, getClubs()]);
  const list = buildMap(
    clubs.filter((c) => !c.archived && !c.name.startsWith("DÉMO")).map(toMapInput),
    clubs.map((c) => c.key)
  );
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <ClubMap clubs={list} focus={club ?? null} />
      </div>
    </>
  );
}

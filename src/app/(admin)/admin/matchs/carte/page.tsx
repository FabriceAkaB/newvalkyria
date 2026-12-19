import { AdminTopbar } from "@/components/admin-topbar";
import { ClubMap } from "@/components/club-map";
import { requireAdmin } from "@/lib/admin-auth";
import { buildMap } from "@/lib/club-map-core";
import { getClubBook, getClubs } from "@/lib/match-opponents-repo";

export const metadata = { title: "Carte des clubs — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Carte des clubs (JP, 18 déc. 2026) : nous, nos adversaires, nos partenaires et les clubs voisins, chacun sa couleur. */
export default async function ClubMapPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [clubs, book] = await Promise.all([getClubs(), getClubBook()]);
  const list = buildMap(
    clubs
      .filter((c) => !c.archived && !c.name.startsWith("DÉMO"))
      .map((c) => {
        const r = book.find((b) => b.org_key === c.key);
        return { key: c.key, name: c.name, logo: c.logo, played: c.status === "a-joue", blocked: c.status === "ne-plus-inviter", partnerStatus: r?.partner?.status ?? null, partnerOnly: c.partnerOnly, lastMatch: c.lastMatch, nextMatch: c.nextMatch, city: r?.city ?? null, lat: r?.lat ?? null, lng: r?.lng ?? null };
      })
  );
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <ClubMap clubs={list} />
      </div>
    </>
  );
}

import { AdminGallery } from "@/components/admin-gallery";
import { requireAdmin } from "@/lib/admin-auth";
import { getAdminGallery, listGalleryGirls } from "@/lib/player-gallery-repo";

export const metadata = { title: "Galerie des joueuses — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Galerie photo de chaque joueuse (JP, 21 déc. 2026) : photos de la saison et affiches, verrouillée pour les familles. */
export default async function GalleryAdminPage({ searchParams }: { searchParams: Promise<{ joueuse?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const girls = await listGalleryGirls();
  const key = (await searchParams).joueuse;
  const selected = girls.find((g) => g.key === key) ?? null;
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Espace famille</p>
          <h1 className="mda-h1">Galerie des joueuses</h1>
          <p className="mda-lead">Les photos de la saison et les affiches de chaque fille. Les familles voient une galerie verrouillée, avec le nombre de photos qui les attend, tant que tu ne l&apos;ouvres pas.</p>
        </header>
        <AdminGallery girls={girls} selected={selected} photos={selected ? await getAdminGallery(selected.key) : []} isAdmin={role === "admin"} />
      </div>
    </div>
  );
}

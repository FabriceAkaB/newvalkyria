import { AdminTopbar } from "@/components/admin-topbar";
import { HiddenPagesGallery } from "@/components/hidden-pages-gallery";
import { requireAdmin } from "@/lib/admin-auth";
import { getHiddenPages } from "@/lib/hidden-pages-repo";

export const metadata = { title: "Pages cachées | Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Admin seulement : les exemples sont de vrais liens personnels (offres, contrats). */
export default async function HiddenPagesPage() {
  await requireAdmin({ roles: ["admin"] });
  const pages = await getHiddenPages();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <HiddenPagesGallery pages={pages} />
        </div>
      </div>
    </>
  );
}

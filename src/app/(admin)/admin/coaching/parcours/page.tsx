import { AdminTopbar } from "@/components/admin-topbar";
import { ParcoursView } from "@/components/parcours-view";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Parcours Valkyria — Coaching", robots: "noindex" };

/** « Qui sont nos clientes, que vivent les familles, que retire la joueuse, comment travaille le coach ? » */
export default async function ParcoursPage() {
  await requireAdmin();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <ParcoursView />
      </div>
    </>
  );
}

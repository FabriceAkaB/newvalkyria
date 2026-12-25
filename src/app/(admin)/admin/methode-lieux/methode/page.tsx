import { VenueMethod } from "@/components/venue-method";
import { requireAdmin } from "@/lib/admin-auth";
import { getMethod, listBooks } from "@/lib/venue-launch-repo";

export const metadata = { title: "La méthode de lancement — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** La méthode commune, nourrie par tous les livres : ce qu'on refait à chaque lieu, et si ça se répète. */
export default async function VenueMethodPage() {
  await requireAdmin({ roles: ["admin"] });
  const [method, books] = await Promise.all([getMethod(), listBooks()]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <VenueMethod first={method} books={books} />
      </div>
    </div>
  );
}

import { VenueBooks } from "@/components/venue-books";
import { requireAdmin } from "@/lib/admin-auth";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { samePlace } from "@/lib/launch-schedule";
import { getMethod, getOpenVenues, listBooks } from "@/lib/venue-launch-repo";

export const metadata = { title: "Méthode de lancement de lieu — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Livres de lancement (JP, 24 déc. 2026) : un livre par lieu, pour garder la trace de comment on l'a ouvert. */
export default async function VenueBooksPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const today = torontoToday();
  const [books, method, venues] = await Promise.all([listBooks(today), getMethod(), getOpenVenues(today).catch((e) => (console.error("lieux déjà utilisés", e), []))]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <VenueBooks books={books} method={method} venues={venues.filter((v) => !books.some((b) => samePlace(b.name, v.name)))} today={today} />
      </div>
    </div>
  );
}

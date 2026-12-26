import { notFound } from "next/navigation";

import { LaunchFiles } from "@/components/launch-files";
import { VenueBookView } from "@/components/venue-book";
import { requireAdmin } from "@/lib/admin-auth";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { learnedFrom } from "@/lib/venue-launch";
import { VENUE_FILE_GROUPS } from "@/lib/venue-launch-facts";
import { getBookFiles, getMethod, getOpenVenues, getScenarioChoices, getSectorFamilies, listBooks, venueOf } from "@/lib/venue-launch-repo";

export const metadata = { title: "Livre de lancement — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le livre d'un lieu. Une lecture secondaire qui rate n'empêche jamais d'ouvrir le livre. */
export default async function VenueBookPage({ params }: { params: Promise<{ id: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const { id } = await params;
  const today = torontoToday();
  const [books, method] = await Promise.all([listBooks(today), getMethod()]);
  const book = books.find((b) => b.id === id);
  if (!book) notFound();
  const or = <T,>(what: string, fallback: T) => (e: unknown) => (console.error(what, e), fallback);
  const [sector, scenarios, venues, files] = await Promise.all([
    book.state === "prepare" || book.families.length ? getSectorFamilies(book.city, book.radiusKm).catch(or("familles du secteur", null)) : [],
    getScenarioChoices().catch(or("fiches de lancement", [])),
    getOpenVenues(today).catch(or("lieux déjà utilisés", [])),
    getBookFiles(id).catch(or("fichiers du livre", []))
  ]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <VenueBookView
          key={book.id}
          first={book}
          method={method}
          learned={learnedFrom(books, id)}
          sector={sector}
          scenarios={scenarios}
          venue={venueOf(venues, book.name)}
          fileCount={files.length}
          files={<LaunchFiles season="" files={files} target={{ api: "/api/admin/methode-lieux/fichiers", body: { book: id }, groups: VENUE_FILE_GROUPS }} />}
          today={today}
          isJp={role === "admin"}
        />
      </div>
    </div>
  );
}

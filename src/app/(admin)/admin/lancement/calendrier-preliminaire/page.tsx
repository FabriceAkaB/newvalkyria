import { PrelimCalendar } from "@/components/launch-plan-embed";
import { requireAdmin } from "@/lib/admin-auth";
import { readCalendarQuery } from "@/lib/calendrier-preliminaire";

export const metadata = { title: "Calendrier préliminaire — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le résultat du Lancement de saison (JP, 27 déc. 2026). */
export default async function PrelimCalendarPage({ searchParams }: { searchParams: Promise<{ semaine?: string; sans?: string; remplissage?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const q = readCalendarQuery(await searchParams);
  return (
    <div className="admin-content">
      <div className="admin-section mda"><PrelimCalendar key={JSON.stringify(q)} {...q} /></div>
    </div>
  );
}

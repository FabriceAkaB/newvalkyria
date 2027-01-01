import { PrelimCalendar } from "@/components/launch-plan-embed";
import { requireAdmin } from "@/lib/admin-auth";
import { getPersoPlan } from "@/lib/jp-suivi-repo";
import { readCalendarQuery } from "@/lib/calendrier-preliminaire";

export const metadata = { title: "Calendrier préliminaire — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le résultat du Lancement de saison (JP, 27 déc. 2026). */
export default async function PrelimCalendarPage({ searchParams }: { searchParams: Promise<{ semaine?: string; sans?: string; remplissage?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const q = readCalendarQuery(await searchParams);
  const plan = await getPersoPlan().catch((e) => (console.error("plan 300K, calendrier", e), null));
  return (
    <div className="admin-content">
      <div className="admin-section mda"><PrelimCalendar key={JSON.stringify(q)} {...q} plan={plan} /></div>
    </div>
  );
}

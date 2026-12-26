import { LaunchReservations } from "@/components/launch-reservations";
import { requireAdmin } from "@/lib/admin-auth";
import { getReservations } from "@/lib/launch-reservations-repo";

export const metadata = { title: "Réservations — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Les vraies réservations de la prochaine saison, semaine par semaine (JP, 26 déc. 2026). Aucun montant. */
export default async function LaunchReservationsPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const view = await getReservations();
  return (
    <div className="admin-content">
      <div className="admin-section mda"><LaunchReservations view={view} isAdmin={role === "admin"} /></div>
    </div>
  );
}

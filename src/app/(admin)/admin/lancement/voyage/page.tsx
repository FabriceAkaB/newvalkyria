import { TripPlanView } from "@/components/trip-plan";
import { requireAdmin } from "@/lib/admin-auth";
import { getFunding } from "@/lib/follow-ups-repo";
import { getTrip } from "@/lib/trip-plan-repo";

export const metadata = { title: "Voyage 2028 — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Voyage en France 2028 (JP, 22 déc. 2026) : le prix pour un parent, les tournois qui le baissent, le devis rangé. */
export default async function TripPage() {
  await requireAdmin({ roles: ["admin"] });
  const [trip, funding] = await Promise.all([getTrip(), getFunding()]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        {trip ? <TripPlanView plan={trip.plan} documentUrl={trip.documentUrl} raisedCents={funding.pot.totalCents} leftCents={funding.pot.leftCents} /> : <p className="mda-muted">Aucun voyage en préparation.</p>}
      </div>
    </div>
  );
}

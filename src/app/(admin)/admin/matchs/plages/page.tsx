import { AdminMatchs } from "@/components/admin-matchs";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { slotLinks } from "@/lib/match-links";
import { getUpcomingInvites } from "@/lib/match-invites-repo";
import { getAwayMatches, getClubBook } from "@/lib/match-opponents-repo";
import { getAllBookings, getAllSlotRequests, getAllTeamProfiles, getSlotsWithAvailability } from "@/lib/match-slots-repo";

export const metadata = { title: "Plages et réservations — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Toutes les plages de match, leurs réglages, les réservations et les demandes (l'ancienne page « Vente de matchs »,
 *  JP 16 déc. 2026 : le quotidien est maintenant dans « À faire aujourd'hui », /admin/matchs). */
export default async function AdminMatchPlagesPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [slots, bookings, profiles, requests, away, invites, book] = await Promise.all([getSlotsWithAvailability({ includeInactive: true, includePast: true }), getAllBookings(), getAllTeamProfiles(), getAllSlotRequests(), getAwayMatches().catch(() => []), getUpcomingInvites().catch(() => ({})), getClubBook()]);
  return <AdminMatchs initial={{ slots, bookings, profiles, requests, away, invites, book, links: slotLinks(slots, bookings) }} origin={env.publicSiteUrl} />;
}

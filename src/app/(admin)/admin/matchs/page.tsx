import { MatchSalesToday } from "@/components/match-sales-today";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getUpcomingInvites } from "@/lib/match-invites-repo";
import { clubsToFollowUp } from "@/lib/match-opponents";
import { getClubBook, getClubs } from "@/lib/match-opponents-repo";
import { getAllBookings, getAllSlotRequests, getAllTeamProfiles, getSlotsWithAvailability } from "@/lib/match-slots-repo";

export const metadata = { title: "Vente de matchs — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Qu'est-ce que je fais aujourd'hui pour vendre les matchs ? » (JP, 16 déc. 2026, pour Christine) : les plages à
 *  vendre de ce mois-ci et du suivant, les invitations en cours, les demandes, les clubs à relancer, l'argent reçu. */
export default async function AdminMatchsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [slots, bookings, profiles, requests, invites, book, clubs] = await Promise.all([
    getSlotsWithAvailability({ includeInactive: true }),
    getAllBookings(),
    getAllTeamProfiles(),
    getAllSlotRequests(),
    getUpcomingInvites().catch(() => ({})),
    getClubBook(),
    getClubs().catch(() => [])
  ]);
  const followUps = clubsToFollowUp(clubs, today).map((f) => ({ key: f.club.key, name: f.club.name, logo: f.club.logo, reason: f.reason, contact: f.club.contact, lastNote: f.club.notes[0]?.text ?? null }));
  return <MatchSalesToday initial={{ slots, bookings, profiles, requests, invites, book }} followUps={followUps} today={today} origin={env.publicSiteUrl} />;
}

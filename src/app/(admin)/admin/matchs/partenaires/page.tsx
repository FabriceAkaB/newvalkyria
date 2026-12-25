import { AdminClubPartners, type PartnerView } from "@/components/admin-club-partners";
import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { needsFollowUp } from "@/lib/club-partners";
import { getPartners, girlsToCredit } from "@/lib/club-partners-repo";
import { env } from "@/lib/env";
import { getClubs } from "@/lib/match-opponents-repo";

export const metadata = { title: "Académies partenaires — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Académies partenaires (JP, 18 déc. 2026) : qui nous réfère des filles, a-t-elle accepté, et est-ce rentable. */
export default async function PartnersPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const isAdmin = role === "admin";
  const [partners, clubs, girls] = await Promise.all([getPartners(), getClubs(), girlsToCredit().catch(() => [])]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  // Les montants reçus, dus et gardés sont pour JP : ils ne sont pas envoyés au navigateur de la gérante.
  const views: PartnerView[] = partners.map((p) => ({
    ...p,
    followUp: needsFollowUp(p.partner, today),
    partner: isAdmin ? p.partner : { ...p.partner, payouts: [] },
    results: isAdmin ? p.results : { ...p.results, receivedCents: 0, shareCents: 0, dueCents: 0, waitingCents: 0, paidOutCents: 0, netCents: 0, girls: p.results.girls.map((g) => ({ ...g, receivedCents: 0, shareCents: 0 })) }
  }));
  const known = clubs.filter((c) => !c.archived && !c.name.startsWith("DÉMO") && !partners.some((p) => p.key === c.key)).map((c) => ({ name: c.name, contactName: c.contact.name, contactEmail: c.contact.email, contactPhone: c.contact.phone }));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <AdminClubPartners partners={views} known={known} girls={girls} origin={env.publicSiteUrl} isAdmin={isAdmin} today={today} />
      </div>
    </>
  );
}

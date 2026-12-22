import { loadSlots } from "@/app/api/admin/sponsors-2027/route";
import { AdminSponsors2027 } from "@/components/admin-sponsors-2027";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getAllOffers } from "@/lib/partnership-offers";
import { getUniformImages, UNIFORMS } from "@/lib/sponsor-uniforms";

export const metadata = { title: "Sponsors 2027 — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function AdminSponsors2027Page() {
  // Accessible à l'administrateur ET à la gérante (suivi des commandites).
  const role = await requireAdmin();
  const [slots, offers, uniformImages] = await Promise.all([loadSlots(), getAllOffers(), getUniformImages()]);
  return <AdminSponsors2027 initialSlots={slots} role={role} initialOffers={offers} origin={env.publicSiteUrl} uniforms={UNIFORMS.map(({ key, label, design }) => ({ key, label, design }))} uniformImages={uniformImages} />;
}

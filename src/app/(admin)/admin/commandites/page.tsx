import { AdminCommandites } from "@/components/admin-commandites";
import { SponsorCare } from "@/components/sponsor-care";
import { requireAdmin } from "@/lib/admin-auth";
import { getSponsorCare } from "@/lib/sponsor-care-repo";
import { getSponsorPayments, getSponsors } from "@/lib/sponsors-repo";

export const metadata = { title: "Commandites — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function AdminCommanditesPage() {
  await requireAdmin();
  const [sponsors, payments, care] = await Promise.all([getSponsors(), getSponsorPayments(), getSponsorCare()]);
  return (
    <>
      <div className="admin-content" id="attentions">
        <div className="admin-section mda">
          <h2 className="mda-h2">Prendre soin de nos commanditaires</h2>
          <SponsorCare view={care} />
        </div>
      </div>
      <AdminCommandites initial={{ sponsors, payments }} />
    </>
  );
}

import { CeoInvest } from "@/components/ceo-invest";
import { requireAdmin } from "@/lib/admin-auth";
import { getInvest } from "@/lib/ceo-invest-repo";

export const metadata = { title: "Investir sur moi — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'investissement sur soi du PDG (JP, 22 déc. 2026) : un budget clair, des formations précises. */
export default async function CeoInvestPage() {
  await requireAdmin({ roles: ["admin"] });
  const plan = await getInvest();
  return (
    <div className="admin-content">
      <div className="admin-section mda">{plan ? <CeoInvest key={JSON.stringify(plan)} plan={plan} /> : <p className="mda-muted">Aucun budget pour l&apos;instant.</p>}</div>
    </div>
  );
}

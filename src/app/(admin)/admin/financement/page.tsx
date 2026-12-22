import { FundIdeas } from "@/components/fund-ideas";
import { requireAdmin } from "@/lib/admin-auth";
import { getFundIdeas } from "@/lib/follow-ups-repo";

export const metadata = { title: "Possibilités de financement — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Possibilités de financement (JP, 22 déc. 2026) : les idées de JP et de Christine pour payer un projet. */
export default async function FundingPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <FundIdeas ideas={await getFundIdeas()} />
      </div>
    </div>
  );
}

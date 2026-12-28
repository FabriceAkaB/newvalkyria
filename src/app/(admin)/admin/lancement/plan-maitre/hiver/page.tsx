import { PlanMaitreScreen } from "@/components/plan-maitre-screen";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Plan maître Hiver 2027-2028 — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function PlanMaitreHiverPage() {
  await requireAdmin({ roles: ["admin"] });
  return <PlanMaitreScreen view="hiver" />;
}

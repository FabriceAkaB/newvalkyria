import { PlanMaitreScreen } from "@/components/plan-maitre-screen";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Plan maître Été 2027 — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function PlanMaitreEtePage() {
  await requireAdmin({ roles: ["admin"] });
  return <PlanMaitreScreen view="ete" />;
}

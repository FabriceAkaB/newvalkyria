import { PlanMaitreScreen } from "@/components/plan-maitre-screen";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Vue d'ensemble et budgets — Lancement de saison", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function PlanMaitrePage() {
  await requireAdmin({ roles: ["admin"] });
  return <PlanMaitreScreen view="annee" />;
}

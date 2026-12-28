import { PlanMaitreScreen } from "@/components/plan-maitre-screen";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Été 2027 — Lancement de saison", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function PlanMaitreEtePage() {
  await requireAdmin({ roles: ["admin"] });
  return <PlanMaitreScreen view="ete" />;
}

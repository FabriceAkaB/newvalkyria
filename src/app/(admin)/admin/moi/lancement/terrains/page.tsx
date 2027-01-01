import { SummerFields } from "@/components/jp-suivi";
import { NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { requireAdmin } from "@/lib/admin-auth";
import { getLaunch } from "@/lib/jp-suivi-repo";

export const metadata = { title: "Terrains d'été — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function SummerFieldsPage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getLaunch();
  return <SuiviPage>{v ? <SummerFields v={v} /> : <NoPlan />}</SuiviPage>;
}

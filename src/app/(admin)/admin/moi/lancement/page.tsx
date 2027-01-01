import { GreenLight } from "@/components/jp-suivi";
import { NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { requireAdmin } from "@/lib/admin-auth";
import { getLaunch } from "@/lib/jp-suivi-repo";

export const metadata = { title: "Feu vert été 2027 — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Quatre jauges avant d'ouvrir les ventes : terrains, rencontre, offres, messages. */
export default async function GreenLightPage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getLaunch();
  return <SuiviPage>{v ? <GreenLight v={v} /> : <NoPlan />}</SuiviPage>;
}

import { FridayCoaching } from "@/components/jp-suivi";
import { SuiviPage } from "@/components/jp-suivi-page";
import { requireAdmin } from "@/lib/admin-auth";
import { weekKey } from "@/lib/jp-suivi";
import { getReviews } from "@/lib/jp-suivi-repo";
import { todayIso } from "@/lib/mandalart-repo";

export const metadata = { title: "Bloc coaching — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Vendredi, 9 h 30 à 11 h 30 : cinq notes, les exercices améliorés, une seule simplification. */
export default async function SuiviCoachingPage() {
  await requireAdmin({ roles: ["admin"] });
  const key = weekKey(todayIso());
  return <SuiviPage><FridayCoaching key={key} weekKey={key} reviews={await getReviews()} /></SuiviPage>;
}

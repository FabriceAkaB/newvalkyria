import { TodayFocus } from "@/components/jp-suivi";
import { NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { requireAdmin } from "@/lib/admin-auth";
import { getToday } from "@/lib/jp-suivi-repo";

export const metadata = { title: "Aujourd'hui, mon suivi — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** L'écran du matin : le défi de la semaine, puis 3 priorités au plus. */
export default async function SuiviTodayPage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getToday();
  return <SuiviPage>{v ? <TodayFocus v={v} /> : <NoPlan />}</SuiviPage>;
}

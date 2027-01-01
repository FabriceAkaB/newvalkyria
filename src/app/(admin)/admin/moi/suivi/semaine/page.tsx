import { WeeklyChallenge } from "@/components/jp-suivi";
import { NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { requireAdmin } from "@/lib/admin-auth";
import { getPlan, getToday } from "@/lib/jp-suivi-repo";

export const metadata = { title: "Défi de la semaine — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export default async function SuiviWeekPage() {
  await requireAdmin({ roles: ["admin"] });
  const [v, plan] = await Promise.all([getToday(), getPlan()]);
  return <SuiviPage wide>{v && plan ? <WeeklyChallenge v={v} weeks={plan.weeks} /> : <NoPlan />}</SuiviPage>;
}

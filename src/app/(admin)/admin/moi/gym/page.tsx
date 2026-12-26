import { GymLoader } from "@/components/gym-loader";
import { requireAdmin } from "@/lib/admin-auth";
import { getGymDays, getGymSettings } from "@/lib/gym-repo";

export const metadata = { title: "Ma gym — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";

/** La gym de JP dans son espace, pour lui seulement. À la salle, son code court ouvre la même chose, sans réseau aussi. */
export default async function AdminGymPage() {
  await requireAdmin({ roles: ["admin"] });
  const [days, settings] = await Promise.all([getGymDays(), getGymSettings()]);
  return (
    <div className="admin-content">
      <p style={{ margin: "0 0 12px" }}><a href="/gym/seance" className="admin-btn-ghost">Ouvrir en plein écran</a></p>
      <GymLoader days={days} settings={settings} offline={false} />
    </div>
  );
}

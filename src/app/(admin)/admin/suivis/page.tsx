import { FollowUps } from "@/components/follow-ups";
import { getCurrentAdminRole, requireAdmin } from "@/lib/admin-auth";
import { getFollowUps } from "@/lib/follow-ups-repo";

export const metadata = { title: "Suivis — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** La liste de suivis de Christine : elle écrit ses nouvelles, JP les lit au même endroit. */
export default async function FollowUpsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [{ open, done }, role] = await Promise.all([getFollowUps(), getCurrentAdminRole()]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <FollowUps open={open} done={done} today={today} mine={role === "gerante"} />
      </div>
    </div>
  );
}

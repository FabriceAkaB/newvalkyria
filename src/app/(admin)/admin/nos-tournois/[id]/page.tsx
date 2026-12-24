import { notFound } from "next/navigation";

import { AdminTopbar } from "@/components/admin-topbar";
import { HostedTournamentAdmin } from "@/components/hosted-tournament-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getHosted, knownClubs } from "@/lib/hosted-tournament-repo";

export const metadata = { title: "Tournoi — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { id } = await params;
  const [rec, clubs] = await Promise.all([getHosted(id), knownClubs().catch(() => [])]);
  if (!rec) notFound();
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <HostedTournamentAdmin id={rec.id} initial={rec.t} rev={rec.rev} scores={rec.scores} token={rec.token} scoreToken={rec.scoreToken} clubs={clubs} origin={env.publicSiteUrl.replace(/\/$/, "")} today={new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })} />
      </div>
    </>
  );
}

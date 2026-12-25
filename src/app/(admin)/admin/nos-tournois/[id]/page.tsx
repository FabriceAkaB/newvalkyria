import { notFound } from "next/navigation";

import { AdminTopbar } from "@/components/admin-topbar";
import { HostedTournamentAdmin } from "@/components/hosted-tournament-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getLogoFinder } from "@/lib/club-logos";
import { getHosted, knownClubs } from "@/lib/hosted-tournament-repo";

export const metadata = { title: "Tournoi — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { id } = await params;
  const [rec, clubs, logoOf] = await Promise.all([getHosted(id), knownClubs().catch(() => []), getLogoFinder().catch(() => () => null)]);
  if (!rec) notFound();
  // « ESM » et « Académie E.S.M. Canada » sont le même club : le nom est rapproché comme pour les matchs.
  const logos = Object.fromEntries(rec.t.teams.flatMap((x) => { const club = x.club || x.name; const url = logoOf(club); return url ? [[club, url]] : []; }));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <HostedTournamentAdmin id={rec.id} initial={rec.t} rev={rec.rev} scores={rec.scores} token={rec.token} scoreToken={rec.scoreToken} clubs={clubs} logos={logos} origin={env.publicSiteUrl.replace(/\/$/, "")} today={new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })} />
      </div>
    </>
  );
}

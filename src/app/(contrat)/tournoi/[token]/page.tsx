import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TournamentLive } from "@/components/tournament-live";
import { getCurrentAdminRole } from "@/lib/admin-auth";
import { getFollow } from "@/lib/hosted-tournament-repo";

export const metadata: Metadata = { title: "Tournoi en direct | New Valkyria", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Suivre un tournoi : horaire, scores, classements. Fermée au public tant que JP ne l'ouvre pas (JP, 24 déc. 2026). */
export default async function FollowPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await getFollow(token, ["admin", "gerante"].includes((await getCurrentAdminRole()) ?? ""));
  if (!view) notFound();
  return <TournamentLive initial={view} token={token} table={false} />;
}

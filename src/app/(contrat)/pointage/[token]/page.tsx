import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TournamentLive } from "@/components/tournament-live";
import { getCurrentAdminRole } from "@/lib/admin-auth";
import { getScoring } from "@/lib/hosted-tournament-repo";

export const metadata: Metadata = { title: "Pointage | New Valkyria", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** La table de pointage d'un parent bénévole : son terrain, le score, c'est tout. */
export default async function ScoringPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await getScoring(token, ["admin", "gerante"].includes((await getCurrentAdminRole()) ?? ""));
  if (!s) notFound();
  if (!s.openNow) return <p style={{ fontSize: "1.1rem" }}>Le pointage de « {s.view.name} » ouvre la veille du tournoi. Gardez ce lien.</p>;
  return <TournamentLive initial={s.view} token={token} table />;
}

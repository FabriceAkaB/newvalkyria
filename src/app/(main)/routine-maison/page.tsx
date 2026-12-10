import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/container";
import { RoutineMagnetForm } from "@/components/routine-magnet-form";
import { MAGNET_TITLE } from "@/lib/content-machine";
import { getHomeRoutine } from "@/lib/content-machine-repo";
import { parseSourceParam } from "@/lib/trial-invite";

export const metadata: Metadata = {
  title: "Routine de ball mastery de 10 minutes à la maison | New Valkyria",
  description: "10 gestes de ball mastery, une minute chacun, à faire dans le salon avec un ballon. La routine des filles de New Valkyria, école de soccer pour filles des Laurentides.",
  alternates: { canonical: "/routine-maison" }
};
export const dynamic = "force-dynamic";

/** L'aimant à prospects ($100M Leads, JP 10 déc. 2026) : le courriel du parent contre la routine de 10 minutes. */
export default async function RoutineMaisonPage({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const sp = await searchParams;
  const routine = await getHomeRoutine().catch(() => []);
  const source = parseSourceParam(sp.source);
  const card = { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16, padding: "1.3rem", position: "relative" as const };
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="insc-hero-inner">
          <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Gratuit · pour les filles de 6 à 14 ans</p>
          <h1 className="insc-hero-title">{MAGNET_TITLE}</h1>
          <p className="insc-hero-sub">
            Un ballon, un petit espace, 10 minutes. Les gestes que nos joueuses font au début de chaque pratique, à refaire 3 ou 4 fois par semaine à la maison. Laissez votre courriel : la routine s&apos;affiche ici et vous la recevez par courriel.
          </p>
        </div>
      </Container>
      <Container className="max-w-2xl">
        <div style={card}>
          <RoutineMagnetForm initialSource={source} routine={routine} />
        </div>
        <p className="insc-hero-sub" style={{ marginTop: "1.2rem" }}>
          Elle aimerait essayer une vraie pratique avec des filles de son âge ? <Link href="/inscription/essai" style={{ textDecoration: "underline" }}>L&apos;essai est gratuit.</Link>
        </p>
      </Container>
    </section>
  );
}

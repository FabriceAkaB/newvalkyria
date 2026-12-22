import type { Metadata } from "next";

import { Container } from "@/components/container";
import { TrialQuiz } from "@/components/trial-quiz";
import { QC_CITIES } from "@/lib/club-map-core";
import { dayOptions, getQuizActivities, torontoDay } from "@/lib/trial-quiz-repo";

export const metadata: Metadata = {
  title: "Trouver le bon groupe de soccer pour votre fille | New Valkyria",
  description: "En une minute : le groupe qui correspond à l'âge et au niveau de votre fille, le gymnase le plus proche et une date d'essai gratuit. École de soccer 100 % filles.",
  alternates: { canonical: "/trouver-son-groupe" }
};
export const dynamic = "force-dynamic";

/** Le quiz d'une minute (JP, 22 déc. 2026) : chaque famille repart avec un parcours clair et une vraie date d'essai. */
export default async function TrouverSonGroupePage() {
  // Horaire illisible : la famille laisse quand même ses coordonnées, sans date inventée.
  const acts = await getQuizActivities().catch((e) => (console.error("quiz : horaire illisible", e), []));
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="insc-hero-inner">
          <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Gratuit · 1 minute</p>
          <h1 className="insc-hero-title">Trouvez le bon groupe pour votre fille</h1>
          <p className="insc-hero-sub">Quelques questions, et vous repartez avec son groupe, le gymnase le plus proche et une date d&apos;essai.</p>
        </div>
        <TrialQuiz acts={acts} days={dayOptions(acts)} cities={QC_CITIES.map((c) => c.name)} today={torontoDay()} />
      </Container>
    </section>
  );
}

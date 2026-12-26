import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/container";
import { TrialQuiz } from "@/components/trial-quiz";
import { QC_CITIES } from "@/lib/club-map-core";
import { getSiteQuotes } from "@/lib/family-reviews-repo";
import { dayOptions, getQuizActivities, torontoDay } from "@/lib/trial-quiz-repo";

const TITLE = "New Valkyria | Essai gratuit pour votre fille";
const DESCRIPTION = "Votre fille s'entraîne juste avec des filles, dans le groupe de son âge et de son niveau. Son groupe et sa date d'essai en une minute.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: "noindex",
  openGraph: { title: TITLE, description: DESCRIPTION, images: [{ url: "/brand/google/2-photo-toutes-les-filles.jpg", width: 2000, height: 996 }] }
};
export const dynamic = "force-dynamic";

/** Le tunnel direct de l'académie (JP, 25 déc. 2026) : pour qui veut aller droit à New Valkyria, sans passer par la page
 *  de JP Coach. Sans menu, une seule action : les coordonnées, puis le quiz « Trouver son groupe ». Filles seulement. */
export default async function AcademiePage() {
  const [acts, quotes] = await Promise.all([
    getQuizActivities().catch((e) => (console.error("tunnel de l'académie : horaire illisible", e), [])),
    getSiteQuotes(20).catch(() => [])
  ]);
  return (
    <main style={{ paddingBottom: 48 }}>
      <Image src="/brand/google/2-photo-toutes-les-filles.jpg" alt="Les filles de New Valkyria réunies sur le terrain" width={2000} height={996} priority sizes="100vw" style={{ width: "100%", height: "min(52vw, 340px)", objectFit: "cover", objectPosition: "50% 45%" }} />
      <Container className="max-w-2xl">
        <div style={{ display: "grid", gap: 10, justifyItems: "center", textAlign: "center", marginTop: -44, position: "relative" }}>
          <Image src="/logo.png" alt="New Valkyria" width={88} height={88} style={{ height: 88, width: "auto" }} />
          <h1 className="insc-hero-title" style={{ margin: 0 }}>Le bon groupe pour votre fille</h1>
          <p className="insc-hero-sub" style={{ margin: 0 }}>Juste entre filles, avec des coachs qui la connaissent. Un premier essai gratuit.</p>
        </div>
        <TrialQuiz contactFirst acts={acts} days={dayOptions(acts)} cities={QC_CITIES.map((c) => c.name)} today={torontoDay()} />
        {quotes.length ? (
          <section aria-label="Ce que disent les parents" style={{ display: "grid", gap: 12, marginTop: 28 }}>
            {quotes.filter((q) => q.quote.length <= 190).slice(0, 2).map((q) => (
              <figure key={q.id} style={{ margin: 0, padding: "1rem 1.2rem", borderRadius: 14, background: "rgba(255,255,255,0.05)", color: "#fff" }}>
                <blockquote style={{ margin: 0 }}>« {q.quote} »</blockquote>
                <figcaption style={{ marginTop: 6, color: "rgba(255,255,255,0.75)" }}>{q.name}</figcaption>
              </figure>
            ))}
          </section>
        ) : null}
        <p style={{ marginTop: 28, textAlign: "center", color: "rgba(255,255,255,0.75)" }}>
          New Valkyria est réservée aux filles. Pour un gars, <Link href="/jp" style={{ textDecoration: "underline", color: "#fff" }}>écrivez à JP Coach</Link>.
        </p>
      </Container>
    </main>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/container";
import { SeoTrialCta } from "@/components/seo-city-parts";
import { breadcrumbJsonLd } from "@/lib/organization-jsonld";
import { SEO_CITIES } from "@/lib/seo-cities";
import heroImg from "@/content/image/photos/homepage-team-huddle.jpg";

// Page « Nous joindre » (JP, 10 déc. 2026) : une des pages que Google montre sous le résultat principal
// (liens de site). Mêmes heures et réseaux que la fiche Google ; jamais d'adresse personnelle.
export const metadata: Metadata = {
  title: "Nous joindre | New Valkyria, soccer pour filles dans les Laurentides",
  description: "Écrivez à New Valkyria, l'école de soccer pour filles de Sainte-Thérèse, Blainville, Prévost et Terrebonne : info@newvalkyria.com, tous les jours de 5 h à minuit.",
  alternates: { canonical: "/contact" }
};

const ROWS: [string, React.ReactNode][] = [
  ["Courriel", <a key="m" href="mailto:info@newvalkyria.com" style={{ color: "var(--color-accent-soft)" }}>info@newvalkyria.com</a>],
  ["Heures", "Tous les jours, de 5 h à minuit. Réponse le jour même la plupart du temps."],
  ["Essai gratuit", <Link key="e" href="/inscription/essai" style={{ color: "var(--color-accent-soft)" }}>Réserver une pratique d&apos;essai</Link>],
  ["Inscription", <Link key="i" href="/inscription" style={{ color: "var(--color-accent-soft)" }}>Inscrire ma fille</Link>],
  [
    "Réseaux",
    <span key="r">
      <a href="https://www.instagram.com/new_valkyria" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent-soft)" }}>Instagram</a>
      {" · "}
      <a href="https://www.facebook.com/profile.php?id=61578578825876" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent-soft)" }}>Facebook</a>
      {" · "}
      <a href="https://tiktok.com/@newvalkyria" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-accent-soft)" }}>TikTok</a>
    </span>
  ]
];

export default function ContactPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name: "Nous joindre", path: "/contact" }])) }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "ContactPage", name: "Nous joindre", url: "https://www.newvalkyria.com/contact" }) }}
      />

      <section className="page-hero" style={{ minHeight: "420px" }}>
        <Image src={heroImg} alt="Pratique de soccer pour filles New Valkyria" fill priority className="object-cover object-center" />
        <div className="page-hero-overlay" />
        <div className="page-hero-content w-full">
          <Container>
            <span className="nv-label">Soccer pour filles · Laurentides et Lanaudière</span>
            <h1 className="page-hero-title">Nous joindre</h1>
            <p className="page-hero-sub">Une question sur un groupe, un horaire ou l&apos;essai gratuit ? On vous répond vite.</p>
          </Container>
        </div>
      </section>

      <section className="nv-section-band-dark">
        <Container>
          <div style={{ display: "grid", gap: "0.75rem", maxWidth: "46rem" }}>
            {ROWS.map(([k, v]) => (
              <div key={k} style={{ display: "grid", gridTemplateColumns: "8rem 1fr", gap: "1rem", padding: "1rem 0", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                <span style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.18em", color: "var(--color-accent-soft)", paddingTop: "0.2rem" }}>{k}</span>
                <span style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.78)", lineHeight: 1.6 }}>{v}</span>
              </div>
            ))}
          </div>

          <h2 className="nv-heading" style={{ marginTop: "3rem" }}>Où on s&apos;entraîne</h2>
          <div style={{ display: "grid", gap: "0.75rem", maxWidth: "46rem", marginTop: "1rem" }}>
            {SEO_CITIES.map((c) => (
              <div key={c.slug} style={{ padding: "0.9rem 0", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                <Link href={`/soccer-filles/${c.slug}`} style={{ color: "#fff", fontWeight: 600 }}>Soccer pour filles à {c.name}</Link>
                <p style={{ fontSize: "0.88rem", color: "rgba(255,255,255,0.6)", lineHeight: 1.6, marginTop: "0.25rem" }}>
                  {c.venue}, {c.address}, {c.when}.
                </p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <SeoTrialCta />
    </>
  );
}

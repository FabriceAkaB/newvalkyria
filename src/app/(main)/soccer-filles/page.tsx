import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/container";
import { ParentQuotes } from "@/components/parent-quotes";
import { SeoFaq, SeoPromises, SeoTrialCta } from "@/components/seo-city-parts";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/organization-jsonld";
import { SEO_CITIES } from "@/lib/seo-cities";
import { NEAR_TOWNS, SEO_REGIONS } from "@/lib/seo-regions";
import { faqItems } from "@/lib/site-content";
import heroImg from "@/content/image/photos/inscription-cta-547.jpg";

export const metadata: Metadata = {
  title: "École de soccer pour filles, Laurentides et Lanaudière",
  description:
    "École de soccer 100 % filles de 8 à 14 ans à Sainte-Thérèse, Blainville, Prévost et Terrebonne : petits groupes, ballon au pied, progression suivie. Essai gratuit.",
  alternates: { canonical: "/soccer-filles" }
};

export const revalidate = 3600;

export default function SoccerFillesPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faqItems)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name: "Soccer pour filles", path: "/soccer-filles" }])) }} />

      <section className="page-hero" style={{ minHeight: "520px" }}>
        <Image src={heroImg} alt="Les joueuses de l'école de soccer New Valkyria" fill priority className="object-cover object-center" />
        <div className="page-hero-overlay" />
        <div className="page-hero-content w-full">
          <Container>
            <span className="nv-label">École de soccer pour filles</span>
            <h1 className="page-hero-title">Soccer pour filles<br />Laurentides et Lanaudière</h1>
            <p className="page-hero-sub">
              New Valkyria est une école de soccer 100 % filles pour les joueuses de 8 à 14 ans, à Sainte-Thérèse, Blainville, Prévost et Terrebonne.
            </p>
          </Container>
        </div>
      </section>

      <section className="nv-section-band-dark">
        <Container>
          <span className="nv-label">Pourquoi New Valkyria</span>
          <h2 className="nv-heading">Un soccer pensé pour les filles</h2>
          <p style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.62)", lineHeight: 1.7, maxWidth: "60ch" }}>
            Les filles progressent plus quand l&apos;entraînement est fait pour elles. Ici, pas de grand groupe mixte où elles attendent leur tour : des groupes de filles du même âge, beaucoup de touches de ballon et un suivi écrit de leur progression.
          </p>
          <SeoPromises />
        </Container>
      </section>

      <section className="nv-section-band-mid">
        <Container>
          <span className="nv-label">Nos villes</span>
          <h2 className="nv-heading">Près de chez vous</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1rem", marginTop: "2rem" }}>
            {SEO_CITIES.map((c) => (
              <Link key={c.slug} href={`/soccer-filles/${c.slug}`} style={{ display: "block", padding: "1.5rem", borderRadius: "1rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", textDecoration: "none" }}>
                <p style={{ fontSize: "0.62rem", textTransform: "uppercase", letterSpacing: "0.2em", color: "var(--color-accent-soft)", margin: "0 0 0.5rem" }}>{c.region}</p>
                <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.6rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "#fff", margin: "0 0 0.5rem" }}>Soccer pour filles à {c.name}</h3>
                <p style={{ fontSize: "0.88rem", color: "rgba(255,255,255,0.62)", lineHeight: 1.6, margin: 0 }}>{c.venue}, {c.when}.</p>
                <p style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.4)", margin: "0.75rem 0 0" }}>Aussi pour : {c.nearby.join(", ")}</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="nv-section-band-dark">
        <Container>
          <span className="nv-label">Votre ville n&apos;est pas là ?</span>
          <h2 className="nv-heading">Toute la région</h2>
          <p style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.72)", lineHeight: 1.8, maxWidth: "60ch" }}>
            {SEO_REGIONS.map((r, i) => <span key={r.slug}>{i ? " · " : ""}<Link href={`/soccer-filles/${r.slug}`} style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>Soccer pour filles {r.in}</Link></span>)}
            {" · "}<Link href="/academie-soccer-rive-nord" style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>Académie de soccer sur la Rive-Nord</Link>{" · "}<Link href="/camp-soccer-filles" style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>Camp de soccer pour filles, été 2027</Link>
            {NEAR_TOWNS.map((t) => <span key={t.slug}>{" · "}<Link href={`/soccer-filles/${t.slug}`} style={{ color: "var(--color-accent-soft)" }}>{t.name}</Link></span>)}
          </p>
        </Container>
      </section>

      <ParentQuotes />
      <SeoTrialCta />
      <SeoFaq items={faqItems} />
      <section className="nv-section-band-dark">
        <Container>
          <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.55)" }}>
            À lire aussi : <Link href="/blogue" style={{ color: "var(--color-accent-soft)" }}>nos conseils aux parents sur le soccer pour filles</Link>
          </p>
        </Container>
      </section>
    </>
  );
}

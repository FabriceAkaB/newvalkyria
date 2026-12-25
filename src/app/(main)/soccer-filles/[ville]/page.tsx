import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/container";
import { SeoFaq, SeoPromises, SeoTrialCta } from "@/components/seo-city-parts";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/organization-jsonld";
import { NearTownPage, RegionPage } from "@/components/seo-region-pages";
import { SEO_CITIES, cityBySlug, cityFaq } from "@/lib/seo-cities";
import { nearTownBySlug, regionBySlug, REGION_SLUGS } from "@/lib/seo-regions";
import heroImg from "@/content/image/photos/homepage-team-huddle.jpg";

/** Les prochaines pratiques se relisent chaque heure. */
export const revalidate = 3600;

export function generateStaticParams() {
  return [...SEO_CITIES.map((c) => c.slug), ...REGION_SLUGS].map((ville) => ({ ville }));
}

export async function generateMetadata({ params }: { params: Promise<{ ville: string }> }): Promise<Metadata> {
  const { ville } = await params;
  const other = regionBySlug(ville) ?? nearTownBySlug(ville);
  if (other) return { title: other.title, description: other.description, alternates: { canonical: `/soccer-filles/${ville}` } };
  const city = cityBySlug(ville);
  if (!city) return {};
  return {
    title: city.seoTitle ?? `Soccer pour filles à ${city.name} | École New Valkyria`,
    description: city.seoDescription ?? `Soccer pour filles de 8 à 14 ans à ${city.name} : ${city.venue}, ${city.when}. Petits groupes 100 % filles, progression suivie. Essai gratuit.`,
    alternates: { canonical: `/soccer-filles/${city.slug}` }
  };
}

export default async function SoccerFillesVillePage({ params }: { params: Promise<{ ville: string }> }) {
  const { ville } = await params;
  const region = regionBySlug(ville);
  if (region) return <RegionPage region={region} />;
  const town = nearTownBySlug(ville);
  if (town) return <NearTownPage town={town} />;
  const city = cityBySlug(ville);
  if (!city) notFound();
  const faq = cityFaq(city);
  const others = SEO_CITIES.filter((c) => c.slug !== city.slug);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faq)) }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name: "Soccer pour filles", path: "/soccer-filles" }, { name: city.name, path: `/soccer-filles/${city.slug}` }])) }}
      />

      <section className="page-hero" style={{ minHeight: "480px" }}>
        <Image src={heroImg} alt={`Pratique de soccer pour filles New Valkyria`} fill priority className="object-cover object-center" />
        <div className="page-hero-overlay" />
        <div className="page-hero-content w-full">
          <Container>
            <span className="nv-label">{city.region}</span>
            <h1 className="page-hero-title">Soccer pour filles<br />à {city.name}</h1>
            <p className="page-hero-sub">École de soccer 100 % filles pour les joueuses de 8 à 14 ans. Essai gratuit.</p>
          </Container>
        </div>
      </section>

      <section className="nv-section-band-dark">
        <Container>
          <span className="nv-label">Où et quand</span>
          <h2 className="nv-heading">Nos pratiques à {city.name}</h2>
          <div style={{ display: "grid", gap: "0.75rem", maxWidth: "46rem", marginTop: "1.5rem" }}>
            {[
              ["Lieu", `${city.venue}, ${city.address}`],
              ["Quand", city.when.charAt(0).toUpperCase() + city.when.slice(1)],
              ["Pour qui", "Filles de 8 à 14 ans, par année de naissance, groupes réguliers et avancés"],
              ["Au programme", city.what]
            ].map(([k, v]) => (
              <div key={k} style={{ display: "grid", gridTemplateColumns: "8rem 1fr", gap: "1rem", padding: "1rem 0", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                <span style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.18em", color: "var(--color-accent-soft)", paddingTop: "0.2rem" }}>{k}</span>
                <span style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.78)", lineHeight: 1.6 }}>{v}</span>
              </div>
            ))}
          </div>
          <p style={{ fontSize: "0.88rem", color: "rgba(255,255,255,0.5)", lineHeight: 1.6, marginTop: "1.5rem", maxWidth: "60ch" }}>
            L&apos;horaire exact de chaque groupe est confirmé à l&apos;inscription. Les familles de {city.nearby.join(", ")} sont aussi les bienvenues.
          </p>
          {city.season ? (
            <div style={{ marginTop: "2.5rem", maxWidth: "46rem" }}>
              <h2 className="nv-heading">{city.season.title}</h2>
              <p style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.72)", lineHeight: 1.7 }}>
                {city.season.text}{" "}
                <Link href="/inscription" style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>Voir les programmes et s&apos;inscrire</Link>
              </p>
            </div>
          ) : null}
          <SeoPromises />
        </Container>
      </section>

      <SeoTrialCta city={city.name} />
      <SeoFaq items={faq} title={`Soccer pour filles à ${city.name} : vos questions`} />

      <section className="nv-section-band-dark">
        <Container>
          <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.55)" }}>
            Aussi :{" "}
            {others.map((c, i) => (
              <span key={c.slug}>
                <Link href={`/soccer-filles/${c.slug}`} style={{ color: "var(--color-accent-soft)" }}>soccer pour filles à {c.name}</Link>
                {i < others.length - 1 ? " · " : ""}
              </span>
            ))}
            {" · "}
            <Link href="/soccer-filles" style={{ color: "var(--color-accent-soft)" }}>toutes nos villes</Link>
          </p>
        </Container>
      </section>
    </>
  );
}

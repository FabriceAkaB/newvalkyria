import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/container";
import { SeoFaq } from "@/components/seo-city-parts";
import heroImg from "@/content/image/photos/homepage-team-huddle.jpg";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/organization-jsonld";
import type { FAQItem } from "@/types/contracts";

/** Une page qui répond à une vraie recherche de parent (académie de la Rive-Nord, camp d'été). Faits de l'école seulement. */
export function SeoTopicPage({ path, name, label, title, sub, sections, faq, faqTitle, children }: { path: string; name: string; label: string; title: [string, string]; sub: string; sections: { title: string; text: string[]; list?: string[] }[]; faq: FAQItem[]; faqTitle: string; children?: React.ReactNode }) {
  const body = { fontSize: "1rem", color: "rgba(255,255,255,0.78)", lineHeight: 1.7, maxWidth: "62ch", margin: "0 0 1rem" } as const;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faq)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name, path }])) }} />
      <section className="page-hero" style={{ minHeight: "480px" }}>
        <Image src={heroImg} alt="Pratique de soccer pour filles New Valkyria" fill priority className="object-cover object-center" />
        <div className="page-hero-overlay" />
        <div className="page-hero-content w-full">
          <Container>
            <span className="nv-label">{label}</span>
            <h1 className="page-hero-title">{title[0]}<br />{title[1]}</h1>
            <p className="page-hero-sub">{sub}</p>
          </Container>
        </div>
      </section>
      <section className="nv-section-band-dark">
        <Container>
          {sections.map((s, i) => (
            <div key={s.title} style={{ marginTop: i ? "2.5rem" : 0 }}>
              <h2 className="nv-heading">{s.title}</h2>
              {s.text.map((t) => <p key={t} style={body}>{t}</p>)}
              {s.list ? <ul style={{ ...body, paddingLeft: "1.2rem", listStyle: "disc" }}>{s.list.map((t) => <li key={t} style={{ marginBottom: "0.4rem" }}>{t}</li>)}</ul> : null}
            </div>
          ))}
        </Container>
      </section>
      {children}
      <SeoFaq items={faq} title={faqTitle} />
      <section className="nv-section-band-dark"><Container><p style={body}>Aussi : <Link href="/soccer-filles" style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>nos villes</Link> · <Link href="/methode" style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>notre méthode</Link> · <Link href="/avis-des-parents" style={{ color: "var(--color-accent-soft)", textDecoration: "underline" }}>les avis des parents</Link></p></Container></section>
    </>
  );
}

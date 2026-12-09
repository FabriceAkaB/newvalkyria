import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/container";
import { BLOG_POSTS, formatPostDate, postBySlug } from "@/lib/blog-posts";
import { breadcrumbJsonLd } from "@/lib/organization-jsonld";
import { SEO_CITIES } from "@/lib/seo-cities";

export function generateStaticParams() {
  return BLOG_POSTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = postBySlug((await params).slug);
  if (!post) return {};
  return {
    title: `${post.title} | New Valkyria`,
    description: post.description,
    alternates: { canonical: `/blogue/${post.slug}` },
    openGraph: { type: "article", title: post.title, description: post.description, publishedTime: post.publishedOn }
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = postBySlug((await params).slug);
  if (!post) notFound();
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.publishedOn,
    dateModified: post.publishedOn,
    inLanguage: "fr-CA",
    mainEntityOfPage: `https://www.newvalkyria.com/blogue/${post.slug}`,
    image: "https://www.newvalkyria.com/equipe-new-valkyria.jpg",
    author: { "@type": "Organization", name: "New Valkyria", url: "https://www.newvalkyria.com/" },
    publisher: { "@type": "Organization", name: "New Valkyria", logo: { "@type": "ImageObject", url: "https://www.newvalkyria.com/logo-carre.png" } }
  };

  return (
    <article className="nv-section-band-dark" style={{ paddingTop: "9rem" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name: "Blogue", path: "/blogue" }, { name: post.title, path: `/blogue/${post.slug}` }])) }} />
      <Container className="max-w-3xl">
        <Link href="/blogue" style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.18em", color: "var(--color-accent-soft)", textDecoration: "none" }}>Blogue</Link>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(2rem, 5vw, 3.2rem)", textTransform: "uppercase", letterSpacing: "0.02em", color: "#fff", lineHeight: 1, margin: "1rem 0" }}>{post.title}</h1>
        <p style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.45)", margin: "0 0 2.5rem" }}>Publié le {formatPostDate(post.publishedOn)} · New Valkyria</p>
        {post.sections.map((s) => (
          <section key={s.heading} style={{ marginBottom: "2.25rem" }}>
            <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "#fff", margin: "0 0 0.85rem" }}>{s.heading}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} style={{ fontSize: "1rem", color: "rgba(255,255,255,0.72)", lineHeight: 1.8, margin: "0 0 1rem" }}>{p}</p>
            ))}
          </section>
        ))}
        <div style={{ padding: "1.75rem", borderRadius: "1rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", marginTop: "1rem" }}>
          <p style={{ fontFamily: "var(--font-display)", fontSize: "1.3rem", textTransform: "uppercase", color: "#fff", margin: "0 0 0.5rem" }}>Essai gratuit</p>
          <p style={{ fontSize: "0.92rem", color: "rgba(255,255,255,0.65)", lineHeight: 1.65, margin: "0 0 1rem" }}>
            Votre fille essaie une pratique avec son groupe d&apos;âge, sans engagement, à{" "}
            {SEO_CITIES.map((c, i) => (
              <span key={c.slug}>
                <Link href={`/soccer-filles/${c.slug}`} style={{ color: "var(--color-accent-soft)" }}>{c.name}</Link>
                {i < SEO_CITIES.length - 2 ? ", " : i === SEO_CITIES.length - 2 ? " ou " : ""}
              </span>
            ))}
            .
          </p>
          <Link href="/inscription/essai" className="inline-flex items-center rounded-lg bg-accent px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-accent-soft">Réserver l&apos;essai gratuit →</Link>
        </div>
      </Container>
    </article>
  );
}

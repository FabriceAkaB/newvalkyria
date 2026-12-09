import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/container";
import { BLOG_POSTS, formatPostDate } from "@/lib/blog-posts";

export const metadata: Metadata = {
  title: "Blogue : soccer pour filles, conseils aux parents | New Valkyria",
  description: "Conseils aux parents de joueuses de soccer de 8 à 14 ans : à quel âge commencer, pourquoi un groupe de filles, comment progresser l'hiver.",
  alternates: { canonical: "/blogue" }
};

export default function BlogIndexPage() {
  const posts = [...BLOG_POSTS].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
  return (
    <section className="nv-section-band-dark" style={{ paddingTop: "9rem" }}>
      <Container className="max-w-4xl">
        <span className="nv-label">Blogue</span>
        <h1 className="nv-heading">Le soccer pour filles, expliqué aux parents</h1>
        <div style={{ display: "flex", flexDirection: "column", marginTop: "2rem" }}>
          {posts.map((p) => (
            <Link key={p.slug} href={`/blogue/${p.slug}`} style={{ display: "block", padding: "1.75rem 0", borderBottom: "1px solid rgba(255,255,255,0.08)", textDecoration: "none" }}>
              <p style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.18em", color: "var(--color-accent-soft)", margin: "0 0 0.5rem" }}>{formatPostDate(p.publishedOn)}</p>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.6rem", textTransform: "uppercase", letterSpacing: "0.03em", color: "#fff", margin: "0 0 0.5rem", lineHeight: 1.05 }}>{p.title}</h2>
              <p style={{ fontSize: "0.92rem", color: "rgba(255,255,255,0.62)", lineHeight: 1.65, margin: 0 }}>{p.description}</p>
            </Link>
          ))}
        </div>
      </Container>
    </section>
  );
}

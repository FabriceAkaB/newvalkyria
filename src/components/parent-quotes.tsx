import Link from "next/link";

import { Container } from "@/components/container";
import { getSiteQuotes } from "@/lib/family-reviews-repo";

/** « Ce que disent les parents » (JP, 16 déc. 2026) : les avis du sondage du bulletin que le parent a autorisés sur le
 *  site et que JP a relus. Prénom du parent seulement, jamais d'enfant. Rien à montrer = la section n'apparaît pas. */
export async function ParentQuotes({ limit = 6, more = true }: { limit?: number; more?: boolean }) {
  const quotes = await getSiteQuotes(limit).catch(() => []);
  if (!quotes.length) return null;
  return (
    <section className="nv-section-band-mid">
      <Container>
        <span className="nv-label">Avis des parents</span>
        <h2 className="nv-heading">Ce que disent les parents</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1rem", marginTop: "2rem" }}>
          {quotes.map((q) => (
            <figure key={q.id} style={{ margin: 0, padding: "1.5rem", borderRadius: "1rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <blockquote style={{ margin: 0, fontSize: "0.98rem", lineHeight: 1.65, color: "rgba(255,255,255,0.86)" }}>« {q.quote} »</blockquote>
              <figcaption style={{ marginTop: "0.9rem", fontSize: "0.82rem", color: "var(--color-accent-soft)" }}>{q.name}, parent d&apos;une joueuse</figcaption>
            </figure>
          ))}
        </div>
        {more ? (
          <p style={{ marginTop: "1.5rem", fontSize: "0.9rem" }}>
            <Link href="/avis-des-parents" style={{ color: "var(--color-accent-soft)" }}>Lire tous les avis des parents</Link>
          </p>
        ) : null}
      </Container>
    </section>
  );
}

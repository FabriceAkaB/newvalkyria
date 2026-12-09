import Link from "next/link";

import { Container } from "@/components/container";
import { FaqAccordion } from "@/components/faq-accordion";
import type { FAQItem } from "@/types/contracts";

/** Morceaux partagés des pages « soccer pour filles » (hub et villes). */

export const SEO_PROMISES = [
  { title: "100 % filles", text: "Des groupes de filles du même âge, de 8 à 14 ans, classées par année de naissance." },
  { title: "Petits groupes", text: "Un éducateur pour 6 à 8 joueuses : chaque fille reçoit de vraies corrections." },
  { title: "Ballon au pied", text: "Technique, ball mastery, prise d'information et confiance dès la première minute." },
  { title: "Progression suivie", text: "Évaluation à chaque pratique, bulletin deux fois par saison, vidéos de progression." }
];

const card: React.CSSProperties = { padding: "1.5rem", borderRadius: "1rem", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" };

export function SeoPromises() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", marginTop: "2.5rem" }}>
      {SEO_PROMISES.map((p) => (
        <div key={p.title} style={card}>
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.25rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#fff", margin: "0 0 0.5rem" }}>{p.title}</h3>
          <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.65)", lineHeight: 1.65, margin: 0 }}>{p.text}</p>
        </div>
      ))}
    </div>
  );
}

export function SeoTrialCta({ city }: { city?: string }) {
  return (
    <section className="nv-section-band-mid">
      <Container>
        <div style={{ textAlign: "center", maxWidth: "40rem", margin: "0 auto" }}>
          <span className="nv-label">Essai gratuit</span>
          <h2 className="nv-heading">Votre fille essaie une pratique{city ? ` à ${city}` : ""}, gratuitement</h2>
          <p style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.62)", lineHeight: 1.7 }}>
            Une pratique complète avec son groupe d&apos;âge, sans engagement. Vous faites la demande en ligne et l&apos;équipe vous confirme la date.
          </p>
          <Link href="/inscription/essai" className="mt-6 inline-flex items-center rounded-lg bg-accent px-6 py-3 text-sm font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-accent-soft">
            Réserver l&apos;essai gratuit →
          </Link>
        </div>
      </Container>
    </section>
  );
}

export function SeoFaq({ items, title = "Questions fréquentes" }: { items: FAQItem[]; title?: string }) {
  return (
    <section className="nv-faq">
      <Container className="max-w-4xl">
        <span className="nv-label">FAQ</span>
        <h2 className="nv-heading">{title}</h2>
        <FaqAccordion items={items} />
      </Container>
    </section>
  );
}

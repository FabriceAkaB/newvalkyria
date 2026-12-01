import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ExternalLink, Mail, MapPin, ShoppingBag, ShieldCheck } from "lucide-react";

import { Container } from "@/components/container";
import { requireParentUserId } from "@/lib/parent-auth";

export const metadata: Metadata = { title: "Nous joindre | Espace famille", robots: "noindex" };
export const dynamic = "force-dynamic";

const QUESTIONS: { q: string; a: React.ReactNode }[] = [
  { q: "Ma fille sera absente ou en retard : où le dire ?", a: "Dans MonClubSportif, à l'activité, sous « Présences ». C'est possible en tout temps, même à la dernière minute." },
  { q: "Une pratique ou un match a-t-il lieu ?", a: "MonClubSportif fait foi : si l'activité y est et n'est pas marquée « annulée », elle a lieu." },
  { q: "Je ne vois pas les matchs, les factures ou les vidéos", a: <>Confirmez votre courriel dans <Link href="/compte/reglages" className="parent-link">Mon compte</Link>. C&apos;est ce qui nous assure que c&apos;est bien vous.</> },
  { q: "L'autre parent a inscrit ma fille", a: "Écrivez-nous avec le nom de votre fille et votre courriel : nous la relions à votre compte." },
  { q: "Où est le bulletin ?", a: <>Dans <Link href="/compte/progression" className="parent-link">Progression</Link>, deux fois par saison : à la mi-saison et à la fin de la saison.</> },
  { q: "Comment obtenir un reçu pour les impôts ?", a: <>Dans <Link href="/compte/factures" className="parent-link">Programmes et factures</Link> : chaque paiement a son reçu à imprimer.</> }
];

/** Nous joindre : le courriel de l'équipe, les liens utiles et les réponses aux questions qui reviennent. */
export default async function AidePage() {
  await requireParentUserId();
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="fam-hello">
          <p>Espace famille</p>
          <h1>Nous joindre</h1>
        </div>
        <ul className="fam-list">
          <li>
            <Mail aria-hidden strokeWidth={1.75} />
            <span><a href="mailto:info@newvalkyria.com" className="parent-link">info@newvalkyria.com</a><small>Une question, un paiement, un horaire : l&apos;équipe vous répond</small></span>
          </li>
          <li>
            <ExternalLink aria-hidden strokeWidth={1.75} />
            <span><a href="https://monclubsportif.com" target="_blank" rel="noopener noreferrer" className="parent-link">MonClubSportif</a><small>Calendrier officiel et présences</small></span>
          </li>
          <li>
            <ShoppingBag aria-hidden strokeWidth={1.75} />
            <span><Link href="/boutique" className="parent-link">Boutique</Link><small>Uniformes et accessoires</small></span>
          </li>
          <li>
            <MapPin aria-hidden strokeWidth={1.75} />
            <span><Link href="/compte/horaire" className="parent-link">Lieux des pratiques</Link><small>L&apos;adresse de chaque pratique est dans l&apos;Horaire</small></span>
          </li>
          <li>
            <ShieldCheck aria-hidden strokeWidth={1.75} />
            <span><Link href="/politique-confidentialite" className="parent-link">Vos renseignements</Link><small>Ce que nous gardons et vos droits (Loi 25)</small></span>
          </li>
        </ul>
        <h2 className="fam-h2">Questions fréquentes</h2>
        <div className="parent-card" style={{ padding: 0 }}>
          {QUESTIONS.map((x, i) => (
            <details key={x.q} style={{ borderTop: i ? "1px solid var(--adm-line)" : undefined }}>
              <summary style={{ minHeight: 48, padding: "12px 20px", display: "flex", gap: 12, alignItems: "center", cursor: "pointer", fontWeight: 600, listStyle: "none" }}>
                <span style={{ flex: 1 }}>{x.q}</span>
                <ChevronRight size={16} aria-hidden style={{ color: "var(--adm-text-3)", flex: "none" }} />
              </summary>
              <p className="parent-muted" style={{ margin: 0, padding: "0 20px 16px" }}>{x.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

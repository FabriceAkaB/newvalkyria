import { Images, Lock } from "lucide-react";
import type { Metadata } from "next";

import { Container } from "@/components/container";
import { requireParentUserId } from "@/lib/parent-auth";
import { getFamilyRegistrations } from "@/lib/parent-repo";
import { getFamilyGallery } from "@/lib/player-gallery-repo";

export const metadata: Metadata = { title: "Galerie photo | Espace famille", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Galerie photo de la famille : ses filles seulement. Verrouillée tant que l'académie ne l'a pas ouverte. */
export default async function FamilyGalleryPage() {
  const userId = await requireParentUserId();
  const girls = await getFamilyGallery(await getFamilyRegistrations(userId));
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="fam-hello">
          <p>Ses photos de la saison</p>
          <h1>Galerie photo</h1>
        </div>
        {girls.length === 0 ? <div className="parent-card"><p className="parent-muted" style={{ margin: 0 }}>La galerie de votre fille apparaîtra ici dès son inscription à la saison.</p></div> : null}
        {girls.map((g) => (
          <div key={g.firstName} style={{ marginBottom: "1.5rem" }}>
            <h2 className="fam-h2">{g.firstName}</h2>
            {!g.open ? (
              <div className="parent-card" style={{ textAlign: "center" }}>
                <Lock aria-hidden strokeWidth={1.75} style={{ color: "var(--adm-accent)", display: "block", margin: "0 auto" }} />
                <p style={{ margin: "0.5rem 0 0.25rem", fontWeight: 600 }}>Bientôt disponible</p>
                <p className="parent-muted" style={{ margin: 0 }}>
                  {g.count ? `${g.count} photo${g.count > 1 ? "s" : ""} de ${g.firstName} ${g.count > 1 ? "attendent" : "attend"} déjà ici. ` : ""}
                  Nous préparons sa galerie : ses photos aux pratiques et aux matchs, et ses affiches.
                </p>
              </div>
            ) : g.photos.length ? (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
                {g.photos.map((p) =>
                  p.url ? (
                    <li key={p.id}>
                      <a href={p.url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.kind === "affiche" ? `Affiche de ${g.firstName}` : `${g.firstName} en action`} loading="lazy" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 12, display: "block" }} />
                      </a>
                    </li>
                  ) : null
                )}
              </ul>
            ) : (
              <div className="parent-card" style={{ textAlign: "center" }}>
                <Images aria-hidden strokeWidth={1.75} style={{ display: "block", margin: "0 auto" }} />
                <p className="parent-muted" style={{ margin: "0.5rem 0 0" }}>Ses premières photos arrivent bientôt.</p>
              </div>
            )}
          </div>
        ))}
      </Container>
    </section>
  );
}

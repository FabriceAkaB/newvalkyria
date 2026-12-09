import { ArrowRight, Download, ExternalLink } from "lucide-react";
import Link from "next/link";

import { BallSketch, MatSketch, RaincoatSketch } from "@/components/merch-sketch";
import { requireAdmin } from "@/lib/admin-auth";
import { MERCH_ITEMS, MERCH_STATUSES } from "@/lib/merch";

export const metadata = { title: "Marchandisage, Création de contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Espace Marketing et création de contenu › Marchandisage (JP, 9 déc. 2026) : les articles aux couleurs de
 *  New Valkyria, de l'idée à la remise. Données : src/lib/merch.ts ; dessins : src/lib/merch-sketch.ts. */
export default async function MarchandisagePage() {
  await requireAdmin();
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1100, display: "grid", gap: 24 }}>
        <header>
          <p className="mda-eyebrow">Ce que nos filles portent, offert ou vendu</p>
          <h1 className="mda-h1">Marchandisage</h1>
          <p className="mda-lead">
            Chaque article aux couleurs de l&apos;école, du dessin à la remise. Les couleurs et le lettrage viennent de l&apos;
            <Link href="/admin/contenu/identite">identité visuelle</Link>.
          </p>
        </header>

        {MERCH_ITEMS.map((item) => {
          const step = MERCH_STATUSES.indexOf(item.status);
          return (
            <section key={item.id} className="mda-card" style={{ display: "grid", gap: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                <div>
                  <h2 className="mda-h2" style={{ fontSize: 20 }}>{item.name}</h2>
                  <p style={{ margin: 0, color: "var(--adm-text-2)", fontSize: 14 }}>{item.purpose}</p>
                </div>
                <ol style={{ display: "flex", gap: 6, listStyle: "none", margin: 0, padding: 0, flexWrap: "wrap" }} aria-label="Où en est l'article">
                  {MERCH_STATUSES.map((s, i) => (
                    <li
                      key={s}
                      style={{
                        fontSize: 12,
                        padding: "4px 10px",
                        borderRadius: 999,
                        background: i === step ? "var(--adm-accent)" : "var(--adm-surface-2)",
                        color: i === step ? "var(--adm-on-accent)" : i < step ? "var(--adm-text-2)" : "var(--adm-text-3)",
                        fontWeight: i === step ? 600 : 400
                      }}
                    >
                      {s}
                    </li>
                  ))}
                </ol>
              </div>

              {item.sketch === "impermeable" && item.colorways.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))", gap: 16 }}>
                  {item.colorways.flatMap((c) =>
                    (["face", "dos"] as const).map((side) => (
                      <figure key={c.name + side} style={{ margin: 0, background: "#F4F0F8", borderRadius: 12, padding: "16px 12px 10px", display: "grid", gap: 6 }}>
                        <RaincoatSketch c={c} side={side} />
                        <figcaption style={{ textAlign: "center", fontSize: 12, color: "#5B2A86", fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase" }}>
                          {c.name} · {side} · combinaison n° {c.combo}
                        </figcaption>
                      </figure>
                    ))
                  )}
                </div>
              )}

              {item.sketch === "tapis" && item.colorways.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: 16 }}>
                  {item.colorways.map((c) => (
                    <figure key={c.name} style={{ margin: 0, background: "#F4F0F8", borderRadius: 12, padding: 16, display: "grid", gap: 8 }}>
                      <MatSketch c={c} />
                      <figcaption style={{ textAlign: "center", fontSize: 12, color: "#5B2A86", fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase" }}>
                        {c.name} · vu de haut · combinaison n° {c.combo}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}

              {item.sketch === "ballon" && item.colorways.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 16 }}>
                  {item.colorways.map((c) =>
                    [
                      { bg: "#2F6B2F", label: "sur le gazon" },
                      { bg: "#5B2A86", label: "devant nos maillots" }
                    ].map((t) => (
                      <figure key={c.name + t.label} style={{ margin: 0, background: t.bg, borderRadius: 12, padding: 24, display: "grid", gap: 10, justifyItems: "center" }}>
                        <div style={{ width: "min(100%, 200px)" }}>
                          <BallSketch c={c} />
                        </div>
                        <figcaption style={{ fontSize: 12, color: "#FFFFFF", fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase" }}>
                          {c.name} · {t.label}
                        </figcaption>
                      </figure>
                    ))
                  )}
                </div>
              )}

              {item.specs.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 20 }}>
                  <div>
                    <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px", color: "var(--adm-text)" }}>Ce qu&apos;on veut</h3>
                    <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14, color: "var(--adm-text-2)" }}>
                      {item.specs.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  {item.steps.length > 0 && (
                    <div>
                      <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px", color: "var(--adm-text)" }}>Prochaines étapes</h3>
                      <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14, color: "var(--adm-text-2)" }}>
                        {item.steps.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}

              {(item.boards?.length || item.reference) && (
                <div style={{ display: "grid", gap: 10 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: "var(--adm-text)" }}>Planches à envoyer au fournisseur</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 12 }}>
                    {item.boards?.map((b) => (
                      <a key={b.src} href={b.src} download style={{ display: "grid", gap: 6, textDecoration: "none", color: "var(--adm-text-2)", fontSize: 13 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={b.src} alt={b.label} style={{ width: "100%", borderRadius: 10, border: "1px solid var(--adm-line)" }} />
                        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                          <Download size={14} aria-hidden /> {b.label}
                        </span>
                      </a>
                    ))}
                    {item.reference && (
                      <a href={item.reference} download style={{ display: "grid", gap: 6, textDecoration: "none", color: "var(--adm-text-2)", fontSize: 13 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.reference} alt="Modèle de départ du fournisseur" style={{ width: "100%", maxHeight: 220, objectFit: "contain", borderRadius: 10, border: "1px solid var(--adm-line)", background: "#fff" }} />
                        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                          <Download size={14} aria-hidden /> Modèle de départ (fournisseur)
                        </span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {item.supplierUrl && (
                <a href={item.supplierUrl} target="_blank" rel="noopener noreferrer" className="admin-btn-ghost" style={{ justifySelf: "start", display: "inline-flex", gap: 6, alignItems: "center" }}>
                  Fiche du fournisseur <ExternalLink size={14} aria-hidden />
                </a>
              )}

              {item.link && (
                <Link href={item.link.href} className="admin-btn-ghost" style={{ justifySelf: "start", display: "inline-flex", gap: 6, alignItems: "center" }}>
                  {item.link.label} <ArrowRight size={14} aria-hidden />
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

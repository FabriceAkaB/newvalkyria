import { Download } from "lucide-react";

import { BrandCopy } from "@/components/brand-copy";
import { requireAdmin } from "@/lib/admin-auth";
import {
  ACCOUNT_KITS,
  BRAND_BENCHMARK,
  BRAND_COLORS,
  BRAND_FONTS,
  BRAND_IMAGES,
  BRAND_PROMISE,
  BRAND_RULES,
  BRAND_SENTENCE
} from "@/lib/brand-identity";
import { rune, runeWidth } from "@/lib/valkyria-rune";

export const metadata = { title: "Identité visuelle, Création de contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

const IMG = (f: string) => `/brand/reseaux/${f}`;

/** Un mot en lettrage Valkyria Rune, dessiné en SVG (aucune police à charger). */
function Rune({ text, size, color = "currentColor" }: { text: string; size: number; color?: string }) {
  const sw = size * 0.15;
  const w = runeWidth(text) * (size / 10) + sw * 2;
  const h = size + sw * 2 + size * 0.35;
  return (
    <svg width={Math.round(w)} height={Math.round(h)} viewBox={`0 0 ${Math.round(w)} ${Math.round(h)}`} style={{ maxWidth: "100%", height: "auto", display: "block" }} aria-label={text} role="img">
      <g dangerouslySetInnerHTML={{ __html: rune(text, { x: sw, y: sw + size * 0.3, size, color }) }} />
    </svg>
  );
}

const lightText = (hex: string) => ["#FFFFFF", "#C8AAE0", "#B090C8"].includes(hex.toUpperCase());

/** Espace Marketing et création de contenu › Identité visuelle (JP, 9 déc. 2026, P3.2.10) : la charte au complet,
 *  le texte de chaque compte prêt à copier et les images de marque prêtes à déposer. Source : brand-identity.ts. */
export default async function IdentitePage() {
  await requireAdmin();
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1100, display: "grid", gap: 24 }}>
        <header>
          <p className="mda-eyebrow">Tout ce qui fait qu&apos;on reconnaît New Valkyria</p>
          <h1 className="mda-h1">Identité visuelle</h1>
          <p className="mda-lead">
            Couleurs, polices, lettrage, règles, le texte de chaque réseau et les images prêtes à déposer. Toute image ou publication de l&apos;école part
            d&apos;ici.
          </p>
        </header>

        {/* Héros : le lettrage sur la nuit */}
        <section style={{ background: "#09070E", color: "#fff", borderRadius: "var(--adm-radius)", padding: "36px 24px", display: "grid", justifyItems: "center", gap: 14, textAlign: "center" }}>
          <Rune text="NEW VALKYRIA" size={56} color="#FFFFFF" />
          <p style={{ margin: 0, color: "#C8AAE0", fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", fontSize: 14 }}>{BRAND_SENTENCE}</p>
        </section>

        {/* La promesse */}
        <section className="mda-card">
          <h2 className="mda-h2">La promesse (équation de valeur d&apos;Alex Hormozi)</h2>
          <p style={{ color: "var(--adm-text-2)", margin: "0 0 16px", fontSize: 14 }}>
            Chaque bio, couverture et publication épinglée en reprend au moins deux morceaux et finit par l&apos;essai gratuit.
          </p>
          <div style={{ display: "grid", gap: 12 }}>
            {BRAND_PROMISE.map((p) => (
              <div key={p.label} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "2px 16px", alignItems: "baseline" }}>
                <span style={{ fontSize: 13, color: "var(--adm-text-3)" }}>{p.label}</span>
                <span style={{ fontSize: 15, color: "var(--adm-text)" }}>{p.text}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Couleurs */}
        <section className="mda-card">
          <h2 className="mda-h2">Couleurs</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12, marginTop: 12 }}>
            {BRAND_COLORS.map((c) => (
              <div key={c.hex} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ background: c.hex, height: 84, display: "flex", alignItems: "flex-end", padding: 10, color: lightText(c.hex) ? "#09070E" : "#FFFFFF", fontWeight: 600, fontSize: 13 }}>
                  {c.hex}
                </div>
                <div style={{ padding: 12, display: "grid", gap: 6 }}>
                  <strong style={{ fontSize: 14, color: "var(--adm-text)" }}>{c.name}</strong>
                  <span style={{ fontSize: 13, color: "var(--adm-text-2)" }}>{c.role}</span>
                  <BrandCopy text={c.hex} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Polices et lettrage */}
        <section className="mda-card">
          <h2 className="mda-h2">Polices et lettrage</h2>
          <div style={{ background: "#09070E", borderRadius: 12, padding: 20, margin: "12px 0 16px", display: "grid", gap: 10, justifyItems: "start", overflowX: "auto" }}>
            <Rune text="ABCDEFGHIJKLM" size={30} color="#FFFFFF" />
            <Rune text="NOPQRSTUVWXYZ" size={30} color="#FFFFFF" />
            <Rune text="ÉÈÀÇ 0123456789 %" size={30} color="#C8AAE0" />
          </div>
          <div style={{ display: "grid", gap: 14 }}>
            {BRAND_FONTS.map((f) => (
              <div key={f.name} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "4px 16px" }}>
                <div>
                  <strong style={{ fontSize: 15, color: "var(--adm-text)" }}>{f.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--adm-text-3)" }}>{f.role}</div>
                </div>
                <div style={{ fontSize: 14, color: "var(--adm-text-2)" }}>
                  {f.usage}
                  <div style={{ fontSize: 12, color: "var(--adm-text-3)", marginTop: 4 }}>{f.source}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Règles */}
        <section className="mda-card">
          <h2 className="mda-h2">Règles</h2>
          <ol style={{ margin: "12px 0 0", paddingLeft: 20, display: "grid", gap: 8, fontSize: 14, color: "var(--adm-text)" }}>
            {BRAND_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
        </section>

        {/* Comptes */}
        <section style={{ display: "grid", gap: 16 }}>
          <div>
            <h2 className="mda-h2">Nos comptes, prêts à remplir</h2>
            <p style={{ color: "var(--adm-text-2)", margin: 0, fontSize: 14 }}>
              Chaque lien d&apos;essai porte le nom du réseau (?source=…) : le formulaire coche tout seul d&apos;où vient la famille, et « D&apos;où viennent nos
              familles » compte ce que chaque compte amène.
            </p>
          </div>
          {ACCOUNT_KITS.map((k) => (
            <article key={k.id} className="mda-card-flush">
              <div className="mda-card-head">
                <strong style={{ fontSize: 16, color: "var(--adm-text)" }}>{k.service}</strong>
                <a href={k.url} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: "var(--adm-accent)" }}>
                  Ouvrir le compte
                </a>
              </div>
              <div style={{ padding: 20, display: "grid", gap: 14 }}>
                {k.fields.map((f) => (
                  <div key={f.label} style={{ display: "grid", gap: 6, paddingBottom: 14, borderBottom: "1px solid var(--adm-line)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                      <span style={{ fontSize: 13, color: "var(--adm-text-3)" }}>
                        {f.label}
                        {f.limit ? ` · ${[...f.value].length} / ${f.limit} caractères` : ""}
                      </span>
                      <BrandCopy text={f.value} />
                    </div>
                    <span style={{ fontSize: 15, color: "var(--adm-text)", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{f.value}</span>
                  </div>
                ))}
                {k.extras.map((e) => (
                  <div key={e.label}>
                    <div style={{ fontSize: 13, color: "var(--adm-text-3)", marginBottom: 4 }}>{e.label}</div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--adm-text)", display: "grid", gap: 4 }}>
                      {e.items.map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </section>

        {/* Ce qu'on garde des meilleurs */}
        <section className="mda-card">
          <h2 className="mda-h2">Ce qu&apos;on garde des meilleurs</h2>
          <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
            {BRAND_BENCHMARK.map((b) => (
              <div key={b.who} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: "4px 16px" }}>
                <strong style={{ fontSize: 14, color: "var(--adm-text)" }}>{b.who}</strong>
                <span style={{ fontSize: 14, color: "var(--adm-text-2)" }}>{b.keep}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Images */}
        <section className="mda-card">
          <h2 className="mda-h2">Images prêtes à déposer</h2>
          <p style={{ color: "var(--adm-text-2)", margin: "0 0 12px", fontSize: 14 }}>
            Fabriquées par <code>node scripts/brand/make-social.ts</code> avec nos photos, nos couleurs et le lettrage. Pour une nouvelle image, on ajoute une ligne au
            script, jamais un montage à la main.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 14 }}>
            {BRAND_IMAGES.map((i) => (
              <figure key={i.file} style={{ margin: 0, border: "1px solid var(--adm-line)", borderRadius: 12, overflow: "hidden", display: "grid" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={IMG(i.file)} alt={i.label} loading="lazy" style={{ width: "100%", height: 180, objectFit: "cover", background: "#09070E" }} />
                <figcaption style={{ padding: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 13, color: "var(--adm-text)" }}>
                    {i.label}
                    <span style={{ display: "block", fontSize: 12, color: "var(--adm-text-3)" }}>{i.size}</span>
                  </span>
                  <a href={IMG(i.file)} download aria-label={`Télécharger ${i.label}`} className="admin-btn-ghost" style={{ minHeight: 36, display: "inline-flex", alignItems: "center", padding: "6px 10px" }}>
                    <Download size={15} aria-hidden />
                  </a>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

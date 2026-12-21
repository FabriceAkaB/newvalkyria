import Image from "next/image";

import { BrandCopy } from "@/components/brand-copy";
import { contrast, contrastLevel, hexToRgb, rgbToCmyk } from "@/lib/brand-color";
import {
  BRAND_AUDIENCE,
  BRAND_AUDIT,
  BRAND_COLORS,
  BRAND_COMBOS,
  BRAND_ELEMENTS,
  BRAND_FORBIDDEN_PAIRS,
  BRAND_INSIGHT,
  BRAND_LAYOUT,
  BRAND_PHOTO,
  BRAND_PRINCIPLES,
  BRAND_VOICE,
  JERSEY_NUMBER_RULES,
  JERSEY_TRACKING,
  TYPE_SCALE,
  brandTokensCss,
  type TypeStyle
} from "@/lib/brand-identity";
import { rune, runeWidth } from "@/lib/valkyria-rune";
import p1 from "@/content/image/photos/DSC05480.jpg";
import p2 from "@/content/image/photos/DSC02229.jpg";
import p3 from "@/content/image/photos/inscription-year-2015.jpg";
import p4 from "@/content/image/photos/homepage-team-huddle.jpg";
import p5 from "@/content/image/photos/HLT-mental.jpg";
import p6 from "@/content/image/photos/inscription-year-2016.jpg";

const NUIT = "#09070E";
const DISPLAY = "var(--font-display), Oswald, sans-serif";

/** Style d'un échantillon de police : passe par la classe nv-specimen (l'admin impose Inter partout ailleurs). */
function spec(font: string, upper = false, tracking = "normal"): { className: string; style: React.CSSProperties } {
  return { className: "nv-specimen", style: { ["--spec-font" as string]: font, ["--spec-tt" as string]: upper ? "uppercase" : "none", ["--spec-ls" as string]: tracking } };
}
const BLANC = "#FFFFFF";

/** Un texte en lettrage Valkyria Rune, dessiné en SVG (aucune police à charger). */
export function Rune({ text, size, color = "currentColor", tracking = 1.7 }: { text: string; size: number; color?: string; tracking?: number }) {
  const sw = size * 0.15;
  const w = Math.round(runeWidth(text, { tracking }) * (size / 10) + sw * 2);
  const h = Math.round(size + sw * 2 + size * 0.35);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ maxWidth: "100%", height: "auto", display: "block" }} aria-label={text} role="img">
      <g dangerouslySetInnerHTML={{ __html: rune(text, { x: sw, y: sw + size * 0.3, size, color, tracking }) }} />
    </svg>
  );
}

const lbl: React.CSSProperties = { fontSize: 12, color: "var(--adm-text-3)", textTransform: "uppercase", letterSpacing: ".08em", margin: 0 };
const card = "mda-card";
const ink = (hex: string) => (contrast(hex, NUIT) > contrast(hex, BLANC) ? NUIT : BLANC);
const fmtRatio = (r: number) => r.toFixed(1).replace(".", ",");

function Section({ n, title, lead, children }: { n: string; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section className={card} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <div>
        <p style={lbl}>{n}</p>
        <h2 className="mda-h2" style={{ marginTop: 4 }}>
          {title}
        </h2>
        {lead ? <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--adm-text-2)" }}>{lead}</p> : null}
      </div>
      {children}
    </section>
  );
}

function fontFamily(t: TypeStyle): string {
  if (t.font === "Oswald") return "var(--font-display), Oswald, sans-serif";
  if (t.font === "Barlow Semi Condensed") return "var(--font-body), 'Barlow Semi Condensed', sans-serif";
  return "Inter, system-ui, sans-serif";
}

const SAMPLE: Record<string, string> = {
  "Titre 1": "Votre fille plus confiante",
  "Titre 2": "Nos programmes",
  "Titre 3": "Comment se passe l'essai ?",
  Surtitre: "École de soccer 100 % filles",
  Texte: "Petits groupes, ballon au pied dès la première minute, bulletin de progression deux fois par saison.",
  "Petit texte": "Sainte-Thérèse · Prévost · Terrebonne · 8 à 14 ans",
  Bouton: "Essai gratuit",
  "Admin et espace famille": "Programmes et factures"
};

/** La charte précise (style « brand board ») : combinaisons, palette, typographie, éléments, photos, voix, mesures,
 *  codes et relevé du site. Tout vient de brand-identity.ts. */
export function BrandBook() {
  const css = brandTokensCss();
  return (
    <>
      {/* 01 Combinaisons */}
      <Section
        n="01 · Combinaisons de couleurs"
        title="On choisit une combinaison, jamais une couleur seule"
        lead="À la manière du Dictionary of Color Combinations de Sanzo Wada : chaque usage a sa combinaison numérotée de 2, 3 ou 4 couleurs, avec la part de chacune. On écrit « combinaison n° 5 » dans une demande de visuel."
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 230px), 1fr))", gap: 12 }}>
          {BRAND_COMBOS.map((c) => {
            const r = contrast(c.text.fg, c.text.bg);
            return (
              <article key={c.n} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, overflow: "hidden", display: "grid" }}>
                <div style={{ display: "flex", height: 92 }}>
                  {c.colors.map((x) => (
                    <div key={x.hex} title={`${x.hex} · ${x.share} %`} style={{ background: x.hex, flex: `${x.share} 0 0`, boxShadow: x.hex === BLANC ? "inset 0 0 0 1px var(--adm-line)" : undefined }} />
                  ))}
                </div>
                <div style={{ padding: 12, display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                    <strong style={{ fontSize: 14, color: "var(--adm-text)" }}>
                      N° {c.n} · {c.name}
                    </strong>
                    <span style={{ fontSize: 12, color: "var(--adm-text-3)" }}>{c.colors.length} couleurs</span>
                  </div>
                  <div className="nv-specimen" style={{ ...spec(DISPLAY, true, ".06em").style, background: c.text.bg, color: c.text.fg, borderRadius: 8, padding: "6px 10px", fontSize: 14, boxShadow: c.text.bg === BLANC ? "inset 0 0 0 1px var(--adm-line)" : undefined }}>
                    Essai gratuit
                  </div>
                  <span style={{ fontSize: 12, color: "var(--adm-text-3)" }}>
                    {c.colors.map((x) => `${x.hex} ${x.share} %`).join(" · ")}
                  </span>
                  <span style={{ fontSize: 13, color: "var(--adm-text-2)" }}>{c.use}</span>
                  <span style={{ fontSize: 12, color: "var(--adm-text-3)" }}>
                    Lecture : contraste {fmtRatio(r)} ({contrastLevel(r)})
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </Section>

      {/* 02 Palette */}
      <Section n="02 · Palette" title="Les 11 couleurs, avec tous leurs codes" lead="Écran : HEX et RVB. Impression : CMJN (approximatif, à confirmer sur une épreuve de l'imprimeur). Site : la variable CSS.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 230px), 1fr))", gap: 12 }}>
          {BRAND_COLORS.map((c) => {
            const rgb = hexToRgb(c.hex);
            const cmyk = rgbToCmyk(rgb);
            const onNuit = contrast(c.hex, NUIT);
            const onBlanc = contrast(c.hex, BLANC);
            return (
              <article key={c.hex} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ background: c.hex, height: 96, padding: 10, display: "flex", flexDirection: "column", justifyContent: "space-between", color: ink(c.hex), boxShadow: c.hex === BLANC ? "inset 0 0 0 1px var(--adm-line)" : undefined }}>
                  <span style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase" }}>{c.group}</span>
                  <strong style={{ fontSize: 15 }}>{c.name}</strong>
                </div>
                <div style={{ padding: 12, display: "grid", gap: 4, fontSize: 13, color: "var(--adm-text-2)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <code style={{ fontSize: 14, color: "var(--adm-text)" }}>{c.hex}</code>
                    <BrandCopy text={c.hex} />
                  </div>
                  <span>RVB {rgb.join(", ")}</span>
                  <span>CMJN {cmyk.join(" / ")}</span>
                  <code style={{ fontSize: 12 }}>var({c.token})</code>
                  <span>Part : {c.share}</span>
                  <span style={{ fontSize: 12, color: "var(--adm-text-3)" }}>
                    Texte sur nuit {fmtRatio(onNuit)} ({contrastLevel(onNuit)}) · sur blanc {fmtRatio(onBlanc)} ({contrastLevel(onBlanc)})
                  </span>
                  <span style={{ marginTop: 4, color: "var(--adm-text)" }}>{c.role}</span>
                </div>
              </article>
            );
          })}
        </div>
        <div style={{ display: "grid", gap: 6 }}>
          <p style={lbl}>Paires interdites</p>
          {BRAND_FORBIDDEN_PAIRS.map((p) => (
            <div key={p.why} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "var(--adm-text)" }}>
              <span style={{ background: p.bg, color: p.fg, padding: "4px 10px", borderRadius: 8, fontWeight: 600, boxShadow: "inset 0 0 0 1px var(--adm-line)", flex: "0 0 auto" }}>Aa</span>
              {p.why}
            </div>
          ))}
        </div>
      </Section>

      {/* 03 Numéros du chandail */}
      <Section n="03 · Numéros du chandail" title="Nos dix chiffres, la base de chaque chandail" lead="Dessinés pour New Valkyria. Le même numéro partout : chandail, affiche, boîte, publications.">
        <div style={{ background: NUIT, borderRadius: 12, padding: "26px 22px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(72px, 1fr))", gap: "22px 14px", justifyItems: "center" }}>
          {[..."0123456789"].map((n) => (
            <Rune key={n} text={n} size={92} color={BLANC} />
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          {([["LÉA", "10", BLANC, NUIT], ["JADE", "7", NUIT, BLANC], ["MARIE-ÈVE", "23", NUIT, "#B090C8"]] as const).map(([name, number, bg, fg]) => (
            <div key={name} style={{ background: bg, border: "1px solid var(--adm-border)", borderRadius: 12, padding: "20px 14px", display: "grid", justifyItems: "center", gap: 8 }}>
              <Rune text={name} size={name.length > 6 ? 17 : 22} color={fg} tracking={JERSEY_TRACKING} />
              <Rune text={number} size={86} color={fg} tracking={2.6} />
            </div>
          ))}
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14, color: "var(--adm-text)" }}>
          {JERSEY_NUMBER_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Section>

      {/* 04 Typographie */}
      <Section n="04 · Typographie" title="Une échelle, rien d'autre" lead="Tailles en pixels : ordinateur / téléphone. Une taille qui n'est pas dans cette liste ne s'utilise pas sur le site vitrine.">
        <div style={{ background: NUIT, borderRadius: 12, padding: "20px 20px 8px", display: "grid", gap: 10, overflowX: "auto" }}>
          <Rune text="NEW VALKYRIA" size={44} color={BLANC} />
          <Rune text="ABCDEFGHIJKLM NOPQRSTUVWXYZ" size={18} color="#C8AAE0" />
          <Rune text="0123456789 ÉÈÀÇ % + -" size={18} color="#C8AAE0" />
        </div>
        <div style={{ display: "grid", gap: 0 }}>
          {TYPE_SCALE.filter((t) => t.font !== "Valkyria Rune").map((t) => (
            <div key={t.name} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: "6px 20px", padding: "14px 0", borderBottom: "1px solid var(--adm-line)", alignItems: "center" }}>
              <div className="nv-specimen" style={{ ...spec(fontFamily(t), t.uppercase, `${t.tracking}em`).style, fontWeight: t.weight, fontSize: Math.min(t.size[0], 40), lineHeight: t.lineHeight, color: t.name === "Surtitre" ? "#72499A" : "var(--adm-text)", overflowWrap: "anywhere" }}>
                {SAMPLE[t.name]}
              </div>
              <div style={{ fontSize: 13, color: "var(--adm-text-2)", display: "grid", gap: 2 }}>
                <strong style={{ color: "var(--adm-text)" }}>{t.name}</strong>
                <span>
                  {t.font} {t.weight} · {t.size[0]} / {t.size[1]} px · interligne {t.lineHeight} · lettres {t.tracking} em{t.uppercase ? " · majuscules" : ""}
                </span>
                <span style={{ color: "var(--adm-text-3)" }}>{t.use}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* 04 Éléments */}
      <Section n="05 · Éléments" title="Ce qui dit New Valkyria au premier coup d'œil">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 230px), 1fr))", gap: 12 }}>
          {BRAND_ELEMENTS.map((e) => (
            <div key={e.name} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, padding: 14, display: "grid", gap: 6 }}>
              <div style={{ background: NUIT, borderRadius: 8, height: 72, display: "grid", placeItems: "center" }}>
                {e.name === "L'écusson" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/logo-carre.png" alt="" width={60} height={60} style={{ borderRadius: "50%", background: "#fff" }} />
                ) : e.name === "Le losange" ? (
                  <Rune text="O" size={36} color="#B090C8" />
                ) : e.name === "La bande lavande" ? (
                  <span style={{ background: "#B090C8", padding: "6px 10px 2px" }}>
                    <Rune text="LE GESTE" size={18} color={NUIT} />
                  </span>
                ) : e.name === "Le trait" ? (
                  <span style={{ width: 64, height: 5, background: "#B090C8" }} />
                ) : e.name === "Les étoiles d'or" ? (
                  <span style={{ color: "#F2B53A", fontSize: 22, letterSpacing: 4 }}>★★★★★</span>
                ) : (
                  <span className="nv-specimen" style={{ ...spec(DISPLAY, true, ".12em").style, color: "#C8AAE0" }}>Été · Hiver</span>
                )}
              </div>
              <strong style={{ fontSize: 14, color: "var(--adm-text)" }}>{e.name}</strong>
              <span style={{ fontSize: 13, color: "var(--adm-text-2)" }}>{e.rule}</span>
            </div>
          ))}
        </div>
      </Section>

      {/* 05 Photos */}
      <Section n="06 · Photos et vidéos" title="Le style de nos images">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 140px), 1fr))", gap: 6 }}>
          {[p1, p2, p3, p4, p5, p6].map((src, i) => (
            <Image key={i} src={src} alt="" sizes="180px" style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 8, filter: "brightness(.85) contrast(1.05)" }} />
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 230px), 1fr))", gap: 10 }}>
          {BRAND_PHOTO.map((p) => (
            <div key={p.word} style={{ fontSize: 13, color: "var(--adm-text-2)" }}>
              <strong style={{ color: "var(--adm-text)", textTransform: "uppercase", letterSpacing: ".1em", fontSize: 12 }}>{p.word}</strong>
              <div>{p.rule}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* 06 Voix, public, constat */}
      <Section n="07 · Voix, public et constat" title={BRAND_VOICE.sentence}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {BRAND_VOICE.attributes.map((a) => (
            <span key={a} style={{ border: "1px solid var(--adm-line)", borderRadius: 999, padding: "4px 12px", fontSize: 13, color: "var(--adm-text)" }}>
              {a}
            </span>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16 }}>
          <div>
            <p style={lbl}>On dit</p>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--adm-text)" }}>{BRAND_VOICE.say.map((w) => `« ${w} »`).join(" · ")}</p>
          </div>
          <div>
            <p style={lbl}>On évite</p>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--adm-text)" }}>{BRAND_VOICE.avoid.map((w) => `« ${w} »`).join(" · ")}</p>
          </div>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <p style={lbl}>Pour qui on parle</p>
          {BRAND_AUDIENCE.map((a) => (
            <div key={a.who} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "2px 16px", fontSize: 14 }}>
              <strong style={{ color: "var(--adm-text)" }}>{a.who}</strong>
              <span style={{ color: "var(--adm-text-2)" }}>{a.want}</span>
            </div>
          ))}
        </div>
        <div style={{ background: NUIT, color: BLANC, borderRadius: 12, padding: 20 }}>
          <p style={{ ...lbl, color: "#C8AAE0" }}>Le constat</p>
          <p style={{ margin: "6px 0 0", fontSize: 17, lineHeight: 1.5 }}>{BRAND_INSIGHT}</p>
        </div>
      </Section>

      {/* 07 Principes */}
      <Section n="08 · Principes" title="Cinq règles de design">
        <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8, fontSize: 14, color: "var(--adm-text)" }}>
          {BRAND_PRINCIPLES.map((p) => (
            <li key={p.name}>
              <strong>{p.name}.</strong> <span style={{ color: "var(--adm-text-2)" }}>{p.text}</span>
            </li>
          ))}
        </ol>
      </Section>

      {/* 08 Mesures */}
      <Section n="09 · Mesures" title="Espacements, coins, grille, boutons">
        <div style={{ display: "flex", alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
          {BRAND_LAYOUT.spacing.map((v) => (
            <div key={v} style={{ display: "grid", justifyItems: "center", gap: 4, fontSize: 12, color: "var(--adm-text-3)" }}>
              <span style={{ width: v, height: v, background: "#B090C8", borderRadius: 2 }} />
              {v}
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 12, fontSize: 14, color: "var(--adm-text-2)" }}>
          <div>
            <p style={lbl}>Coins</p>
            Boutons et champs {BRAND_LAYOUT.radius.bouton} px · cartes {BRAND_LAYOUT.radius.carte} px · sections {BRAND_LAYOUT.radius.section} px · pastilles rondes
          </div>
          <div>
            <p style={lbl}>Grille</p>
            Largeur max {BRAND_LAYOUT.grid.maxWidth} px · ordinateur : {BRAND_LAYOUT.grid.desktop} · téléphone : {BRAND_LAYOUT.grid.mobile}
          </div>
          <div>
            <p style={lbl}>Mouvement</p>
            {BRAND_LAYOUT.motion}
          </div>
        </div>
        <div style={{ background: NUIT, borderRadius: 12, padding: 20, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ background: "#5B2A86", color: BLANC, height: BRAND_LAYOUT.button.height, padding: `0 ${BRAND_LAYOUT.button.paddingX}px`, borderRadius: BRAND_LAYOUT.radius.bouton, display: "inline-flex", alignItems: "center", fontWeight: 600, fontSize: 15, ...spec(DISPLAY, true, ".08em").style }} className="nv-specimen">
            Essai gratuit
          </span>
          <span style={{ border: "1px solid #C8AAE0", color: "#C8AAE0", height: BRAND_LAYOUT.button.height, padding: `0 ${BRAND_LAYOUT.button.paddingX}px`, borderRadius: BRAND_LAYOUT.radius.bouton, display: "inline-flex", alignItems: "center", fontWeight: 600, fontSize: 15, ...spec(DISPLAY, true, ".08em").style }} className="nv-specimen">
            Voir les programmes
          </span>
          <span style={{ fontSize: 13, color: "#8E8D96" }}>Bouton principal (une seule fois par écran) · bouton secondaire · hauteur {BRAND_LAYOUT.button.height} px</span>
        </div>
      </Section>

      {/* 09 Codes */}
      <Section n="10 · Les codes" title="Variables prêtes pour le site" lead="Le même fichier est en ligne : /brand/valkyria-tokens.css. Toute refonte du site vitrine part de ces variables, jamais d'une couleur écrite à la main.">
        <div style={{ position: "relative" }}>
          <pre style={{ margin: 0, background: NUIT, color: "#C3C2C8", borderRadius: 12, padding: 16, fontSize: 12, lineHeight: 1.6, overflowX: "auto", maxHeight: 360 }}>{css}</pre>
          <div style={{ position: "absolute", top: 10, right: 10 }}>
            <BrandCopy text={css} />
          </div>
        </div>
      </Section>

      {/* 10 Relevé du site */}
      <Section n="11 · Relevé du site vitrine" title="Ce qui ne suit pas encore la charte" lead="Relevé du 9 déc. 2026. Rien n'est changé sur l'accueil ni l'inscription sans l'accord de JP.">
        <div style={{ display: "grid", gap: 10 }}>
          {BRAND_AUDIT.map((a, i) => (
            <div key={a.finding} style={{ display: "grid", gridTemplateColumns: "28px 1fr", gap: 10, fontSize: 14 }}>
              <span style={{ color: "var(--adm-text-3)" }}>{i + 1}.</span>
              <div>
                <div style={{ color: "var(--adm-text)" }}>{a.finding}</div>
                <div style={{ color: "var(--adm-text-2)" }}>Correction : {a.fix}</div>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

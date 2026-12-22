"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import type { UniformImage, UniformVersion, UniformView } from "@/lib/sponsor-uniforms";

const VERSIONS: [UniformVersion, string][] = [["logos", "Avec les commanditaires"], ["vierge", "Vierge"]];
const VIEWS: [UniformView, string][] = [["complet", "Uniforme complet"], ["angles", "Chandail, 6 angles"]];

/** Les deux uniformes 2027 en haut de Commandites 2027 : avec les commanditaires ou vierges, complets ou sous 6 angles. */
export function SponsorUniforms({ images, uniforms }: { images: UniformImage[]; uniforms: { key: string; label: string; design: string }[] }) {
  const [version, setVersion] = useState<UniformVersion>("logos");
  const [view, setView] = useState<UniformView>("complet");
  if (!images.length) return null;
  const choice = <T extends string>(list: [T, string][], value: T, set: (v: T) => void, label: string) => (
    <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
      {list.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} className={value === k ? "admin-btn-primary" : "admin-btn-ghost"} onClick={() => set(k)}>{text}</button>
      ))}
    </div>
  );
  return (
    <section id="uniformes" style={{ background: "var(--adm-surface)", border: "1px solid var(--adm-border)", borderRadius: "12px", padding: "1rem", marginBottom: "1.25rem" }}>
      <p style={{ fontWeight: 700, color: "var(--adm-text)", margin: "0 0 0.2rem" }}>Les uniformes 2027</p>
      <p style={{ fontSize: "0.78rem", color: "var(--adm-text-2)", margin: "0 0 0.8rem" }}>
        Giard CPA à la poitrine, ANOBLE sur le bras droit de la joueuse, Cabane à sucre d&apos;Amours sur le bras gauche. Bas blancs pour les deux. Images privées : rien n&apos;est envoyé aux commanditaires.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem 1.4rem", marginBottom: "0.9rem" }}>
        {choice(VERSIONS, version, setVersion, "Version")}
        {choice(VIEWS, view, setView, "Vue")}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "1rem" }}>
        {uniforms.map((u) => {
          const img = images.find((i) => i.uniform === u.key && i.version === version && i.view === view);
          return (
            <figure key={u.key} style={{ margin: 0 }}>
              {img ? (
                <a href={img.url} target="_blank" rel="noreferrer" title="Ouvrir en grand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={`${u.label} ${u.design}, ${version === "logos" ? "avec les commanditaires" : "version vierge"}`} style={{ display: "block", width: "100%", height: "auto", aspectRatio: view === "complet" ? "2200 / 2300" : "3 / 2", borderRadius: "10px", border: "1px solid var(--adm-line)" }} />
                </a>
              ) : (
                <p style={{ fontSize: "0.8rem", color: "var(--adm-text-3)" }}>Image pas encore déposée.</p>
              )}
              <figcaption style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.6rem", marginTop: "0.5rem", fontSize: "0.82rem", color: "var(--adm-text)" }}>
                <span><strong>{u.label}</strong> · {u.design}</span>
                {img && <a href={img.downloadUrl} className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}><Download size={14} aria-hidden /> Télécharger</a>}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

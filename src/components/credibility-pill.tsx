import { LEVELS, levelOf, whyOf, type Credible } from "@/lib/project-credibility";

/** Solide, à confirmer ou pari, avec la raison écrite à côté : jamais la couleur seule. */
export function LevelPill({ p, bare = false }: { p: Credible; bare?: boolean }) {
  const l = LEVELS[levelOf(p)];
  const pill = <span className="mda-pill" data-tone={l.tone} title={whyOf(p)}>{l.label}</span>;
  return bare ? pill : <span style={{ display: "flex", flexWrap: "wrap", gap: "4px 8px", alignItems: "center", margin: "4px 0" }}>{pill}<small style={{ fontWeight: 400 }}>{whyOf(p)}</small></span>;
}

/* eslint-disable @next/next/no-img-element */
import { clubPart, isUnknownOpponent } from "@/lib/match-faces-core";
import { clubInitials, crestColors, OUR_NAME, parseLogo } from "@/lib/match-results-core";

/** Une bulle : l'écusson du club, ses initiales tant que son logo n'est pas ajouté, « ? » quand on ne le connaît pas. */
export function ClubBubble({ name, logo, size = 40, ours = false }: { name: string | null; logo?: string | null; size?: number; ours?: boolean }) {
  const box: React.CSSProperties = { width: size, height: size, borderRadius: "50%", flex: "none", boxSizing: "border-box", overflow: "hidden", border: "1px solid var(--adm-line)", display: "inline-flex", alignItems: "center", justifyContent: "center" };
  if (ours) {
    return (
      <span style={{ ...box, background: "var(--adm-accent-soft)" }}>
        <img src="/logo.png" alt="" style={{ width: "82%", height: "82%", objectFit: "contain" }} />
      </span>
    );
  }
  const parsed = parseLogo(logo);
  if (parsed?.kind === "image") return <span style={{ ...box, background: "var(--adm-surface-2)" }}><img src={parsed.url} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /></span>;
  if (isUnknownOpponent(name)) return <span style={{ ...box, background: "var(--adm-surface-2)", color: "var(--adm-text-3)", borderStyle: "dashed", fontWeight: 600, fontSize: Math.round(size * 0.4) }}>?</span>;
  const { bg, fg } = crestColors(clubPart(name));
  return <span style={{ ...box, background: bg, color: fg, fontWeight: 700, fontSize: Math.round(size * (parsed?.kind === "emoji" ? 0.5 : 0.34)) }}>{parsed?.kind === "emoji" ? parsed.text : clubInitials(name)}</span>;
}

/** Les deux bulles d'un match : nous, puis l'académie contre qui on joue (JP, 1er déc. 2026). */
export function MatchBubbles({ opponent, logo, ourName, size = 40 }: { opponent: string | null; logo?: string | null; ourName?: string | null; size?: number }) {
  const us = ourName && ourName !== OUR_NAME ? ourName : OUR_NAME;
  const label = `${us} contre ${isUnknownOpponent(opponent) ? "adversaire à confirmer" : clubPart(opponent)}`;
  return (
    <span role="img" aria-label={label} title={label} style={{ display: "inline-flex", gap: Math.max(4, Math.round(size / 8)), flex: "none", alignItems: "center" }}>
      <ClubBubble name={us} ours={us === OUR_NAME} size={size} />
      <ClubBubble name={opponent} logo={logo} size={size} />
    </span>
  );
}

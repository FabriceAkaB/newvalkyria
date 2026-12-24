import { GraduationCap, HandHeart, Handshake, IdCard, Mail, Megaphone, MessagesSquare, Repeat, School, Sparkles, Tent, type LucideIcon } from "lucide-react";

/** Une icône par canal d'acquisition (JP, 23 déc. 2026). Les logos de réseaux gardent la couleur de leur marque : c'est
 *  ce qui les fait reconnaître ; tout le reste suit les jetons de l'admin. */

export type ChannelIconId = "membres" | "parrainage" | "academies" | "employes" | "instagram" | "facebook" | "tiktok" | "youtube" | "pubs" | "google" | "courrier" | "camps" | "specialises" | "evenements" | "autres";

const BRANDS: Partial<Record<ChannelIconId, { color: string; draw: React.ReactNode }>> = {
  instagram: {
    color: "#c13584",
    draw: (
      <>
        <rect x="2" y="2" width="20" height="20" rx="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <path d="M17.5 6.5h.01" />
      </>
    )
  },
  facebook: { color: "#1877f2", draw: <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /> },
  tiktok: { color: "#111111", draw: <path d="M21 7.917v4.034a9.948 9.948 0 0 1-5-1.951v4.5a6.5 6.5 0 1 1-8-6.326v4.326a2.5 2.5 0 1 0 4 2V3h4.083a6.005 6.005 0 0 0 4.917 4.917z" /> },
  youtube: { color: "#e60000", draw: (<><rect x="2" y="5" width="20" height="14" rx="4" /><path d="M10 9l5 3-5 3z" fill="currentColor" /></>) },
  google: { color: "#1a73e8", draw: <path d="M20.945 11a9 9 0 1 1-3.284-5.997l-2.655 2.392a5.5 5.5 0 1 0 2.119 6.605H13v-3h7.945z" /> }
};
const LUCIDE: Partial<Record<ChannelIconId, LucideIcon>> = { membres: Repeat, parrainage: HandHeart, academies: Handshake, employes: IdCard, pubs: Megaphone, courrier: Mail, camps: Tent, specialises: GraduationCap, evenements: School, autres: MessagesSquare };

export function ChannelIcon({ id, size = 36 }: { id: ChannelIconId; size?: number }) {
  const b = BRANDS[id];
  const Icon = LUCIDE[id] ?? Sparkles;
  const box: React.CSSProperties = { width: size, height: size, borderRadius: size * 0.28, display: "inline-grid", placeItems: "center", flexShrink: 0 };
  return b ? (
    <span aria-hidden style={{ ...box, background: b.color, color: "#ffffff" }}>
      <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        {b.draw}
      </svg>
    </span>
  ) : (
    <span aria-hidden style={{ ...box, background: "var(--adm-accent-soft)", color: "var(--adm-accent)" }}>
      <Icon size={size * 0.56} strokeWidth={2} />
    </span>
  );
}

/** Dans les formulaires publics : le trait seul, à la couleur du texte. */
export function SourceGlyph({ source }: { source: string }) {
  const map: Record<string, ChannelIconId> = { parrainage: "parrainage", reseaux: "instagram", journee_valkyria: "evenements", parascolaire: "evenements", camp: "camps", club_partenaire: "academies", google: "google", publicite: "pubs", courrier: "courrier", programme_specialise: "specialises", bouche_a_oreille: "autres" };
  const id = map[source];
  if (!id) return null;
  const b = BRANDS[id];
  const Icon = LUCIDE[id];
  return b ? (
    <svg aria-hidden viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      {b.draw}
    </svg>
  ) : Icon ? (
    <Icon size={16} aria-hidden style={{ flexShrink: 0 }} />
  ) : null;
}

import Image from "next/image";

import { initials } from "@/lib/club-map-core";
import logo from "@/content/image/logo/LogoNewValkeryarealincolor.png";

/** Le logo de l'académie et le nôtre, côte à côte (JP, 18 déc. 2026). Ses initiales tant que son logo manque. */
export function TwoLogos({ name, logo: theirs }: { name: string; logo: string | null }) {
  const tile: React.CSSProperties = { width: 108, height: 108, borderRadius: 20, border: "1px solid #e6e0ee", background: "#fff", display: "grid", placeItems: "center", flexShrink: 0 };
  return (
    <div style={{ display: "flex", gap: 18, alignItems: "center", justifyContent: "center" }}>
      <span style={tile}>
        {theirs ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={theirs} alt={`Logo de ${name}`} style={{ width: 88, height: 88, objectFit: "contain" }} />
        ) : (
          <span aria-label={name} style={{ fontSize: "1.5rem", fontWeight: 700, color: "#5b2a86" }}>{initials(name) || "?"}</span>
        )}
      </span>
      <span aria-hidden style={{ fontSize: "1.4rem", color: "#72499a" }}>×</span>
      <span style={tile}><Image src={logo} alt="Logo de New Valkyria" width={73} height={88} style={{ height: 88, width: "auto" }} /></span>
    </div>
  );
}

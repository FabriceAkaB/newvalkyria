// Dessin technique (« flat » de designer) de l'imperméable New Valkyria, de face et de dos (JP, 9 déc. 2026).
// C'est ce qu'on montre au fournisseur : silhouette, panneaux, coutures, marquage et emplacements.
// Module pur, sans import (lu par l'admin et par node : scripts/brand/make-merch.ts). Le lettrage du dos arrive
// déjà dessiné (`backMark`, tiré de valkyria-rune.ts) pour garder ce fichier sans dépendance.

export interface SketchColors {
  name: string;
  body: string;
  accent: string;
  ink: string;
}

export interface SketchOptions {
  c: SketchColors;
  side: "face" | "dos";
  /** Adresse de l'écusson (image carrée). */
  crestHref: string;
  /** Lettrage du dos déjà dessiné, centré sur x = 200 (fragment SVG). */
  backMark?: string;
  /** Numéros des repères (1 à 5) à afficher sur le dessin. */
  callouts?: boolean;
}

const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

/** Le dessin complet (viewBox 400 × 470). */
export function raincoatSvg({ c, side, crestHref, backMark = "", callouts = false }: SketchOptions): string {
  const light = isLight(c.body);
  const line = light ? "#8E8D96" : "#000000";
  const stitch = light ? "#8E8D96" : c.accent;
  const id = `${side}-${c.name}`.replace(/[^a-z0-9-]/gi, "");
  const st = `stroke="${line}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
  const top = `fill="none" stroke="${stitch}" stroke-width="0.9" stroke-dasharray="2.4 2.4" opacity="${light ? 0.7 : 0.55}"`;

  // Silhouette (gauche ; la droite est le miroir autour de x = 200).
  const sleeve = "M162,96 L104,120 Q80,134 74,190 L58,384 L98,390 L112,256 L120,204 Z";
  const body = "M162,96 Q200,114 238,96 L280,204 Q284,300 286,416 Q200,428 114,416 Q116,300 120,204 Z";
  const raglanBand = "M162,96 L120,204 L111,201 L153,94 Z";
  const sidePanel = "M120,204 C136,262 148,340 152,420 L114,416 Q116,300 120,204 Z";
  const forearm = "M66,276 L106,300 L104,322 L64,300 Z";
  const cuff = "M58,384 L98,390 L97,410 L56,404 Z";
  const mirror = (d: string) => `<path d="${d}" transform="translate(400,0) scale(-1,1)"`;

  const both = (d: string, attrs: string) => `<path d="${d}" ${attrs}/>${mirror(d)} ${attrs}/>`;

  const hoodFace = `
    <path d="M156,100 Q138,30 200,20 Q262,30 244,100 Q200,116 156,100 Z" fill="${c.body}" ${st}/>
    <path d="M170,102 Q166,52 200,46 Q234,52 230,102 Q200,114 170,102 Z" fill="${light ? "#E8E6EC" : "#1E1A26"}" ${st}/>
    <path d="M174,98 Q172,58 200,52 Q228,58 226,98" ${top}/>
    <circle cx="176" cy="104" r="2.6" fill="${c.accent}"/><circle cx="224" cy="104" r="2.6" fill="${c.accent}"/>
    <path d="M176,106 L172,128" stroke="${c.accent}" stroke-width="1.4"/><path d="M224,106 L228,128" stroke="${c.accent}" stroke-width="1.4"/>
    <rect x="169" y="127" width="6" height="8" rx="2" fill="${line}"/><rect x="225" y="127" width="6" height="8" rx="2" fill="${line}"/>`;

  const hoodBack = `
    <path d="M152,104 Q134,24 200,14 Q266,24 248,104 Q200,120 152,104 Z" fill="${c.body}" ${st}/>
    <path d="M200,16 L200,112" stroke="${line}" stroke-width="1.2"/>
    <path d="M195,18 L195,110 M205,18 L205,110" ${top}/>`;

  const zipper = `
    <path d="M200,110 L200,422" stroke="${line}" stroke-width="1.6"/>
    <path d="M196,112 L196,420 M204,112 L204,420" ${top}/>
    <rect x="196.5" y="116" width="7" height="13" rx="2" fill="${c.ink === "#FFFFFF" && !light ? "#C3C2C8" : "#3A3346"}"/>
    <path d="M200,129 L200,138" stroke="${c.accent}" stroke-width="2.2" stroke-linecap="round"/>`;

  const crest = `
    <circle cx="246" cy="160" r="15" fill="#FFFFFF" stroke="${c.accent}" stroke-width="1.6"/>
    <image href="${crestHref}" x="233" y="147" width="26" height="26" preserveAspectRatio="xMidYMid meet"/>`;

  const hem = `
    <path d="M116,410 Q200,421 284,410" ${top}/>
    <path d="M122,418 L118,436" stroke="${line}" stroke-width="1.2"/><path d="M278,418 L282,436" stroke="${line}" stroke-width="1.2"/>
    <rect x="113" y="434" width="9" height="12" rx="3" fill="${c.accent}" ${st}/><rect x="278" y="434" width="9" height="12" rx="3" fill="${c.accent}" ${st}/>`;

  const marks = callouts
    ? (side === "face"
        ? [[246, 132, 1], [96, 152, 3], [200, 40, 5], [286, 442, 4]]
        : [[200, 150, 2], [138, 330, 3], [200, 40, 5]]
      ).map(([x, y, n]) => `<g><circle cx="${x}" cy="${y}" r="9" fill="${light ? "#09070E" : "#FFFFFF"}"/><text x="${x}" y="${(y as number) + 3.6}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="10.5" font-weight="700" fill="${light ? "#FFFFFF" : "#09070E"}">${n}</text></g>`).join("")
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 470" width="100%" role="img" aria-label="Imperméable ${c.name}, ${side}" style="display:block">
  <defs>
    <linearGradient id="v${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="${light ? 0 : 0.10}"/>
      <stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="${light ? 0.07 : 0.22}"/>
    </linearGradient>
  </defs>
  ${side === "dos" ? hoodBack : ""}
  ${both(sleeve, `fill="${c.body}" ${st}`)}
  ${both(raglanBand, `fill="${c.accent}"`)}
  ${both(forearm, `fill="${c.accent}"`)}
  ${both(cuff, `fill="${c.body}" ${st}`)}
  ${both("M60,388 L97,394", top)}
  <path d="${body}" fill="${c.body}" ${st}/>
  ${both(sidePanel, `fill="${c.accent}"`)}
  ${both("M126,214 C140,270 150,340 154,412", top)}
  ${both(sleeve, `fill="url(#v${id})"`)}
  <path d="${body}" fill="url(#v${id})"/>
  ${hem}
  ${side === "face" ? hoodFace + zipper + crest : backMark + `<path d="M140,230 Q200,238 260,230" ${top}/>`}
  ${marks}
</svg>`;
}

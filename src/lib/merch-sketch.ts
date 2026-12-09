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

/** Tapis d'entraînement (pas de danse du ballon) vu de haut, 60 × 90 cm (viewBox 900 × 600). Les lettrages
 *  (`topMark`, `bottomMark`) arrivent déjà dessinés : NEW VALKYRIA en haut, VALKYRIA LAB en bas. */
export function trainingMatSvg({ c, topMark = "", bottomMark = "" }: { c: SketchColors; topMark?: string; bottomMark?: string }): string {
  const id = `mat-${c.name}`.replace(/[^a-z0-9-]/gi, "");
  const light = isLight(c.body);
  const field = light ? "rgba(9,7,14,.10)" : "rgba(255,255,255,.08)";
  // Nœuds (pastilles de pied), numérotés dans l'ordre de la routine.
  const P: [number, number][] = [[170, 170], [450, 170], [730, 170], [450, 300], [170, 430], [450, 430], [730, 430]];
  const lines: [number, number][] = [[0, 1], [1, 2], [4, 5], [5, 6], [0, 3], [3, 6], [2, 3], [3, 4], [0, 4], [2, 6]];
  const chevrons = (a: [number, number], b: [number, number]) => {
    const [x1, y1] = a, [x2, y2] = b;
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const out: string[] = [];
    for (let d = 46; d < len - 40; d += 34) {
      const cx = x1 + ux * d, cy = y1 + uy * d;
      const bx = cx - ux * 9, by = cy - uy * 9;
      out.push(`<path d="M${(bx - uy * 7).toFixed(1)},${(by + ux * 7).toFixed(1)} L${cx.toFixed(1)},${cy.toFixed(1)} L${(bx + uy * 7).toFixed(1)},${(by - ux * 7).toFixed(1)}" fill="none" stroke="${c.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`);
    }
    return out.join("");
  };
  const stripes = Array.from({ length: 9 }, (_, i) => (i % 2 ? `<rect x="${i * 100}" y="0" width="100" height="600" fill="${light ? "rgba(9,7,14,.035)" : "rgba(255,255,255,.035)"}"/>` : "")).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" width="100%" role="img" aria-label="Tapis d'entraînement ${c.name}" style="display:block">
  <defs><clipPath id="${id}"><rect x="0" y="0" width="900" height="600" rx="22"/></clipPath>
  <linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${light ? 0 : 0.06}"/><stop offset="1" stop-color="#000" stop-opacity="${light ? 0.05 : 0.25}"/></linearGradient></defs>
  <g clip-path="url(#${id})">
    <rect width="900" height="600" fill="${c.body}"/>${stripes}
    <rect x="22" y="22" width="856" height="556" rx="10" fill="none" stroke="${field}" stroke-width="3"/>
    <line x1="450" y1="22" x2="450" y2="578" stroke="${field}" stroke-width="3"/>
    <circle cx="450" cy="300" r="92" fill="none" stroke="${field}" stroke-width="3"/>
    <path d="M22,190 h70 v220 h-70 M878,190 h-70 v220 h70" fill="none" stroke="${field}" stroke-width="3"/>
    ${lines.map(([a, b]) => `<line x1="${P[a][0]}" y1="${P[a][1]}" x2="${P[b][0]}" y2="${P[b][1]}" stroke="${c.accent}" stroke-width="16" stroke-linecap="round" opacity=".28"/>${chevrons(P[a], P[b])}`).join("")}
    ${P.map(([x, y], i) => `<g><rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="12" fill="${c.ink}" transform="rotate(45 ${x} ${y})"/><text x="${x}" y="${y + 9}" text-anchor="middle" font-family="Oswald,Arial,sans-serif" font-weight="700" font-size="26" fill="${c.body}">${i + 1}</text></g>`).join("")}
    ${topMark}${bottomMark}
    <rect width="900" height="600" fill="url(#g${id})"/>
  </g>
  <rect x="1" y="1" width="898" height="598" rx="22" fill="none" stroke="${light ? "#C3C2C8" : "#000"}" stroke-width="2"/>
</svg>`;
}

/** Un design de ballon posé sur les panneaux « étoiles » du fournisseur (12 étoiles + 20 panneaux triangulaires
 *  bombés, la construction du ballon de la Ligue des champions) : couleurs et motif changent, la coupe reste. */
export interface BallDesign {
  id: string;
  name: string;
  idea: string;
  /** Couleur des 12 étoiles. */
  star: string;
  /** Couleur des 20 panneaux triangulaires. */
  panel: string;
  /** Couleur du motif dans les panneaux. */
  detail: string;
  /** Deuxième couleur du motif (filets). */
  line: string;
  motif: "rayons" | "losange" | "ailes" | "eclair" | "constellation" | "plein";
}

type V3 = [number, number, number];
const PHI = (1 + Math.sqrt(5)) / 2;
const norm = (p: V3): V3 => { const l = Math.hypot(p[0], p[1], p[2]); return [p[0] / l, p[1] / l, p[2] / l]; };
const RAW: V3[] = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]];
const FACES: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++)
    if (Math.abs(d(RAW[i], RAW[j]) - 2) < 1e-6 && Math.abs(d(RAW[j], RAW[k]) - 2) < 1e-6 && Math.abs(d(RAW[i], RAW[k]) - 2) < 1e-6) out.push([i, j, k]);
  return out;
})();

/** Tourne la sphère : le sommet 5 (0, 1, φ) vient devant (l'étoile de l'écusson), puis une légère inclinaison. */
function rotate(p: V3): V3 {
  const r = (ax: "x" | "y", a: number, q: V3): V3 => {
    const c = Math.cos(a), s = Math.sin(a);
    return ax === "x" ? [q[0], q[1] * c - q[2] * s, q[1] * s + q[2] * c] : [q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c];
  };
  let q = r("x", Math.atan2(1, PHI), p); // le sommet 5 face à nous
  q = r("x", (-13 * Math.PI) / 180, q);
  q = r("y", (17 * Math.PI) / 180, q);
  return q;
}

export function ballSvg({ d, crestHref, size = 400 }: { d: BallDesign; crestHref: string; size?: number }): string {
  const R = 188, C = 200;
  const V = RAW.map((v) => rotate(norm(v)));
  const proj = (p: V3) => {
    let [x, y] = p;
    if (p[2] < 0) { const l = Math.hypot(x, y) || 1; x /= l; y /= l; }
    return `${(C + R * x).toFixed(1)},${(C - R * y).toFixed(1)}`;
  };
  const at = (f: [number, number, number], b: V3): V3 => norm([0, 1, 2].map((k) => b[0] * V[f[0]][k] + b[1] * V[f[1]][k] + b[2] * V[f[2]][k]) as V3);
  const path = (f: [number, number, number], pts: V3[], closed = true, steps = 8) => {
    const out: string[] = [];
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      for (let t = 0; t < steps; t++) { const u = t / steps; out.push(proj(at(f, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]))); }
    }
    if (!closed) out.push(proj(at(f, pts[pts.length - 1])));
    return `M${out.join(" L")}${closed ? " Z" : ""}`;
  };
  // Contour d'un panneau : trois pointes qui touchent presque le milieu des arêtes (là où deux étoiles se
  // rejoignent), côtés un peu creusés vers le centre. Ce qui reste autour de chaque sommet forme l'étoile à 5 bras.
  const T = 0.495, E = 1 - 2 * T, I = 0.57, J = (1 - I) / 2;
  const outline: V3[] = [[T, T, E], [J, I, J], [E, T, T], [J, J, I], [T, E, T], [I, J, J]];
  // Repère local au centre du panneau : u vers le milieu de l'arête b–c (une pointe), v le long de b → c.
  const S = 0.85;
  const L = (u: number, v: number): V3 => [1 / 3 - S * u * (2 / 3), 1 / 3 + S * (u / 3 + v / 2), 1 / 3 + S * (u / 3 - v / 2)];
  const rot3 = (b: V3, k: number): V3 => [b[(0 + k) % 3], b[(1 + k) % 3], b[(2 + k) % 3]];

  const motif = (f: [number, number, number]) => {
    const fill = (pts: V3[], color: string, extra = "") => `<path d="${path(f, pts)}" fill="${color}" ${extra}/>`;
    const stroke = (pts: V3[], color: string, w: number, closed = false) => `<path d="${path(f, pts, closed)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    switch (d.motif) {
      case "rayons": {
        const inner = outline.map((b) => [1 / 3 + (b[0] - 1 / 3) * 0.72, 1 / 3 + (b[1] - 1 / 3) * 0.72, 1 / 3 + (b[2] - 1 / 3) * 0.72] as V3);
        const rays = [0, 1, 2].map((k) => stroke([L(0, 0), rot3(L(0.7, 0), k)], d.line, 1.6)).join("");
        const diamond = [L(0.2, 0), L(0.07, 0.1), L(-0.07, 0.1), L(-0.2, 0), L(-0.07, -0.1), L(0.07, -0.1)];
        return stroke(inner, d.line, 1.4, true) + rays + fill(diamond, d.detail);
      }
      case "losange": {
        const big = [L(0.42, 0), L(0.14, 0.22), L(-0.14, 0.22), L(-0.3, 0), L(-0.14, -0.22), L(0.14, -0.22)];
        const small = [L(0.18, 0), L(0.06, 0.09), L(-0.06, 0.09), L(-0.14, 0), L(-0.06, -0.09), L(0.06, -0.09)];
        return fill(big, d.detail) + fill(small, d.panel) + stroke(big, d.line, 2, true);
      }
      case "ailes": {
        const ch = (o: number) => stroke([L(-0.35 + o, 0.3), L(0.05 + o, 0), L(-0.35 + o, -0.3)], d.detail, 4.2);
        return ch(0) + ch(0.17) + ch(0.34);
      }
      case "eclair": {
        const bolt = [L(0.5, 0.05), L(0.12, 0.2), L(0.06, -0.02), L(-0.3, 0.16), L(-0.02, -0.18), L(0.02, 0.04), L(0.5, 0.05)];
        return fill(bolt, d.detail) + stroke(bolt, d.line, 1.6, true);
      }
      case "constellation": {
        const dot = (u: number, v: number, r: number) => fill([L(u + r, v), L(u, v + r * 0.9), L(u - r, v), L(u, v - r * 0.9)], d.detail);
        return stroke([L(0.3, 0.1), L(0.05, 0.15), L(-0.12, -0.05), L(-0.3, 0.12)], d.line, 1.4) + dot(0.3, 0.1, 0.06) + dot(0.05, 0.15, 0.045) + dot(-0.12, -0.05, 0.06) + dot(-0.3, 0.12, 0.045);
      }
      default:
        return "";
    }
  };

  const panels = FACES.map((f) => ({ f, z: norm([0, 1, 2].map((k) => V[f[0]][k] + V[f[1]][k] + V[f[2]][k]) as V3)[2] }))
    .filter((p) => p.z > -0.25)
    .sort((a, b) => a.z - b.z)
    .map(({ f }) => `<path d="${path(f, outline)}" fill="${d.panel}" stroke="#000" stroke-opacity=".28" stroke-width="1.1"/>${motif(f)}`)
    .join("");
  const front = V[5];
  const cx = C + R * front[0], cy = C - R * front[1];
  const uid = `b-${d.id}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="${size}" height="${size}" role="img" aria-label="Ballon ${d.name}" style="display:block;width:100%;height:auto">
  <defs>
    <clipPath id="k${uid}"><circle cx="${C}" cy="${C}" r="${R}"/></clipPath>
    <clipPath id="e${uid}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="34"/></clipPath>
    <radialGradient id="h${uid}" cx="36%" cy="30%" r="78%">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity=".5"/><stop offset=".3" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset=".75" stop-color="#000000" stop-opacity=".1"/><stop offset="1" stop-color="#000000" stop-opacity=".45"/>
    </radialGradient>
  </defs>
  <g clip-path="url(#k${uid})">
    <rect width="400" height="400" fill="${d.star}"/>
    ${panels}
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="37" fill="#FFFFFF"/>
    <image href="${crestHref}" x="${(cx - 34).toFixed(1)}" y="${(cy - 34).toFixed(1)}" width="68" height="68" preserveAspectRatio="xMidYMid slice" clip-path="url(#e${uid})"/>
    <rect width="400" height="400" fill="url(#h${uid})"/>
  </g>
  <circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/>
</svg>`;
}

/** Les choix de ballon (JP, 9 déc. 2026 : « au moins 5 choix », esprit Ligue des champions, couleur contraire au violet). */
export const BALL_DESIGNS: BallDesign[] = [
  { id: "etoile-or", name: "Étoiles d'or", idea: "Le plus voyant de la charte : grandes étoiles or, panneaux nuit. On le suit de loin, sur le gazon comme devant nos maillots.", star: "#F2B53A", panel: "#09070E", detail: "#FFFFFF", line: "#F2B53A", motif: "rayons" },
  { id: "haute-visibilite", name: "Haute visibilité", idea: "Pour le contraste maximal : jaune éclatant (plus vif que l'or de la charte) et nuit. Le meilleur choix pour la vidéo et les gymnases sombres.", star: "#FFD60A", panel: "#09070E", detail: "#FFD60A", line: "#FFD60A", motif: "losange" },
  { id: "etoile-blanche", name: "Esprit Ligue des champions", idea: "Étoiles blanches, panneaux nuit, losange or au cœur de chaque panneau : le classique, très lisible en rotation.", star: "#FFFFFF", panel: "#09070E", detail: "#F2B53A", line: "#F2B53A", motif: "rayons" },
  { id: "losange", name: "Losange", idea: "Le O en losange de notre lettrage dans chaque panneau or, étoiles blanches : clair et chaud, il ne se perd jamais sur le vert.", star: "#FFFFFF", panel: "#F2B53A", detail: "#09070E", line: "#09070E", motif: "losange" },
  { id: "ailes", name: "Ailes de Valkyrie", idea: "Les plumes de l'aile de l'écusson en chevrons nuit sur panneaux blancs, étoiles or.", star: "#F2B53A", panel: "#FFFFFF", detail: "#09070E", line: "#09070E", motif: "ailes" },
  { id: "eclair", name: "Éclair", idea: "Un éclair nuit dans chaque panneau or, étoiles blanches : la rotation se lit très bien à la vidéo.", star: "#FFFFFF", panel: "#F2B53A", detail: "#09070E", line: "#09070E", motif: "eclair" }
];

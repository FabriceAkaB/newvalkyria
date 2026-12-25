// Lettrage « Valkyria Rune » (JP, 9 déc. 2026) : écriture anguleuse aux traits droits, O en losange, esprit
// runique et nordique (inspiré de l'allure du maillot de la Norvège 2026, sans en copier la police : chaque lettre
// est dessinée ici, elle appartient à New Valkyria). Sert aux images des réseaux (scripts/brand/make-social.ts) et à la page Identité visuelle de l'admin.
// Module pur, sans import : lu aussi directement par node.
// Chaque glyphe = des traits (polylignes) sur une grille de 10 unités de haut ; `w` = largeur.

type Pt = [number, number];
interface Glyph { w: number; s: Pt[][]; closed?: boolean }

const G: Record<string, Glyph> = {
  A: { w: 6, s: [[[0, 10], [3, 0], [6, 10]], [[1.25, 6.4], [4.75, 6.4]]] },
  B: { w: 5.6, s: [[[0, 0], [5.4, 2.5], [1.1, 5], [5.6, 7.5], [0, 10], [0, 0]]], closed: true },
  C: { w: 5.4, s: [[[5.4, 0], [0, 5], [5.4, 10]]] },
  D: { w: 5.6, s: [[[0, 0], [5.6, 5], [0, 10], [0, 0]]], closed: true },
  E: { w: 5, s: [[[5, 0], [0, 0], [0, 10], [5, 10]], [[0, 5], [4, 5]]] },
  F: { w: 5, s: [[[5, 0], [0, 0], [0, 10]], [[0, 5], [4, 5]]] },
  G: { w: 5.8, s: [[[5.6, 0], [0, 5], [5.8, 10], [5.8, 5.6], [3, 5.6]]] },
  H: { w: 5.4, s: [[[0, 0], [0, 10]], [[5.4, 0], [5.4, 10]], [[0, 5], [5.4, 5]]] },
  I: { w: 0, s: [[[0, 0], [0, 10]]] },
  J: { w: 4.6, s: [[[4.6, 0], [4.6, 10], [0, 7.4]]] },
  K: { w: 5.4, s: [[[0, 0], [0, 10]], [[5.4, 0], [0, 5.4]], [[1.9, 3.5], [5.4, 10]]] },
  L: { w: 4.8, s: [[[0, 0], [0, 10], [4.8, 10]]] },
  M: { w: 6.6, s: [[[0, 10], [0, 0], [3.3, 5.4], [6.6, 0], [6.6, 10]]] },
  N: { w: 5.6, s: [[[0, 10], [0, 0], [5.6, 10], [5.6, 0]]] },
  O: { w: 6, s: [[[3, 0], [6, 3.2], [6, 6.8], [3, 10], [0, 6.8], [0, 3.2], [3, 0]]], closed: true },
  P: { w: 5.4, s: [[[0, 10], [0, 0], [5.4, 2.6], [0, 5.2]]] },
  Q: { w: 6.4, s: [[[3, 0], [6, 3.2], [6, 6.8], [3, 10], [0, 6.8], [0, 3.2], [3, 0]], [[3.6, 6.8], [6.4, 10.6]]], closed: true },
  R: { w: 5.6, s: [[[0, 10], [0, 0], [5.4, 2.6], [0, 5.2]], [[2.4, 5.2], [5.6, 10]]] },
  S: { w: 5.4, s: [[[5.4, 0], [0, 2.6], [5.4, 7.4], [0, 10]]] },
  T: { w: 6, s: [[[0, 0], [6, 0]], [[3, 0], [3, 10]]] },
  U: { w: 5.6, s: [[[0, 0], [0, 7.2], [2.8, 10], [5.6, 7.2], [5.6, 0]]] },
  V: { w: 6, s: [[[0, 0], [3, 10], [6, 0]]] },
  W: { w: 7.6, s: [[[0, 0], [1.9, 10], [3.8, 3.4], [5.7, 10], [7.6, 0]]] },
  X: { w: 5.8, s: [[[0, 0], [5.8, 10]], [[5.8, 0], [0, 10]]] },
  Y: { w: 6, s: [[[0, 0], [3, 5.2], [6, 0]], [[3, 5.2], [3, 10]]] },
  Z: { w: 5.4, s: [[[0, 0], [5.4, 0], [0, 10], [5.4, 10]]] },
  0: { w: 5.4, s: [[[2.7, 0], [5.4, 3.2], [5.4, 6.8], [2.7, 10], [0, 6.8], [0, 3.2], [2.7, 0]]], closed: true },
  1: { w: 3, s: [[[0, 2.6], [3, 0], [3, 10]]] },
  2: { w: 5.4, s: [[[0, 2.6], [2.7, 0], [5.4, 2.6], [0, 10], [5.4, 10]]] },
  3: { w: 5.4, s: [[[0, 0], [5.4, 0], [1.6, 4.6], [5.4, 7.2], [2.7, 10], [0, 8]]] },
  4: { w: 5.6, s: [[[4.2, 10], [4.2, 0], [0, 7], [5.6, 7]]] },
  5: { w: 5.4, s: [[[5.4, 0], [0, 0], [0, 4.4], [5.4, 6.8], [2.7, 10], [0, 8.2]]] },
  6: { w: 5.4, s: [[[4.6, 0], [0, 6.4], [2.7, 10], [5.4, 7], [2.7, 4.2], [0.6, 5.6]]] },
  7: { w: 5.4, s: [[[0, 0], [5.4, 0], [1.6, 10]]] },
  8: { w: 5.4, s: [[[2.7, 0], [5.2, 2.5], [2.7, 5], [0.2, 2.5], [2.7, 0]], [[2.7, 5], [5.4, 7.5], [2.7, 10], [0, 7.5], [2.7, 5]]], closed: true },
  9: { w: 5.4, s: [[[0.8, 10], [5.4, 3.6], [2.7, 0], [0, 3], [2.7, 5.8], [4.8, 4.4]]] },
  "-": { w: 3.6, s: [[[0, 5.4], [3.6, 5.4]]] },
  "+": { w: 4.4, s: [[[0, 5.4], [4.4, 5.4]], [[2.2, 3.2], [2.2, 7.6]]] },
  "/": { w: 4, s: [[[4, 0], [0, 10]]] },
  "·": { w: 0, s: [[[0, 5], [0, 5.9]]] },
  ".": { w: 0, s: [[[0, 9.1], [0, 10]]] },
  ",": { w: 0.8, s: [[[0.8, 9.1], [0, 11]]] },
  ":": { w: 0, s: [[[0, 3.6], [0, 4.5]], [[0, 9.1], [0, 10]]] },
  "!": { w: 0, s: [[[0, 0], [0, 6.8]], [[0, 9.1], [0, 10]]] },
  "?": { w: 5, s: [[[0, 2.4], [2.5, 0], [5, 2.4], [2.5, 5], [2.5, 6.8]], [[2.5, 9.1], [2.5, 10]]] },
  "'": { w: 0.8, s: [[[0.8, 0], [0, 2.6]]] },
  "%": { w: 6.4, s: [[[6.4, 0], [0, 10]], [[1.2, 0.4], [2.4, 2.2], [1.2, 4], [0, 2.2], [1.2, 0.4]], [[5.2, 6], [6.4, 7.8], [5.2, 9.6], [4, 7.8], [5.2, 6]]] },
  $: { w: 5.4, s: [[[5.4, 1.4], [0, 3.6], [5.4, 6.4], [0, 8.6]], [[2.7, -0.6], [2.7, 10.6]]] },
  "→": { w: 6, s: [[[0, 5.4], [5.6, 5.4]], [[3, 2.6], [6, 5.4], [3, 8.2]]] },
  " ": { w: 2.6, s: [] }
};

const ACCENTS: Record<string, [string, string | null]> = { É: ["E", "aigu"], È: ["E", "grave"], Ê: ["E", "circ"], Ë: ["E", "trema"], À: ["A", "grave"], Â: ["A", "circ"], Ô: ["O", "circ"], Î: ["I", "circ"], Ù: ["U", "grave"], Û: ["U", "circ"], Ç: ["C", "cedille"], "’": ["'", null] };

function glyphFor(ch: string): Glyph {
  if (G[ch]) return G[ch];
  const acc = ACCENTS[ch];
  if (!acc) return G[" "];
  const base = G[acc[0]];
  if (!acc[1]) return base;
  const m = base.w / 2;
  const marks = ({
    aigu: [[[m - 0.8, -1.2], [m + 1, -3]]],
    grave: [[[m - 1, -3], [m + 0.8, -1.2]]],
    circ: [[[m - 1.4, -1.2], [m, -2.8], [m + 1.4, -1.2]]],
    trema: [[[m - 1.5, -2.6], [m - 1.5, -1.9]], [[m + 1.5, -2.6], [m + 1.5, -1.9]]],
    cedille: [[[m, 10], [m + 0.8, 11.6], [m - 0.6, 12.4]]]
  } as Record<string, Pt[][]>)[acc[1]];
  return { w: base.w, s: [...base.s, ...marks], closed: base.closed };
}

/** Largeur (en unités de la grille) d'un texte, pour centrer ou aligner. */
export function runeWidth(text: string, { tracking = 1.7 }: { tracking?: number } = {}): number {
  const chars = [...text.toUpperCase()];
  return chars.reduce((sum, ch, i) => sum + glyphFor(ch).w + (i < chars.length - 1 ? tracking : 0), 0);
}

let clipSeq = 0;

/** Unique dans la page (plusieurs textes par image). */
/**
 * Chemins SVG d'un texte en lettrage Valkyria Rune : bouts des traits coupés à plat en haut et en bas des lettres.
 * size = hauteur des capitales en pixels ; weight = épaisseur du trait (part de la hauteur).
 */
export interface RuneOptions { x: number; y: number; size: number; color?: string; weight?: number; tracking?: number; anchor?: "start" | "middle" | "end" }

export function rune(text: string, o: RuneOptions): string {
  const { size, color = "#ffffff", weight = 0.15, tracking = 1.7, anchor = "start" } = o;
  const k = size / 10;
  const total = runeWidth(text, { tracking }) * k;
  let x = o.x - (anchor === "middle" ? total / 2 : anchor === "end" ? total : 0);
  const sw = size * weight;
  const main: string[] = [];
  const extra: string[] = [];
  const extend = (pts: Pt[], end: 0 | 1): Pt => {
    const [px, py] = end === 0 ? pts[0] : pts[pts.length - 1];
    const [qx, qy] = end === 0 ? pts[1] : pts[pts.length - 2];
    const dx = px - qx, dy = py - qy;
    if (Math.abs(dy) < 1e-6) return [px, py];
    const t = Math.min((sw / 2 + 2) / Math.abs(dy), (3 * sw) / Math.hypot(dx, dy));
    return [px + dx * t, py + dy * t];
  };
  for (const ch of [...text.toUpperCase()]) {
    const g = glyphFor(ch);
    for (const line of g.s) {
      let pts: Pt[] = line.map(([gx, gy]) => [x + gx * k, o.y + gy * k]);
      const inBand = line.every(([, gy]) => gy >= 0 && gy <= 10);
      if (inBand && line.length > 1) {
        const onEdge = (gy: number) => gy === 0 || gy === 10;
        const first = line[0], last = line[line.length - 1];
        const closed = first[0] === last[0] && first[1] === last[1];
        if (!closed) {
          pts = [...pts];
          if (onEdge(first[1])) pts[0] = extend(pts, 0);
          if (onEdge(last[1])) pts[pts.length - 1] = extend(pts, 1);
        }
      }
      const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ") + (line.length > 2 && line[0][0] === line[line.length - 1][0] && line[0][1] === line[line.length - 1][1] ? " Z" : "");
      (inBand ? main : extra).push(`<path d="${d}"/>`);
    }
    x += (g.w + tracking) * k;
  }
  const id = `vr${++clipSeq}`;
  const x0 = o.x - (anchor === "middle" ? total / 2 : anchor === "end" ? total : 0) - sw * 2;
  const clip = `<clipPath id="${id}"><rect x="${x0.toFixed(1)}" y="${(o.y - sw / 2).toFixed(1)}" width="${(total + sw * 4).toFixed(1)}" height="${(size + sw).toFixed(1)}"/></clipPath>`;
  const style = `fill="none" stroke="${color}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="miter" stroke-miterlimit="4"`;
  return `<defs>${clip}</defs><g ${style} stroke-linecap="butt" clip-path="url(#${id})">${main.join("")}</g><g ${style} stroke-linecap="square">${extra.join("")}</g>`;
}

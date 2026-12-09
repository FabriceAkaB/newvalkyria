/** Calculs de couleur de la charte (pur) : RVB, CMJN pour l'imprimeur, contraste WCAG entre deux couleurs. */

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** CMJN approximatif (conversion simple, sans profil ICC) : à faire confirmer par l'imprimeur sur une épreuve. */
export function rgbToCmyk([r, g, b]: [number, number, number]): [number, number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const k = 1 - Math.max(R, G, B);
  if (k >= 1) return [0, 0, 0, 100];
  const c = (1 - R - k) / (1 - k);
  const m = (1 - G - k) / (1 - k);
  const y = (1 - B - k) / (1 - k);
  return [c, m, y, k].map((v) => Math.round(v * 100)) as [number, number, number, number];
}

function luminance(hex: string): number {
  const lin = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** Rapport de contraste WCAG 2 (1 à 21). */
export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

/** Verdict WCAG pour du texte : AAA ≥ 7, AA ≥ 4,5, « gros texte seulement » ≥ 3. */
export function contrastLevel(ratio: number): "AAA" | "AA" | "Gros texte" | "Insuffisant" {
  return ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "Gros texte" : "Insuffisant";
}

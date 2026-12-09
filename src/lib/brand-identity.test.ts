import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { contrast, rgbToCmyk, hexToRgb } from "./brand-color";
import { ACCOUNT_KITS, BRAND_COLORS, BRAND_COMBOS, BRAND_FORBIDDEN_PAIRS, BRAND_IMAGES, brandTokensCss } from "./brand-identity";
import { parseSourceParam } from "./trial-invite";

describe("identité visuelle", () => {
  it("aucun texte de compte ne dépasse la limite du réseau", () => {
    for (const k of ACCOUNT_KITS) for (const f of k.fields) if (f.limit) expect([...f.value].length, `${k.service} › ${f.label}`).toBeLessThanOrEqual(f.limit);
  });
  it("chaque image annoncée existe", () => {
    const files = new Set([...BRAND_IMAGES.map((i) => i.file), ...ACCOUNT_KITS.flatMap((k) => k.images)]);
    for (const f of files) expect(fs.existsSync(path.join(process.cwd(), "public/brand/reseaux", f)), f).toBe(true);
  });
  it("le lien de chaque compte coche son réseau dans le formulaire d'essai", () => {
    for (const k of ACCOUNT_KITS) {
      const src = new URL(k.link).searchParams.get("source");
      expect(parseSourceParam(src)).toEqual({ source: "reseaux", detail: k.service });
    }
    expect(parseSourceParam("n'importe quoi")).toBeNull();
  });
  it("chaque combinaison se lit (contraste AA d'au moins 4,5) et ses parts font 100 %", () => {
    const palette = new Set(BRAND_COLORS.map((c) => c.hex));
    for (const c of BRAND_COMBOS) {
      expect(contrast(c.text.fg, c.text.bg), `combinaison n° ${c.n}`).toBeGreaterThanOrEqual(4.5);
      expect(c.colors.reduce((a, x) => a + x.share, 0), `parts n° ${c.n}`).toBe(100);
      for (const x of c.colors) expect(palette.has(x.hex), `${x.hex} hors palette`).toBe(true);
    }
  });
  it("les paires interdites le sont vraiment", () => {
    for (const p of BRAND_FORBIDDEN_PAIRS) expect(contrast(p.fg, p.bg), p.why).toBeLessThan(4.5);
  });
  it("palette sans doublon, CMJN calculé, fichier de variables à jour", () => {
    expect(new Set(BRAND_COLORS.map((c) => c.hex)).size).toBe(BRAND_COLORS.length);
    expect(rgbToCmyk(hexToRgb("#09070E"))).toEqual([36, 50, 0, 95]);
    expect(fs.readFileSync(path.join(process.cwd(), "public/brand/valkyria-tokens.css"), "utf8")).toBe(brandTokensCss() + "\n");
  });
});

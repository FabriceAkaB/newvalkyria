import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ACCOUNT_KITS, BRAND_IMAGES } from "./brand-identity";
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
});

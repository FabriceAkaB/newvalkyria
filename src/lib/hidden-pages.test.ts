import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { HIDDEN_GROUPS, HIDDEN_PAGES, HIDDEN_WITHOUT_PREVIEW, safePreviewPath } from "@/lib/hidden-pages";

const APP = join(process.cwd(), "src/app");
const pagesOf = (dir: string): string[] =>
  readdirSync(join(APP, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pagesOf(`${dir}/${e.name}`) : e.name === "page.tsx" ? [dir] : []));

describe("pages cachées", () => {
  it("chaque page à lien du site est dans la galerie", () => {
    const listed = new Set([...HIDDEN_PAGES.map((p) => p.file), ...HIDDEN_WITHOUT_PREVIEW]);
    expect([...pagesOf("(contrat)"), ...pagesOf("(prive)")].filter((f) => !listed.has(f))).toEqual([]);
  });
  it("chaque fiche mène à une page qui existe, une seule fois, dans un groupe connu", () => {
    expect(HIDDEN_PAGES.filter((p) => !existsSync(join(APP, p.file, "page.tsx")))).toEqual([]);
    expect(new Set(HIDDEN_PAGES.map((p) => p.key)).size).toBe(HIDDEN_PAGES.length);
    expect(HIDDEN_PAGES.every((p) => HIDDEN_GROUPS.some((g) => g.key === p.group) && Boolean(p.path || p.empty))).toBe(true);
  });
  it("un aperçu reste sur notre site", () => {
    expect(safePreviewPath("/offre/abc_D-1?x=1")).toBe("/offre/abc_D-1?x=1");
    expect([safePreviewPath("//ailleurs.com"), safePreviewPath("https://ailleurs.com"), safePreviewPath("/\\x"), safePreviewPath(null)]).toEqual([null, null, null, null]);
  });
});

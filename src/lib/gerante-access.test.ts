import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Christine (gérante) ne doit jamais voir un bouton que le site lui refuse (JP, 24 déc. 2026) : la page Arbitres était
 *  ouverte pour elle, mais ses boutons répondaient « Non autorisé ». Chaque page qu'elle peut ouvrir est suivie jusqu'aux
 *  adresses que ses écrans appellent. */

const API = "src/app/api/admin";
/** Réservé à JP volontairement : son plan, son espace, les accès des éducateurs, le réglage d'envoi, les fichiers
 *  d'une saison (dans un livre de lieu, `LaunchFiles` reçoit l'adresse du livre, ouverte à la gérante). Les documents se vérifient
 *  un par un dans leur route (ceux des finances et du lancement restent à JP, les diapos des pratiques lui sont ouvertes). */
const JP_ONLY = ["/api/admin/mandalart", "/api/admin/moi", "/api/admin/moi/suivi", "/api/admin/courriel-config", "/api/admin/coach-portal", "/api/admin/coaches/[id]/invitation", "/api/admin/apercu/coach/[id]", "/api/admin/documents/[id]", "/api/admin/documents/[id]/download", "/api/admin/calendar-feed", "/api/admin/valkyria-lab", "/api/admin/lancement-saison/fichiers"];

const walk = (dir: string, name: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), name) : e.name === name ? [path.join(dir, e.name)] : []));
const read = (f: string) => fs.readFileSync(f, "utf8");
function screens(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file) || !fs.existsSync(file) || file.endsWith("admin-topbar.tsx")) return seen;
  seen.add(file);
  for (const m of read(file).matchAll(/from "@\/components\/([\w/.-]+)"/g)) screens(`src/components/${m[1]}.tsx`, seen);
  return seen;
}

describe("les boutons de la gérante", () => {
  it("aucune page ouverte à Christine n'appelle une adresse réservée à JP sans que ce soit voulu", () => {
    const closed = walk(API, "route.ts")
      .filter((f) => /!== "admin"\)|=== "admin"\)|roles: \["admin"\]/.test(read(f)) && !read(f).includes("gerante"))
      .map((f) => `/api/admin${path.dirname(f).slice(API.length)}`);
    expect(closed.length).toBeGreaterThan(5);
    const bad: string[] = [];
    for (const page of walk("src/app/(admin)/admin", "page.tsx")) {
      const gate = read(page).match(/requireAdmin\(([^)]*)\)/);
      if (!gate || (gate[1] && !gate[1].includes("gerante"))) continue;
      // « Prochaine saison » renvoie la gérante au rapport avant d'afficher quoi que ce soit.
      if (/if \(role !== "admin"\) redirect\(/.test(read(page))) continue;
      for (const s of screens(page))
        for (const m of read(s).matchAll(/["`](\/api\/admin\/[\w/${}.()-]+)/g)) {
          const url = m[1].replace(/\$\{[^}]*\}/g, "x");
          const hit = closed.find((c) => new RegExp(`^${c.replace(/\[[^\]]+\]/g, "[^/]+")}$`).test(url));
          if (hit && !JP_ONLY.includes(hit)) bad.push(`${path.dirname(page).split("/admin/").pop()} → ${hit} (${path.basename(s)})`);
        }
    }
    expect([...new Set(bad)]).toEqual([]);
  });
  it("les tournois lui sont ouverts au complet, prix compris (JP, 27 déc. 2026)", () => {
    for (const p of ["tournois", "tournois/[slug]", "nos-tournois", "nos-tournois/[id]"]) expect([p, read(`src/app/(admin)/admin/${p}/page.tsx`).match(/requireAdmin\(([^)]*)\)/)![1].includes("gerante")]).toEqual([p, true]);
  });
  it("le lancement lui est ouvert, sauf ce qui montre l'argent (JP, 26 déc. 2026)", () => {
    const gate = (p: string) => read(`src/app/(admin)/admin/${p}/page.tsx`).match(/requireAdmin\(([^)]*)\)/)![1].includes("gerante");
    expect(["lancement/saison", "lancement/saison/rapport", "lancement/horaire", "lancement/reservations", "lancement/marche", "lancement/marche/a-chercher", "lancement/marche/toutes", "lancement/guide", "lancement/interet", "lancement/calendrier", "methode-lieux", "methode-lieux/[id]", "methode-lieux/methode"].filter((p) => !gate(p))).toEqual([]);
    expect(["lancement", "lancement/plan-maitre", "lancement/groupes-terrains", "lancement/calendrier-preliminaire", "lancement/plan-maitre/ete", "lancement/plan-maitre/hiver", "lancement/projet", "lancement/simulation", "lancement/annee", "lancement/annee/[an]", "lancement/annee/[an]/[saison]", "lancement/terrains", "lancement/saisons", "lancement/voyage", "lancement/salaire", "lancement/salaire/rapport"].filter(gate)).toEqual([]);
    // Le rapport complet montre le salaire et la banque : elle ne l'a jamais, même en changeant l'adresse.
    expect(read("src/app/(admin)/admin/lancement/saison/rapport/page.tsx")).toContain("const forManager = isManager ||");
    expect(read("src/app/(admin)/admin/lancement/saison/page.tsx")).toMatch(/if \(role !== "admin"\) redirect/);
  });
});

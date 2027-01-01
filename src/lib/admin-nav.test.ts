import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ADMIN_NAV, findActive, hubPages, searchPages, TODAY_HUB, visibleTabs } from "./admin-nav";

const hubs = [TODAY_HUB, ...ADMIN_NAV.flatMap((s) => s.hubs)];

describe("menu de l'admin", () => {
  it("jamais plus de 6 onglets par rubrique ni 6 vues par onglet", () => {
    for (const h of hubs) {
      expect(h.tabs.length, h.label).toBeLessThanOrEqual(6);
      for (const t of h.tabs) if (t.views) expect(t.views.length, `${h.label} › ${t.label}`).toBeLessThanOrEqual(6);
    }
  });
  it("chaque page est au menu une seule fois, et existe", () => {
    const all = hubs.flatMap((h) => hubPages(h, "admin").map((x) => x.page.href));
    expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]);
    const dir = path.join(process.cwd(), "src/app/(admin)");
    for (const href of all) {
      const p = href.replace("{saison}", "[seasonId]").replace(/^\/admin\/programme\/.+/, "/admin/programme/[slug]");
      expect(fs.existsSync(path.join(dir, p, "page.tsx")), href).toBe(true);
    }
  });
  it("une page rangée dans une vue garde son onglet allumé", () => {
    const a = findActive("/admin/matchs/carte", "admin");
    expect([a?.hub.key, a?.tab.label, a?.page.label]).toEqual(["matchs", "Clubs", "Carte"]);
    expect(findActive("/admin/saison/automne-hiver-2026/capacite", "admin")?.tab.label).toBe("Horaire et places");
  });
  it("un seul Lancement de saison et un Calendrier préliminaire à part", () => {
    const section = ADMIN_NAV.find((s) => s.key === "lancement")!;
    expect(section.hubs.map((h) => h.label)).toEqual(["Lancement de saison", "Calendrier préliminaire", "Marché potentiel", "Méthode de lancement de lieu"]);
    expect(section.hubs[0].tabs.map((t) => t.label)).toEqual(["Vue d'ensemble & Budgets", "Été 2027", "Hiver 2027-2028", "Simulations", "Groupes & Terrains", "Voyage 2028"]);
    for (const p of ["", "/plan-maitre", "/plan-maitre/ete", "/plan-maitre/hiver", "/saison", "/simulation", "/terrains", "/voyage", "/annee/2027", "/projet"]) expect(findActive("/admin/lancement" + p, "admin")?.hub.key, p).toBe("lancement");
    for (const p of ["calendrier-preliminaire", "horaire", "calendrier"]) expect(findActive("/admin/lancement/" + p, "admin")?.hub.key, p).toBe("calendrier-preliminaire");
    expect(visibleTabs(section.hubs[0], "gerante")[0].href).toBe("/admin/lancement/saison");
    expect(visibleTabs(section.hubs[1], "gerante")[0].href).toBe("/admin/lancement/horaire");
  });
  it("le plan 300K, les habitudes et le plan de JP sont dans l'espace Académie, pour lui seul", () => {
    const section = ADMIN_NAV.find((s) => s.key === "plan-300k")!;
    expect(section.space).toBeUndefined();
    for (const p of ["suivi", "suivi/mois", "lancement", "lancement/portes", "habitudes", "plan"]) expect(section.hubs.map((h) => h.key), p).toContain(findActive("/admin/moi/" + p, "admin")?.hub.key);
    for (const h of section.hubs) expect(visibleTabs(h, "gerante"), h.label).toEqual([]);
  });
  it("la gérante ne voit aucune page réservée, même dans une vue", () => {
    for (const h of hubs) for (const { page } of hubPages(h, "gerante")) expect(page.adminOnly, page.href).toBeFalsy();
    const reseaux = visibleTabs(hubs.find((h) => h.key === "contenu-tableau")!, "gerante").at(-1)!;
    expect([reseaux.href, reseaux.views]).toEqual(["/admin/reseaux", undefined]);
  });
});

describe("recherche de pages", () => {
  it("trouve une page par son nom sans accents, et cache à la gérante ce qui est réservé", () => {
    expect(searchPages("carnet clubs", "admin").some((h) => h.href === "/admin/matchs/adversaires")).toBe(true);
    expect(searchPages("adversaires", "admin").some((h) => h.href === "/admin/matchs/adversaires")).toBe(true);
    expect(searchPages("tresorerie", "admin").some((h) => h.href === "/admin/revenus/tresorerie")).toBe(true);
    expect(searchPages("tresorerie", "gerante").some((h) => h.href === "/admin/revenus/tresorerie")).toBe(false);
    expect(searchPages("x", "admin")).toEqual([]);
  });
});

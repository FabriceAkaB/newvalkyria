import { describe, expect, it } from "vitest";

import {
  DEFAULT_JERSEY_SETTINGS,
  JERSEY_TASK_LEAD_DAYS,
  isMonthDay,
  jerseyLabel,
  jerseyOrderQuantity,
  jerseyOrderTask,
  jerseySeasonOf,
  normalizeJerseySettings,
  upcomingJerseyOrders
} from "@/lib/season-jersey";

const settings = normalizeJerseySettings({ colors: { ete: "bleu royal", hiver: "noir" }, unitCostCents: 2500, orderBy: { ete: "04-15", hiver: "07-15" } });

describe("maillot de la saison", () => {
  it("reconnaît la saison d'été et la saison d'automne / hiver", () => {
    expect(jerseySeasonOf("ete-2026", "Saison Été 2026")).toBe("ete");
    expect(jerseySeasonOf("x", "Saison Été 2027")).toBe("ete");
    expect(jerseySeasonOf("automne-hiver-2026", "Saison Automne / Hiver 2026")).toBe("hiver");
    expect(jerseySeasonOf("demo", "Démo (comptes de test)")).toBe("hiver");
    // « complete » ou « comité » ne sont pas l'été.
    expect(jerseySeasonOf("complete", "Saison complète du comité")).toBe("hiver");
  });

  it("donne une couleur par saison, ou dit qu'elle est à choisir", () => {
    expect(jerseyLabel("ete", settings)).toBe("Maillot d’été bleu royal");
    expect(jerseyLabel("hiver", settings)).toBe("Maillot d’hiver noir");
    expect(jerseyLabel("ete", DEFAULT_JERSEY_SETTINGS)).toBe("Maillot d’été (couleur à choisir)");
  });

  it("garde des réglages valides même quand la base contient n'importe quoi", () => {
    expect(normalizeJerseySettings(null)).toEqual(DEFAULT_JERSEY_SETTINGS);
    const s = normalizeJerseySettings({ colors: { ete: "  bleu   ciel ", hiver: 5 }, unitCostCents: -3, orderBy: { ete: "02-30", hiver: "13-01" } });
    expect(s.colors).toEqual({ ete: "bleu ciel", hiver: "" });
    expect(s.unitCostCents).toBeNull();
    expect(s.orderBy).toEqual(DEFAULT_JERSEY_SETTINGS.orderBy);
    // Le 29 février n'existe pas 3 années sur 4 : jamais une date limite.
    expect(isMonthDay("02-29")).toBe(false);
    expect(isMonthDay("02-28")).toBe(true);
    expect(isMonthDay("04-31")).toBe(false);
  });

  it("commande les filles de la saison plus 10 %, arrondi à la dizaine", () => {
    expect(jerseyOrderQuantity(89)).toBe(100);
    expect(jerseyOrderQuantity(90)).toBe(100);
    expect(jerseyOrderQuantity(91)).toBe(110);
    expect(jerseyOrderQuantity(0)).toBe(0);
  });

  it("prévoit la prochaine commande de chaque saison, celle de l'an prochain une fois la date passée", () => {
    const orders = upcomingJerseyOrders("2026-12-04", settings);
    expect(orders.map((o) => [o.kind, o.orderBy, o.seasonLabel, o.ref])).toEqual([
      ["ete", "2027-04-15", "Été 2027", "maillots:ete:2027"],
      ["hiver", "2027-07-15", "Automne / Hiver 2027-2028", "maillots:hiver:2027"]
    ]);
    // Le jour même de la date limite, la commande de cette année reste la bonne.
    expect(upcomingJerseyOrders("2027-04-15", settings)[0].orderBy).toBe("2027-04-15");
    expect(upcomingJerseyOrders("2027-04-16", settings).find((o) => o.kind === "ete")!.orderBy).toBe("2028-04-15");
  });

  it("crée la tâche 45 jours avant la date limite, avec la couleur, la quantité et le coût", () => {
    const ete = upcomingJerseyOrders("2026-12-04", settings)[0];
    expect(ete.taskFrom).toBe("2027-03-01");
    expect(JERSEY_TASK_LEAD_DAYS).toBe(45);
    expect(jerseyOrderTask(ete, settings, 89, "2027-02-28")).toBeNull();
    const task = jerseyOrderTask(ete, settings, 89, "2027-03-01")!;
    expect(task.title).toBe("Commander les maillots de la saison Été 2027 (bleu royal) : environ 100");
    expect(task.due).toBe("2027-04-15");
    expect(task.details).toContain("jamais facturé aux parents");
    expect(task.details).toMatch(/environ 2\s500 \$/u);
  });

  it("rappelle de choisir la couleur quand elle manque", () => {
    const order = upcomingJerseyOrders("2027-06-01", DEFAULT_JERSEY_SETTINGS).find((o) => o.kind === "hiver")!;
    const task = jerseyOrderTask(order, DEFAULT_JERSEY_SETTINGS, 0, "2027-06-01")!;
    expect(task.title).toBe("Commander les maillots de la saison Automne / Hiver 2027-2028");
    expect(task.details).toContain("Couleur : à choisir");
    expect(task.details).toContain("Quantité : selon les inscriptions.");
  });
});

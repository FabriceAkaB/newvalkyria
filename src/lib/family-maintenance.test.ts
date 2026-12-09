import { describe, expect, it } from "vitest";

import { readMaintenance, sectionForPath } from "@/lib/family-maintenance";

describe("espace famille en maintenance", () => {
  it("sans réglage, Valkyria Lab et les points sont en maintenance", () => {
    expect([...readMaintenance(null)].sort()).toEqual(["lab", "points"]);
    expect([...readMaintenance("pas du json")].sort()).toEqual(["lab", "points"]);
  });
  it("le réglage enregistré fait foi, même vide", () => {
    expect([...readMaintenance("[]")]).toEqual([]);
    expect([...readMaintenance(["points", "inconnue"])]).toEqual(["points"]);
  });
  it("retrouve la section d'une page", () => {
    expect(sectionForPath("/compte/lab")).toBe("lab");
    expect(sectionForPath("/compte/championne")).toBe("points");
    expect(sectionForPath("/compte/espace")).toBeNull();
  });
});

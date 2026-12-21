import { describe, expect, it } from "vitest";

import { boxCost, boxStep, countSteps, duplicateNumbers, EMPTY_BOX, normalizeBoxCosts, sizeCounts } from "@/lib/jersey-box";

const measured = { ...EMPTY_BOX, shirtSize: "m", shortSize: "M", sockSize: "3" };
const named = { ...measured, shirtName: "LÉA", shirtNumber: "7" };

describe("boîte livrée à la maison", () => {
  it("suit chaque fille, étape par étape", () => {
    expect(boxStep(EMPTY_BOX, false)).toBe("mesurer");
    expect(boxStep(measured, false)).toBe("nom");
    expect(boxStep(named, false)).toBe("monter");
    expect(boxStep({ ...named, ready: true, deliverOn: "2027-05-15" }, false)).toBe("planifier");
    expect(boxStep({ ...named, ready: true, deliverOn: "2027-05-15", address: "1 rue X" }, false)).toBe("livrer");
    expect(boxStep(named, true)).toBe("video");
    expect(boxStep({ ...named, videoReceived: true }, true)).toBe("fait");
    expect(countSteps([{ box: EMPTY_BOX, delivered: false }, { box: named, delivered: true }])).toMatchObject({ mesurer: 1, video: 1 });
  });
  it("compte les tailles et trouve les numéros en double dans un même groupe", () => {
    expect(sizeCounts([{ box: measured }, { box: { ...measured, shirtSize: "M" } }], "shirtSize")).toEqual([{ size: "M", count: 2 }]);
    const row = (playerName: string, ageLabel: string) => ({ playerName, ageLabel, box: named });
    expect(duplicateNumbers([row("A", "2015"), row("B", "2015"), row("C", "2016")])).toEqual(["n° 7 (2015) : A, B"]);
  });
  it("dit quels prix manquent au lieu d'inventer un total", () => {
    const c = boxCost(normalizeBoxCosts({ chandail: 2000, boite: 500, bas: -1 }), 10);
    expect(c).toMatchObject({ unitCents: 2500, totalCents: 25000 });
    expect(c.missing).toContain("Bas");
    expect(c.missing).not.toContain("Chandail vierge");
  });
});

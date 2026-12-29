import { describe, expect, it } from "vitest";

import { heldPlaces, installmentsLabel, offerPlanSchedule, readOfferInstallments, splitSchedule } from "@/lib/offer-installments";
import { parsePlanSchedule } from "@/lib/payment-plan";

const plan = [
  { amountCents: 10780, dueDate: null },
  { amountCents: 10780, dueDate: "2027-02-01" },
  { amountCents: 10780, dueDate: "2027-03-01" }
];

describe("versements d'une offre personnelle", () => {
  it("lit 3 versements dont le total est celui de l'offre", () => {
    const items = readOfferInstallments(plan, 32340, "2026-12-30")!;
    expect(items).toHaveLength(3);
    const schedule = parsePlanSchedule(offerPlanSchedule(items, "2026-12-30"))!;
    expect(schedule.map((s) => s.dueDate)).toEqual(["2026-12-30", "2027-02-01", "2027-03-01"]);
    expect(schedule.reduce((t, s) => t + s.amountCents, 0)).toBe(32340);
  });

  it("une offre sans calendrier reste un paiement unique", () => {
    expect(readOfferInstallments(null, 65345, "2026-12-30")).toBeNull();
    expect(readOfferInstallments(undefined, 65345, "2026-12-30")).toBeNull();
    expect(readOfferInstallments([], 65345, "2026-12-30")).toBeNull();
  });

  it("refuse un total faux, une date passée ou en désordre", () => {
    expect(readOfferInstallments(plan, 32341, "2026-12-30")).toBeNull();
    expect(readOfferInstallments(plan, 32340, "2027-02-01")).toBeNull();
    expect(readOfferInstallments([plan[0], plan[2], plan[1]], 32340, "2026-12-30")).toBeNull();
    expect(readOfferInstallments([{ amountCents: 10780, dueDate: "2026-12-30" }, plan[1], plan[2]], 32340, "2026-12-30")).toBeNull();
    expect(readOfferInstallments([{ amountCents: 0, dueDate: null }, { amountCents: 32340, dueDate: "2027-02-01" }], 32340, "2026-12-30")).toBeNull();
  });

  it("partage entre deux sœurs sans perdre un cent", () => {
    const s = [{ amountCents: 21561, dueDate: "2026-12-30" }, { amountCents: 21560, dueDate: "2027-02-01" }];
    const [a, b] = splitSchedule(s, 2);
    expect(a.map((x) => x.amountCents)).toEqual([10781, 10780]);
    expect(b.map((x) => x.amountCents)).toEqual([10780, 10780]);
    expect(splitSchedule(s, 1)).toEqual([s]);
  });

  it("écrit le libellé du bouton", () => {
    expect(installmentsLabel(readOfferInstallments(plan, 32340, "2026-12-30")!, (c) => `${c / 100} $`)).toBe("3 versements de 107.8 $");
  });

  it("une place gardée compte pour les autres, jamais contre la fille elle-même", () => {
    const o = [{ registrations: [{ registrationId: "a", timeSlotTemplateId: "lundi" }] }, { registrations: [{ registrationId: "a", timeSlotTemplateId: "lundi" }, { registrationId: "b", timeSlotTemplateId: "mercredi" }] }, { registrations: null }];
    expect(Object.fromEntries(heldPlaces(o))).toEqual({ lundi: 1, mercredi: 1 });
    expect(Object.fromEntries(heldPlaces(o, ["a"]))).toEqual({ mercredi: 1 });
  });
});

import { describe, expect, it } from "vitest";

import { normalizeManualRegistration } from "@/lib/manual-registration";

const ctx = { eligibleYears: [2018, 2019], today: "2026-12-20", actor: "JP", remainingPlaces: 7 };
const base = { playerFirstName: " Nico ", playerLastName: "Brutus", birthYear: "2018", parentName: "Paola", parentEmail: "Parent@Example.com", parentPhone: "514", amountCents: 29900, method: "comptant" };

describe("normalizeManualRegistration", () => {
  it("garde la saisie et écrit la note de paiement", () => {
    const r = normalizeManualRegistration(base, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.playerFirstName).toBe("Nico");
    expect(r.value.birthYear).toBe(2018);
    expect(r.value.parentEmail).toBe("parent@example.com");
    expect(r.value.comments).toBe("Payé comptant (299,00 $), inscrit à la main par JP le 2026-12-20.");
  });
  it("accepte une année vide", () => {
    const r = normalizeManualRegistration({ ...base, birthYear: "" }, ctx);
    expect(r.ok && r.value.birthYear).toBe(null);
  });
  it("refuse une année hors du programme, un montant nul, un groupe complet", () => {
    expect(normalizeManualRegistration({ ...base, birthYear: 2015 }, ctx).ok).toBe(false);
    expect(normalizeManualRegistration({ ...base, amountCents: 0 }, ctx).ok).toBe(false);
    expect(normalizeManualRegistration({ ...base, method: "x" }, ctx).ok).toBe(false);
    expect(normalizeManualRegistration(base, { ...ctx, remainingPlaces: 0 }).ok).toBe(false);
  });
});

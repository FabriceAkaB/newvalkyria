import { describe, expect, it } from "vitest";

import { SPONSOR_PLACES } from "@/lib/season-launch";
import { sponsorshipGoalCents } from "@/lib/sponsorship-2027";

describe("places des commanditaires", () => {
  it("une place retirée de la vente ne compte plus dans l'objectif ; un prix négocié garde le tarif", () => {
    expect(sponsorshipGoalCents([{ status: "sold", price_cents: 350_000, list_price_cents: 1_000_000 }, { status: "retired", price_cents: 500_000, list_price_cents: 500_000 }, { status: "available", price_cents: 60_000, list_price_cents: null }])).toBe(1_060_000);
  });
  it("le dos du chandail n'a aucun commanditaire", () => {
    expect(SPONSOR_PLACES.map((p) => p.slot)).toEqual(["titre", "manche-gauche", "manche-droite"]);
  });
});

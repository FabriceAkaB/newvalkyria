import { describe, expect, it } from "vitest";

import { matchOrphanPayment, normName, sameName } from "@/lib/stripe-orphan-match";

const regs = [
  { id: "val", parentEmail: "roberto__dangelo@hotmail.com", parentName: "Roberto  D'Angelo", priceCents: 65345 },
  { id: "ali", parentEmail: "x@y.com", parentName: "Claudie Tremblay", priceCents: 65345 }
];
const offers = [
  { token: "old", amountCents: 71921, registrationIds: ["val"] },
  { token: "main", amountCents: 65345, registrationIds: ["val"] }
];

describe("matchOrphanPayment", () => {
  it("relie le paiement de Roberto à l'offre de Valentina (cas du 9 déc.)", () => {
    expect(matchOrphanPayment({ email: "Roberto__dangelo@hotmail.com", name: "Roberto D'Angelo", amountCents: 65345 }, regs, offers)).toEqual({
      kind: "offer",
      offerToken: "main",
      registrationIds: ["val"],
      by: "courriel"
    });
  });

  it("retrouve la famille par le nom quand le courriel est différent", () => {
    const m = matchOrphanPayment({ email: "autre@gmail.com", name: "D’Angelo Roberto", amountCents: 65345 }, regs, offers);
    expect(m).toMatchObject({ kind: "offer", offerToken: "main", by: "nom" });
  });

  it("sans offre, le prix du programme suffit", () => {
    expect(matchOrphanPayment({ email: "x@y.com", name: null, amountCents: 65345 }, regs, [])).toEqual({ kind: "registration", registrationId: "ali", by: "courriel" });
  });

  it("refuse un montant qui ne correspond à rien", () => {
    expect(matchOrphanPayment({ email: "x@y.com", name: null, amountCents: 12000 }, regs, []).kind).toBe("none");
  });

  it("refuse un inconnu", () => {
    expect(matchOrphanPayment({ email: "inconnu@a.com", name: "Jean Untel", amountCents: 65345 }, regs, offers)).toMatchObject({ kind: "none" });
  });

  it("refuse deux inscriptions au même prix pour la même famille (deux sœurs, un seul paiement)", () => {
    const two = [...regs, { id: "soeur", parentEmail: "x@y.com", parentName: "Claudie Tremblay", priceCents: 65345 }];
    expect(matchOrphanPayment({ email: "x@y.com", name: null, amountCents: 65345 }, two, []).kind).toBe("none");
  });

  it("noms : accents, apostrophes, ordre", () => {
    expect(normName("Éva-Rose D’Angelo")).toBe("eva rose d angelo");
    expect(sameName("Roberto D'Angelo", "d angelo roberto")).toBe(true);
    expect(sameName("Ana", "Ana")).toBe(false);
  });
});

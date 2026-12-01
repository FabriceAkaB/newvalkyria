import { describe, expect, it } from "vitest";

import { familyTodos } from "@/lib/family-todo";

const base = { verified: true, girls: [], surveys: [], pickups: [], failed: [] };
describe("à faire de la famille", () => {
  it("rien à faire : liste vide", () => expect(familyTodos({ ...base, girls: [{ firstName: "Léa", sheet: true, consent: "non" }] })).toEqual([]));
  it("le versement refusé d'abord, puis le colis, le sondage, les photos et la fiche", () => {
    const t = familyTodos({ verified: true, girls: [{ firstName: "Léa", sheet: false, consent: "sans-reponse" }, { firstName: "Mia", sheet: true, consent: "sans-reponse" }], surveys: [{ title: "Sondage", token: "s" }], pickups: [{ items: "Short", token: "p" }], failed: [{ label: "Versement 2", amount: "100 $", href: "/x" }] });
    expect(t.map((x) => x.key)).toEqual(["paiement-Versement 2", "colis-p", "sondage-s", "photos", "fiche"]);
    expect(t[3].title).toBe("Photos de Léa et Mia : votre réponse");
  });
  it("courriel pas confirmé : ni photos ni fiche (le bandeau le demande déjà)", () => expect(familyTodos({ ...base, verified: false, girls: [{ firstName: "Léa", sheet: false, consent: "sans-reponse" }] })).toEqual([]));
});

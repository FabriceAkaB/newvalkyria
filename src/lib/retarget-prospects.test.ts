import { describe, expect, it } from "vitest";

import { movedToProspects, retargetList, type RetargetInput } from "@/lib/retarget-prospects";

const now = new Date("2026-12-08T15:00:00Z");
const row = (o: Partial<RetargetInput>): RetargetInput => ({ id: o.id ?? Math.random().toString(), status: "pending", isTrial: false, createdAt: "2026-10-02T04:00:00Z", firstName: "Léa", lastName: "Beauvais", parentName: null, parentEmail: "a@x.ca", parentPhone: null, dob: "2015-04-02", program: "TV", source: null, ...o });

describe("filles à recibler", () => {
  it("formulaire pas payé, annulée et indisponible y vont ; une fille une seule fois", () => {
    const list = retargetList(
      [row({ id: "1" }), row({ id: "2", createdAt: "2026-10-01T00:00:00Z" }), row({ id: "3", firstName: "Zoé", lastName: "Sauvé", status: "cancelled" }), row({ id: "4", firstName: "Aya", lastName: "Ikbal", status: "unavailable" })],
      [],
      [],
      now
    );
    expect(list.map((g) => [g.name, g.reason, g.forms])).toEqual([
      ["Léa Beauvais", "pas-paye", 2],
      ["Zoé Sauvé", "annulee", 1],
      ["Aya Ikbal", "indisponible", 1]
    ]);
    expect(list[0].birthYear).toBe(2015);
  });

  it("payée ailleurs (nom ou prénom + courriel) ou à l'essai : jamais dans la liste", () => {
    const list = retargetList(
      [row({ id: "1", firstName: "Sophie anne", lastName: "Bergeron", status: "cancelled" }), row({ id: "2", firstName: "Maddi", lastName: "Scott", parentEmail: "j@x.ca" }), row({ id: "3", firstName: "Aurélie", lastName: "Beauregard" })],
      [{ firstName: "Sophie-Anne", lastName: "Bergeron", parentEmail: "autre@x.ca" }, { firstName: "Maddi", lastName: "St-Onge Scott", parentEmail: "J@x.ca" }],
      [{ firstName: "Aurélie ", lastName: " Beauregard", parentEmail: "a@x.ca" }],
      now
    );
    expect(list).toEqual([]);
  });

  it("un formulaire de moins de 2 jours reste dans les inscriptions ; un essai en attente aussi", () => {
    expect(movedToProspects(row({ createdAt: "2026-12-07T20:00:00Z" }), now)).toBe(false);
    expect(movedToProspects(row({ isTrial: true }), now)).toBe(false);
    expect(movedToProspects(row({}), now)).toBe(true);
  });
});

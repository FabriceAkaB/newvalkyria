import { describe, expect, it } from "vitest";

import { aroundLabel, birthdayChecks, cakeOrderEmail, chosenPractice, currentBirthday, normalizeChoice, normalizeParty, partyNoticeEmail, partyOptions, partyPractice, splitPeople, whenLabel, type PartyPerson } from "@/lib/birthday-party";

const p = (id: string, date: string) => ({ id, date, start: "18:00", label: "G" });

describe("fêter un anniversaire à la pratique", () => {
  it("choisit la pratique la plus proche, après plutôt qu'avant", () => {
    expect(partyPractice("2027-01-13", [p("a", "2027-01-11"), p("b", "2027-01-15")])?.id).toBe("b");
    expect(partyPractice("2027-01-13", [p("a", "2027-01-13"), p("b", "2027-01-14")])?.id).toBe("a");
    expect(partyPractice("2027-01-13", [p("a", "2027-01-11"), p("b", "2027-01-18")])?.id).toBe("a");
  });
  it("pendant le congé des Fêtes, c'est la première pratique du retour", () => {
    expect(partyPractice("2026-12-25", [p("a", "2026-12-10"), p("b", "2027-01-04"), p("c", "2027-01-06")])?.id).toBe("b");
    expect(partyPractice("2026-12-25", [p("b", "2027-02-20")])).toBeNull();
  });
  it("le parent choisit avant, le jour même ou après ; une pratique annulée revient à la plus proche", () => {
    const list = [p("tot", "2027-01-09"), p("jour", "2027-01-13"), p("apres", "2027-01-18"), p("loin", "2027-02-10")];
    expect(partyOptions("2027-01-13", list, "2027-01-03").map((x) => x.id)).toEqual(["tot", "jour", "apres"]);
    expect(partyOptions("2027-01-13", list, "2027-01-08").map((x) => x.id)).toEqual(["jour", "apres"]);
    expect(partyOptions("2026-12-25", list, "2026-12-26").map((x) => x.id)).toEqual(["tot", "jour", "apres"]);
    const choice = (practiceId: string | null) => normalizeChoice({ year: 2027, answer: practiceId ? "pratique" : "aucune", practiceId }, 2027);
    expect(chosenPractice("2027-01-13", list, choice("tot"))?.id).toBe("tot");
    expect(chosenPractice("2027-01-13", list, choice("annulee"))?.id).toBe("jour");
    expect(chosenPractice("2027-01-13", list, choice(null))).toBeNull();
    expect(normalizeChoice({ year: 2026, answer: "aucune" }, 2027)).toBeNull();
    expect([aroundLabel("2027-01-13", "2027-01-13"), aroundLabel("2027-01-13", "2027-01-12"), aroundLabel("2027-01-13", "2027-01-15")]).toEqual(["Le jour même de sa fête", "1 jour avant sa fête", "2 jours après sa fête"]);
  });
  it("signale ce qui n'est pas parti, à partir des fêtes de janvier", () => {
    const m = (name: string, dob: string, sentYear: number | null, paused = false) => ({ name, dob, paused, sentYear, error: null });
    const list = [m("dec", "2016-12-28", null), m("oubli", "2016-01-08", null), m("ok", "2016-01-08", 2027), m("pause", "2016-01-08", null, true), m("jour", "2016-01-10", null), m("loin", "2016-01-20", null)];
    expect(birthdayChecks(list, [], "2027-01-10", 9).map((c) => c.name)).toEqual(["oubli"]);
    expect(birthdayChecks(list, [], "2027-01-10", 12).map((c) => c.name)).toEqual(["oubli", "jour"]);
    const n = (name: string, birthday: string, first: string, sent: boolean) => ({ name, birthday, first, sent });
    expect(birthdayChecks([], [n("tard", "2027-01-13", "2027-01-13", false), n("fait", "2027-01-13", "2027-01-13", true), n("tot", "2027-01-17", "2027-01-17", false), n("dec", "2026-12-22", "2027-01-12", false)], "2027-01-10", 9).map((c) => c.name)).toEqual(["tard"]);
  });
  it("garde une fête passée tant qu'elle n'a pas été soulignée", () => {
    expect(currentBirthday("2016-12-25", "2027-01-02", () => true)).toBe("2026-12-25");
    expect(currentBirthday("2016-12-25", "2027-01-02", () => false)).toBe("2027-12-25");
    expect(currentBirthday("2016-01-05", "2027-01-02", () => true)).toBe("2027-01-05");
  });
  it("sépare aujourd'hui, bientôt, et le rappel des 3 prochains jours", () => {
    const who = (key: string, birthday: string, party: string | null): PartyPerson => ({ key, kind: "fille", name: key, birthday, party: party ? p(key, party) : null });
    const r = splitPeople([who("loin", "2027-01-12", null), who("fete", "2027-01-02", "2027-01-05"), who("demain", "2027-01-06", null), who("jour", "2027-01-05", "2027-01-07")], "2027-01-05");
    expect(r.now.map((x) => x.key)).toEqual(["fete", "jour"]);
    expect(r.soon.map((x) => x.key)).toEqual(["demain", "loin"]);
    expect(r.popup.map((x) => x.key)).toEqual(["fete", "jour", "demain"]);
    expect(whenLabel("2027-01-06", "2027-01-05")).toBe("demain");
  });
  it("aucune commande automatique sans commerce", () => {
    expect(normalizeParty({ cakeOn: true, autoOrder: true, supplierEmail: "pas un courriel" })).toMatchObject({ autoOrder: false, supplierEmail: "" });
    expect(normalizeParty({ cakeOn: true, autoOrder: true, supplierEmail: "a@b.ca", kinds: { "01": "flocon", "13": "x" } })).toMatchObject({ autoOrder: true, kinds: { "01": "flocon" } });
  });
  it("écrit la commande avec le prénom seulement, et demande les allergies au parent", () => {
    const s = normalizeParty({ kinds: { "01": "flocon de neige" } });
    expect(cakeOrderEmail(s, [{ firstName: "Léa", age: 9, on: "2027-01-05" }]).text).toContain("Léa, 9 ans : pour le mardi 5 janvier (flocon de neige)");
    expect(partyNoticeEmail({ parentName: "Marie Roy", firstName: "Léa", party: p("a", "2027-01-05"), cake: true, link: "https://x/fete/t" }).text).toMatch(/Marie[\s\S]*allergie/);
    expect(partyNoticeEmail({ parentName: null, firstName: "Léa", party: p("a", "2027-01-05"), cake: false, link: "https://x/fete/t" }).text).not.toMatch(/gâteau/);
  });
});

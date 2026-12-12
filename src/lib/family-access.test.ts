import { describe, expect, it } from "vitest";

import { accessReason, eventIdOf, familyReason, seesPractice, teamMismatch, type GirlAccess } from "@/lib/family-access";

const AV = { teamId: "av", teamName: "Équipe 2016-2017 AV", kind: "match", section: "joueuse" as const, eventIds: [1, 2], mcsName: "Dalie Test" };
const INT = { teamId: "int", teamName: "Équipe 2016-2017 INT", kind: "match", section: "remplacante" as const, eventIds: [9], mcsName: "Dalie Test" };
const dalie: GirlAccess = { key: "dalie test", firstName: "Dalie", lastName: "Test", memberships: [AV, INT] };
const known = new Set([1, 2, 3, 8, 9]);

describe("accessReason", () => {
  it("une remplaçante de l'INT ne voit pas les matchs de l'INT (le cas signalé par une maman)", () => {
    expect(accessReason(dalie, { teamId: "int", eventId: 8, when: "a-venir" }, known)).toBeNull();
    expect(accessReason(dalie, { teamId: "int", eventId: 8, when: "passe", participantKeys: ["autre fille"] }, known)).toBeNull();
  });
  it("son équipe, avec la raison", () => expect(accessReason(dalie, { teamId: "av", eventId: 1, when: "a-venir" }, known)?.text).toBe("Dalie joue dans l'équipe 2016-2017 AV"));
  it("invitée à un match précis", () => expect(accessReason(dalie, { teamId: "int", eventId: 9, when: "a-venir" }, known)?.kind).toBe("invitee"));
  it("présente au match d'une autre équipe", () => expect(accessReason({ ...dalie, memberships: [] }, { teamId: "int", eventId: 8, when: "passe", participantKeys: ["dalie test"] }, known)?.kind).toBe("presente"));
  it("nom écrit autrement dans MonClubSportif : reconnue par son nom MCS", () => expect(accessReason({ ...dalie, key: "dalie t castanha" }, { teamId: "x", eventId: 8, when: "passe", participantKeys: ["dalie test"] }, known)?.kind).toBe("presente"));
  it("match à venir de son équipe où elle n'est pas assignée : pas montré ; pas encore lu : montré", () => {
    expect(accessReason(dalie, { teamId: "av", eventId: 3, when: "a-venir" }, known)).toBeNull();
    expect(accessReason(dalie, { teamId: "av", eventId: 77, when: "a-venir" }, known)?.kind).toBe("equipe");
  });
  it("match à l'interne 2016-2017 AV contre INT : les deux équipes le voient (un événement MCS par équipe)", () => {
    const lea: GirlAccess = { key: "lea int", firstName: "Léa", lastName: "Int", memberships: [{ ...INT, section: "joueuse", eventIds: [40], mcsName: "Léa Int" }] };
    const match = { teamId: "av", eventId: null, when: "passe" as const, matchEventIds: [2, 40] };
    expect(accessReason(lea, match, known)?.text).toBe("Léa joue dans l'équipe 2016-2017 INT");
    expect(accessReason(dalie, match, known)?.kind).toBe("equipe");
    // Remplaçante assignée à ce match seulement : invitée. Pas assignée : rien.
    expect(accessReason({ ...lea, memberships: [{ ...INT, eventIds: [40] }] }, match, known)?.kind).toBe("invitee");
    expect(accessReason(lea, { ...match, matchEventIds: [2] }, known)).toBeNull();
  });
  it("une équipe inconnue ou vide n'ouvre rien", () => {
    expect(accessReason(dalie, { teamId: null, eventId: null, when: "passe" }, known)).toBeNull();
    expect(familyReason([], { teamId: "av", eventId: 1, when: "passe" }, known)).toBeNull();
  });
});

describe("pratiques et divers", () => {
  it("seulement si assignée, ou pas encore lue", () => {
    expect(seesPractice(AV, 1, known)).toBe(true);
    expect(seesPractice(AV, 3, known)).toBe(false);
    expect(seesPractice(AV, 77, known)).toBe(true);
    expect(seesPractice(INT, 77, known)).toBe(false);
  });
  it("numéro d'activité", () => {
    expect(eventIdOf("event-1983890@monclubsportif.com|1795991400000")).toBe(1983890);
    expect(eventIdOf("x")).toBeNull();
  });
  it("écart programme / MCS", () => {
    expect(teamMismatch(["Équipe INT"], ["Équipe AV"])).toContain("MonClubSportif dit Équipe AV");
    expect(teamMismatch(["Équipe AV"], ["Équipe AV"])).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { announcementEmail, DEFAULT_EDITIONS, editionPhase, friendPlaces, friendPointsNote, frPeriod, normalizeEditions } from "@/lib/bring-a-friend";

describe("Amène ton amie", () => {
  it("deux éditions : annonce le 11 janv. pour le 25 au 31 janv., annonce le 8 mars pour le 22 au 28 mars", () => {
    expect(DEFAULT_EDITIONS.map((e) => [e.announce, e.from, e.to, e.maxPerGroup])).toEqual([
      ["2027-01-11", "2027-01-25", "2027-01-31", 4],
      ["2027-03-08", "2027-03-22", "2027-03-28", 4]
    ]);
  });
  it("garde un réglage valide, refuse le reste", () => {
    const [a, b] = normalizeEditions(JSON.stringify([{ n: 1, maxPerGroup: 2, closedIds: ["x"], to: "2027-01-01" }, { n: 2, maxPerGroup: 99 }]));
    expect(a.maxPerGroup).toBe(2);
    expect(a.closedIds).toEqual(["x"]);
    expect(a.to).toBe("2027-01-31");
    expect(b.maxPerGroup).toBe(4);
  });
  it("jamais plus d'amies que les places libres du groupe", () => {
    expect(friendPlaces({ maxPerGroup: 4, maxPlaces: 16, registered: 17 })).toEqual({ places: 0, known: true });
    expect(friendPlaces({ maxPerGroup: 4, maxPlaces: 10, registered: 8 })).toEqual({ places: 2, known: true });
    expect(friendPlaces({ maxPerGroup: 4, maxPlaces: 15, registered: 0 })).toEqual({ places: 4, known: true });
    expect(friendPlaces({ maxPerGroup: 4, maxPlaces: null, registered: 0 })).toEqual({ places: 0, known: false });
  });
  it("l'annonce aux familles inscrites : lien personnel, points, places limitées, aucun prix", () => {
    const m = announcementEmail({ edition: DEFAULT_EDITIONS[0], parentFirstName: "Julie", girls: ["Léa", "Rose"], inviteUrl: "https://www.newvalkyria.com/inscription/essai?ref=ABCD12", points: { essai: 50, inscrite: 100 } });
    expect(m.subject).toMatch(/Léa et Rose/);
    expect(m.text).toMatch(/du 25 au 31 janvier/i);
    expect(m.text).toMatch(/ref=ABCD12/);
    expect(m.text).toMatch(/50 points.*100 de plus/);
    expect(m.text).toMatch(/au plus 4 amies par groupe/);
    expect(m.text).not.toMatch(/\$/);
    expect(m.html).toMatch(/<a href="https:\/\/www.newvalkyria.com\/inscription\/essai\?ref=ABCD12">/);
  });
  it("l'étape de l'édition et la note des points", () => {
    const e = DEFAULT_EDITIONS[0];
    expect(editionPhase(e, "2027-01-04")).toBe("a-preparer");
    expect(editionPhase({ ...e, validatedAt: "2027-01-04T10:00:00Z" }, "2027-01-04")).toBe("validee");
    expect(editionPhase(e, "2027-01-26")).toBe("en-cours");
    expect(editionPhase(e, "2027-02-02")).toBe("terminee");
    expect(friendPointsNote(1, "Mia", "essai")).toBe("Amène ton amie n°1 : Mia est venue essayer");
    expect(frPeriod("2027-02-28", "2027-03-03")).toBe("du 28 février au 3 mars");
  });
});

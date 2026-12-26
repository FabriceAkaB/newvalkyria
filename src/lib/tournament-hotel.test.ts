import { describe, expect, it } from "vitest";

import { comingOf, familyHotel, hotelBoard, hotelListText, readHotel, readStay, staySummary, summaryText, type HotelRow } from "./tournament-hotel";

const row = (o: Partial<HotelRow>): HotelRow => ({ id: "1", girl: "Lea T.", parentName: "Anne T.", parentEmail: "a@x.ca", answer: "disponible", lodging: "hotel", offerStatus: "payee", stay: null, ...o });

describe("hôtel d'un tournoi", () => {
  it("compte une chambre par famille, même avec deux sœurs", () => {
    const b = hotelBoard([row({}), row({ id: "2", girl: "Zoe T.", parentEmail: "A@x.ca" }), row({ id: "3", parentEmail: "b@x.ca", stay: { rooms: 2, nights: 2 } })], 25000);
    expect(b.families).toHaveLength(2);
    expect(b.rooms).toBe(3);
    expect(b.roomNights).toBe(5);
    expect(b.totalCents).toBe(125000);
  });
  it("sépare les places pas payées, sans hôtel, pas sûres et celles qui ne viennent pas", () => {
    const b = hotelBoard(
      [
        row({}),
        row({ id: "2", parentEmail: "b@x.ca", offerStatus: null }),
        row({ id: "3", lodging: "sans_hotel" }),
        row({ id: "4", answer: "interessee", lodging: null, offerStatus: "offerte" }),
        row({ id: "5", answer: "interessee", lodging: null, offerStatus: "retiree" }),
        row({ id: "6", answer: "pas_cette_fois", lodging: null, offerStatus: null }),
        row({ id: null, answer: null, lodging: null, offerStatus: null })
      ],
      null
    );
    expect([b.confirmedRooms, b.rooms, b.noHotel.length, b.unsure.length, b.notComing.length]).toEqual([1, 2, 1, 2, 2]);
    expect(b.totalCents).toBeNull();
  });
  it("une place payée passe avant tout le reste", () => expect(comingOf({ answer: "interessee", offerStatus: "payee" })).toBe("confirmee"));
  it("la liste pour l'hôtel ne contient ni enfant ni courriel", () => {
    const t = hotelListText(hotelBoard([row({})], 25000));
    expect(t).toBe("Anne T. : 1 chambre, 1 nuit");
  });
  it("la famille voit le prix seulement avec hôtel et un hôtel nommé et visible", () => {
    const r = { response: "disponible" as const, lodging: "hotel" as const, offerStatus: "payee" as const, stay: { nights: 2 } };
    const h = readHotel({ name: "Hôtel X", nightCents: 25000 });
    expect(familyHotel(h, r)?.totalCents).toBe(50000);
    expect(familyHotel(h, { ...r, lodging: "sans_hotel" })).toBeNull();
    expect(familyHotel(h, { ...r, offerStatus: "retiree" })).toBeNull();
    expect(familyHotel({ ...h, visible: false }, r)).toBeNull();
    expect(familyHotel(readHotel({ nightCents: 25000 }), r)).toBeNull();
  });
  it("refuse un lien dangereux et borne les chambres", () => {
    expect(readHotel({ links: [{ url: "javascript:alert(1)" }, { label: "1 nuit", url: "hotel.com/a" }, { url: "" }] }).links).toEqual([{ label: "1 nuit", url: "https://hotel.com/a" }]);
    expect(readStay({ rooms: 99, nights: 0 })).toEqual({ rooms: 5, nights: 1, booked: false, people: null });
  });
  it("résumé : une seule chambre pour JP, et on ne devine jamais le nombre de personnes", () => {
    const staff = readHotel(null).staff;
    expect(staff).toEqual({ label: "JP Coach", rooms: 1, nights: 1, booked: false });
    const b = hotelBoard([row({ stay: { rooms: 2, nights: 2, people: 5 } }), row({ id: "2", girl: "Mia B.", parentName: "Luc B.", parentEmail: "b@x.ca" }), row({ id: "3", girl: "Eva C.", parentEmail: "c@x.ca", lodging: "sans_hotel", stay: { people: 2 } }), row({ id: "4", girl: "Noa D.", parentEmail: "d@x.ca", offerStatus: null }), row({ id: "5", girl: "Ana E.", answer: "interessee", lodging: null, offerStatus: null })], null);
    expect(staySummary(b, staff)).toEqual({ girls: 3, maybeGirls: 1, withRoom: 2, withoutRoom: 1, familyRooms: 3, staffRooms: 1, rooms: 4, people: 7, peopleToAsk: 1 });
    const t = summaryText("Easter Cup", "26 mars", b, staff);
    expect(t).toContain("Chambres à prévoir : 4, dont 1 pour JP Coach (aucun autre entraîneur)");
    expect(t).toContain("- Mia B. (Luc B.) : 1 chambre, 1 nuit, nombre de personnes à demander");
    expect(t).toMatch(/Viennent sans chambre \(1\)\n- Eva C\./);
    expect(t).toMatch(/place pas encore payée \(1\)\n- Noa D\./);
    expect(hotelListText(b, staff).split("\n").at(-1)).toBe("JP Coach (académie) : 1 chambre, 1 nuit");
    expect([readStay({ people: 0 }).people, readStay({ people: 40 }).people, readHotel({ staff: { rooms: 0 } }).staff.rooms]).toEqual([null, 12, 0]);
  });
});

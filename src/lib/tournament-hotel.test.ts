import { describe, expect, it } from "vitest";

import { comingOf, familyHotel, hotelBoard, hotelListText, readHotel, readStay, type HotelRow } from "./tournament-hotel";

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
    expect(readStay({ rooms: 99, nights: 0 })).toEqual({ rooms: 5, nights: 1, booked: false });
  });
});

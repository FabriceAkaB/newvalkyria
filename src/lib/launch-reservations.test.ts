import { describe, expect, it } from "vitest";

import { cleanTracker, EMPTY_TRACKER, reservationBoard, reservationRow, type ReservationInput } from "@/lib/launch-reservations";

const p = (id: string, over: Partial<ReservationInput> = {}): ReservationInput => ({ id, name: id, camp: false, base: true, capacity: 40, sure: 11, probable: 10, breakEven: 12, provisional: false, paid: null, ...over });
const dates = { opensOn: "2027-02-01", startsOn: "2027-05-01" };
const row = (over: Partial<ReservationInput>, t: object, today: string) => reservationRow(p("a", over), cleanTracker(t), dates, today);

describe("suivi des réservations", () => {
  it("la base vise 70 % des places, un nouveau point 16 ou de quoi couvrir ses coûts, et un « peut-être » compte pour la moitié", () => {
    expect(reservationRow(p("a"), EMPTY_TRACKER, dates, "2027-01-01")).toMatchObject({ goal: 28, goalGuessed: true, decideOn: "2027-04-10", expected: 16, count: 0, toFind: 28, status: "bientot" });
    // Un nouveau point : 8 et 8, sauf si ses coûts en demandent plus.
    expect(row({ base: false, breakEven: 12 }, {}, "2027-01-01")).toMatchObject({ goal: 16, costs: "ok" });
    expect(row({ base: false, breakEven: 23 }, {}, "2027-01-01")).toMatchObject({ goal: 23, costs: "ok" });
    expect(row({ base: false, breakEven: null }, {}, "2027-01-01")).toMatchObject({ goal: 16, costs: "inconnus" });
    expect(row({ base: false, provisional: true }, {}, "2027-01-01").costs).toBe("provisoire");
    expect(row({ base: false, breakEven: 23 }, { goal: 16 }, "2027-01-01").costs).toBe("trop-peu");
    expect(row({ sure: 38, probable: 20 }, {}, "2027-01-01").expected).toBe(40);
  });
  it("dit si on est en avance, en retard, prêt, ou s'il faut décider", () => {
    const log = (count: number) => ({ log: [{ on: "2027-03-01", count }] });
    expect(row({}, log(14), "2027-03-01")).toMatchObject({ shouldBe: 12, status: "avance", toFind: 14 });
    expect(row({}, log(5), "2027-03-01").status).toBe("retard");
    expect(row({}, log(28), "2027-03-01").status).toBe("ouvre");
    expect(row({}, log(20), "2027-04-10").status).toBe("decider");
    expect(row({}, { goal: 15, decideOn: "2027-06-15", ...log(5) }, "2027-05-10")).toMatchObject({ goal: 15, status: "retard" });
  });
  it("les inscriptions payées du site comptent toutes seules, un « oui » de sondage jamais", () => {
    expect(row({ paid: 30 }, { log: [{ on: "2027-03-01", count: 5 }] }, "2027-03-05")).toMatchObject({ count: 30, status: "ouvre" });
    expect(row({ sure: 40 }, {}, "2027-03-05").count).toBe(0);
  });
  it("garde le dernier nombre de chaque jour, et le plus urgent en haut", () => {
    expect(cleanTracker({ goal: 0, decideOn: "bientôt", log: [{ on: "2027-02-08", count: 4 }, { on: "2027-02-01", count: 1 }, { on: "2027-02-08", count: 6 }, { on: "x", count: 2 }] })).toEqual({ goal: null, decideOn: null, log: [{ on: "2027-02-01", count: 1 }, { on: "2027-02-08", count: 6 }] });
    const b = reservationBoard([p("bon"), p("lent"), p("lieu", { base: false })], { bon: cleanTracker({ log: [{ on: "2027-03-01", count: 28 }] }) }, dates, "2027-03-01");
    expect([b.base.map((r) => r.id), b.waiting.map((r) => r.id)]).toEqual([["lent", "bon"], ["lieu"]]);
    expect(b.baseTotal).toMatchObject({ goal: 56, count: 28, toFind: 28 });
  });
});

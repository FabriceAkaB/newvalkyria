import { describe, expect, it } from "vitest";

import { buildNeeds, cleanRecord, progress, readRecords, type FieldProgram, type PastRental } from "@/lib/field-contracts";
import type { FieldNeed } from "@/lib/prelim-schedule";

const prog = (id: string, name: string, over: Partial<FieldProgram> = {}): FieldProgram => ({ id, name, location: "", camp: false, level: "solide", when: "", capacity: 40, hours: 30, cents: 150000, ...over });
const slot = (place: string, day: number): FieldNeed => ({ key: `${day}|${place}`, place, day, start: "18:00", end: "20:55", hours: 3, peak: 16, size: "Grand synthétique" });
const rent = (id: string, venue: string, address: string): PastRental => ({ id, venue, address, space: "", schedule: "", hours: 100, totalCents: 500000, taxIncluded: false });

describe("contrats de terrain", () => {
  const { needs, shared } = buildNeeds(
    [prog("m", "Pré-académie (Montréal)", { level: "pari" }), prog("r", "Pré-académie ( rosemère )"), prog("j", "Pré-académie ( st jerome )", { level: "confirmer" }), prog("a", "Académie"), prog("c", "Camp de jour", { camp: true, level: "pari" })],
    [slot("Rosemère", 0), slot("Rosemère", 6), slot("Saint-Jérôme", 2)],
    [rent("1", "École X", "Rosemère"), rent("2", "École Y", "Blainville")]
  );
  it("un besoin par lieu, les plus solides d'abord, les paris après, les renouvellements à la fin", () => {
    expect(needs.map((n) => n.key)).toEqual(["rosemere", "saint jerome", "montreal", "p:c", "past:2"]);
    expect(needs[0]).toMatchObject({ budgetCents: 150000, level: "solide" });
    expect([needs[0].slots.length, needs[0].past.map((p) => p.id), needs.at(-1)!.renew]).toEqual([2, ["1"], true]);
  });
  it("l'Académie partage les plages de l'horaire ; sans horaire, elle a besoin de son terrain", () => {
    expect(shared.map((p) => p.id)).toEqual(["a"]);
    expect(buildNeeds([prog("a", "Académie")], [], []).needs.map((n) => n.key)).toEqual(["p:a"]);
  });
  it("compte ce qui est réservé, sans les terrains laissés", () => {
    const r = readRecords({ rosemere: { status: "signe", quoteCents: 400000 }, montreal: { status: "laisse" }, "saint jerome": { status: "reserve" } });
    expect(progress(needs, r)).toEqual({ total: 3, held: 2, signed: 1, toRenew: 1, budgetCents: 450000, quotedCents: 400000 });
  });
  it("nettoie ce qui vient de l'écran", () => {
    expect(cleanRecord({ status: "x", quoteCents: -3, by: "demain", notes: [{ on: "2027-01-05", text: " ok " }, { text: "sans date" }] })).toEqual({ status: "a-trouver", venue: "", contact: "", quoteCents: null, by: null, notes: [{ on: "2027-01-05", text: "ok" }] });
    expect(readRecords("cassé")).toEqual({});
  });
});

import { describe, expect, it } from "vitest";

import { isPersonSoloSession, soloPerson, soloSummary } from "@/lib/solo-follow-up";

const s = (date: string, cancelled = false) => ({ date, title: "Pratique individuelle (45 min) – Aliss Bouchard", cancelled });

describe("suivi des programmes solo", () => {
  it("compte données, à venir, à placer et reste à payer", () => {
    const p = soloPerson({ name: "Aliss Bouchard", program: "Solo samedi 17 h", promised: 8, sessions: [s("2026-12-19"), s("2027-01-09"), s("2027-01-16", true)], paidCents: 59895, totalCents: 59895 }, "2027-01-01");
    expect(p).toMatchObject({ given: 1, upcoming: 1, cancelled: 1, toPlace: 6, balanceCents: 0, nextDate: "2027-01-09" });
  });

  it("paiement partiel et prix inconnu (Elias)", () => {
    const p = soloPerson({ name: "Elias Gaies", program: "Programme solo", promised: null, sessions: [], paidCents: 35000, totalCents: null }, "2026-12-10");
    expect(p.toPlace).toBeNull();
    expect(p.balanceCents).toBeNull();
    const q = soloPerson({ name: "X", program: "Solo", promised: 8, sessions: [], paidCents: 35000, totalCents: 59895 }, "2026-12-10");
    expect(q.balanceCents).toBe(24895);
  });

  it("total : les personnes à préciser sont comptées à part", () => {
    const sum = soloSummary(
      [
        { name: "B", program: "SV", promised: 5, sessions: [s("2026-12-11")], paidCents: 1, totalCents: 1 },
        { name: "A", program: "Solo", promised: null, sessions: [], paidCents: 35000, totalCents: null }
      ],
      "2026-12-10"
    );
    expect(sum).toMatchObject({ promised: 5, upcoming: 1, toPlace: 4, unknown: 1 });
    expect(sum.people[0].name).toBe("B");
  });

  it("garde les séances de la joueuse, pas le reste de l'équipe", () => {
    expect(isPersonSoloSession("Pratique finition (45 min) – Anaïs Selhi", "Anaïs")).toBe(true);
    expect(isPersonSoloSession("Pratique solo en gym (one-on-one) – Amaliah", "Amaliah")).toBe(true);
    expect(isPersonSoloSession("Coaching futsal des cadets – St-Gabriel", "Anaïs")).toBe(false);
    expect(isPersonSoloSession("FC Elevate – séance de regroupement 6", "Lexie")).toBe(false);
  });
});

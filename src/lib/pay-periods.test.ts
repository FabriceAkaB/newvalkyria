import { describe, expect, it } from "vitest";

import { DEFAULT_PAY_SCHEDULE, mergedInto, nextPayPeriod, payCloseDay, payDateForLine, payPeriodOf, periodFor } from "@/lib/pay-periods";

describe("calendrier de paie", () => {
  it("paie du vendredi 13 novembre = du dimanche 25 octobre au samedi 7 novembre", () => {
    expect(periodFor("2026-11-13")).toEqual({ payDate: "2026-11-13", from: "2026-10-25", to: "2026-11-07" });
  });
  it("la prochaine paie, puis celle de deux semaines plus tard", () => {
    expect(nextPayPeriod("2026-11-05").payDate).toBe("2026-11-13");
    expect(nextPayPeriod("2026-11-13").payDate).toBe("2026-11-13");
    expect(nextPayPeriod("2026-11-14")).toEqual({ payDate: "2026-11-27", from: "2026-11-08", to: "2026-11-21" });
  });
  it("chaque jour d'activité tombe dans une seule paie", () => {
    expect(payPeriodOf("2026-11-07").payDate).toBe("2026-11-13");
    expect(payPeriodOf("2026-11-08").payDate).toBe("2026-11-27");
    expect(payPeriodOf("2026-10-25").payDate).toBe("2026-11-13");
  });
});

describe("paie regroupée (JP, 24 déc. 2026)", () => {
  it("la paie du 25 décembre est versée le 8 janvier, avec les deux périodes ; les autres ne bougent pas", () => {
    const both = { payDate: "2027-01-08", from: "2026-12-06", to: "2027-01-02" };
    expect([nextPayPeriod("2026-12-24"), nextPayPeriod("2026-12-26"), payPeriodOf("2026-12-07"), payPeriodOf("2026-12-30")]).toEqual([both, both, both, both]);
    expect([payPeriodOf("2026-12-05").payDate, payPeriodOf("2027-01-03"), nextPayPeriod("2027-01-09").payDate]).toEqual(["2026-12-11", { payDate: "2027-01-22", from: "2027-01-03", to: "2027-01-16" }, "2027-01-22"]);
    expect(payDateForLine({ date: "2026-12-14", state: "retenu" }, "2026-12-24")).toBe("2027-01-08");
    expect([mergedInto("2027-01-08"), mergedInto("2027-01-22")]).toEqual(["2026-12-25", null]);
  });
});

describe("rapport fini en retard : paie suivante (JP, 10 déc. 2026)", () => {
  // Le calendrier ordinaire, sans la paie regroupée des Fêtes.
  const S = { ...DEFAULT_PAY_SCHEDULE, merged: undefined };
  // Paie du vendredi 11 déc. : pratiques du 22 nov. au 5 déc., fermée le mercredi 9 déc. au soir.
  it("ferme la paie le mercredi soir", () => {
    expect(payCloseDay("2026-12-11")).toBe("2026-12-09");
  });
  it("compté à temps : la paie de la pratique", () => {
    expect(payDateForLine({ date: "2026-12-02", state: "compte", earnedAt: "2026-12-03T02:00:00Z" }, "2026-12-10", S)).toBe("2026-12-11");
    expect(payDateForLine({ date: "2026-12-02", state: "compte", earnedAt: null }, "2026-12-10", S)).toBe("2026-12-11");
    // Mercredi 23 h à Montréal = jeudi 4 h UTC : encore à temps.
    expect(payDateForLine({ date: "2026-12-02", state: "compte", earnedAt: "2026-12-10T04:00:00Z" }, "2026-12-10", S)).toBe("2026-12-11");
  });
  it("rapport fini le jeudi : paie suivante", () => {
    expect(payDateForLine({ date: "2026-12-02", state: "compte", earnedAt: "2026-12-10T15:00:00Z" }, "2026-12-10", S)).toBe("2026-12-25");
  });
  it("encore en attente : paie suivante une fois la paie fermée", () => {
    expect(payDateForLine({ date: "2026-12-02", state: "retenu" }, "2026-12-08", S)).toBe("2026-12-11");
    expect(payDateForLine({ date: "2026-12-02", state: "retenu" }, "2026-12-10", S)).toBe("2026-12-25");
  });
  it("déjà versée ou prévue : jamais déplacée", () => {
    expect(payDateForLine({ date: "2026-12-02", state: "compte", earnedAt: "2026-12-20T15:00:00Z", paid: true }, "2026-12-21", S)).toBe("2026-12-11");
    expect(payDateForLine({ date: "2026-12-14", state: "prevu" }, "2026-12-10", S)).toBe("2026-12-25");
  });
});

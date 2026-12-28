import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildPayLines } from "@/lib/coach-pay-repo";
import { owedCentsOf, paidCentsOf, pendingCentsOf, type PayrollRow } from "@/lib/coach-payroll-data";
import { isReportHourPaid, ledgerIndex, linesToPay, makePayment, normalizeLedger, paidSince, payRuns, type Ledger } from "@/lib/pay-ledger";

/** Coach à 40 $ l'heure, pratique du mardi 1er déc. 2026 (paie du 11 déc., fermée le mercredi 9 au soir). */
const row = (over: Partial<PayrollRow> = {}): PayrollRow =>
  ({ assignmentId: "a1", coachId: "m", coachName: "Maéva", activityId: "x1", activityDate: "2026-12-01", activityStart: "18:00", activityEnd: "19:30", activityLabel: "Filles", attendance: "present", confirmed: true, paid: false, hold: null, reportMissing: { attendance: 0, evaluations: 0, feedback: 0 }, missingDetail: [], fieldHours: 1.5, fieldPayCents: 6_000, reportHourDue: true, reportHourEarned: true, reportHourCents: 4_000, reportDoneAt: "2026-12-03T02:00:00Z", extraCents: 0, extraLabel: null, reportHourPaid: false, ...over }) as unknown as PayrollRow;
const lines = (rows: PayrollRow[], today = "2026-12-24") => buildPayLines("m", today, rows, [], new Map());
const pay = (rows: PayrollRow[], payDate: string, id = "p1") => makePayment({ id, coachId: "m", payDate, paidOn: "2026-12-24", at: "2026-12-24T15:00:00Z", lines: lines(rows) });
const dates = (rows: PayrollRow[]) => lines(rows).map((l) => [l.part, l.payDate]);

describe("dans quelle paie entre chaque montant", () => {
  it("rapport fini avant la fermeture : même paie que la pratique", () => {
    expect(dates([row()])).toEqual([["terrain", "2026-12-11"], ["rapport", "2026-12-11"]]);
  });
  it("rapport fini en retard : l'heure de rapport passe à la paie suivante, pas le terrain", () => {
    expect(dates([row({ reportDoneAt: "2026-12-10T15:00:00Z" })])).toEqual([["terrain", "2026-12-11"], ["rapport", "2027-01-08"]]);
  });
  it("deux pratiques le même jour : c'est le dernier rapport fini qui compte, même si c'est celui de la première", () => {
    const first = row({ assignmentId: "a0", activityId: "x0", activityStart: "16:00", activityEnd: "17:30", reportHourDue: false, reportHourEarned: false, reportHourCents: 0, reportDoneAt: "2026-12-12T02:00:00Z" });
    expect(lines([first, row()]).find((l) => l.part === "rapport")?.payDate).toBe("2027-01-08");
  });
  it("les heures de terrain restent dans la paie de la pratique, même confirmées tard", () => {
    expect(dates([row({ reportHourDue: false })])).toEqual([["terrain", "2026-12-11"]]);
  });
});

describe("marquer une paie payée", () => {
  it("un clic couvre tout ce qui est compté dans cette paie", () => {
    expect(pay([row(), row({ assignmentId: "a2", activityId: "x2", activityDate: "2026-12-03", reportHourDue: false })], "2026-12-11")).toMatchObject({ cents: 16_000, hours: 4, field: ["a1", "a2"], report: ["a1"] });
  });
  it("une présence en attente n'est jamais marquée payée, ni l'ajout de JP qui va avec", () => {
    const held = row({ hold: "presence", extraCents: 1_000, extraLabel: "Ajout" });
    expect(linesToPay(lines([held]), "2026-12-11")).toEqual([]);
    expect(pay([held], "2026-12-11")).toBeNull();
  });
  it("payer le terrain ne fait pas disparaître l'heure de rapport à venir", () => {
    const late = row({ reportDoneAt: "2026-12-10T15:00:00Z" });
    const p = pay([late], "2026-12-11")!;
    expect(p).toMatchObject({ cents: 6_000, field: ["a1"], report: [] });
    const index = ledgerIndex({ payments: [p] });
    expect(isReportHourPaid(index, "a1", true)).toBe(false);
    // Après le clic : le terrain est payé, l'heure de rapport reste due le 25.
    const after = [{ ...late, paid: true, reportHourPaid: false }];
    expect(linesToPay(lines(after), "2026-12-11")).toEqual([]);
    expect(linesToPay(lines(after), "2027-01-08").map((l) => l.cents)).toEqual([4_000]);
  });
  it("une fois payée, l'heure de rapport reste dans la paie où elle a été versée", () => {
    const done = row({ reportDoneAt: "2026-12-10T15:00:00Z", paid: true, reportHourPaid: true, paidIn: { field: "2026-12-11", extra: null, report: "2027-01-08" } });
    expect(dates([done])).toEqual([["terrain", "2026-12-11"], ["rapport", "2027-01-08"]]);
  });
  it("une séance cochée à la main avant le registre était payée au complet", () => {
    expect(isReportHourPaid(ledgerIndex({ payments: [] }), "a1", true)).toBe(true);
    expect(isReportHourPaid(ledgerIndex({ payments: [] }), "a1", false)).toBe(false);
  });
  it("un bonus ajouté après coup se paie seul : la séance payée ne compte pas deux fois", () => {
    const later = row({ paid: true, reportHourPaid: true, extraCents: 10_000, extraLabel: "Bonus des Fêtes", extraPaid: false });
    expect(pay([later], "2026-12-11")).toMatchObject({ cents: 10_000, hours: 0, field: [], extra: ["a1"], report: [] });
    expect(pay([{ ...later, extraPaid: true }], "2026-12-11")).toBeNull();
    // Avec sa séance : les deux d'un coup.
    expect(pay([row({ extraCents: 1_000, extraLabel: "Ajout", extraPaid: false })], "2026-12-11")).toMatchObject({ cents: 11_000, field: ["a1"], extra: ["a1"] });
  });
  it("un deuxième clic ne trouve plus rien à payer", () => {
    expect(pay([row({ paid: true, reportHourPaid: true })], "2026-12-11")).toBeNull();
  });
});

describe("l'écran des paies", () => {
  const run = (rows: PayrollRow[], ledger: Ledger = { payments: [] }) => payRuns([{ coachId: "m", name: "Maéva", lines: lines(rows) }], ledger, "2026-12-24");
  it("montre la paie qui vient et celles d'avant encore dues", () => {
    const r = run([row(), row({ assignmentId: "a3", activityId: "x3", activityDate: "2026-12-15", reportHourDue: false })]);
    expect(r.map((x) => [x.payDate, x.dueCents, x.current])).toEqual([["2027-01-08", 6_000, true], ["2026-12-11", 10_000, false]]);
  });
  it("dit quand le calcul a changé depuis le virement", () => {
    const p = pay([row()], "2026-12-11")!;
    const same = row({ paid: true, reportHourPaid: true });
    const at = (rows: PayrollRow[]) => run(rows, { payments: [p] }).find((x) => x.payDate === "2026-12-11")!.rows[0];
    expect(at([same])).toMatchObject({ dueCents: 0, paidCents: 10_000, changedCents: 0 });
    expect(at([{ ...same, fieldPayCents: same.fieldPayCents! + 4_000 }])).toMatchObject({ paidCents: 10_000, changedCents: 4_000 });
    // Un montant ajouté après le virement reste à verser, au lieu de disparaître.
    expect(at([{ ...same, extraCents: 4_000, extraLabel: "Heure ajoutée", extraPaid: false }])).toMatchObject({ paidCents: 10_000, dueCents: 4_000 });
  });
});

it("les finances comptent encore l'heure de rapport pas versée", () => {
  const r = { paid: true, payCents: 10_000, paidCents: 6_000, heldPayCents: 0, reportHourPaid: false };
  expect([paidCentsOf(r), owedCentsOf(r)]).toEqual([6_000, 4_000]);
  expect(pendingCentsOf({ paid: true, heldPayCents: 4_000, reportHourPaid: false })).toBe(4_000);
  expect(pendingCentsOf({ paid: true, heldPayCents: 4_000, reportHourPaid: true })).toBe(0);
  expect(paidCentsOf({ paid: true, payCents: 5_000 })).toBe(5_000);
});

it("registre : lecture prudente, et ce qui est versé depuis une date", () => {
  expect(normalizeLedger(null).payments).toEqual([]);
  expect(normalizeLedger({ payments: [{ id: "x" }, { id: "y", coachId: "m", payDate: "2026-12-11", cents: 100, field: ["a", "a"], source: "autre" }] }).payments).toMatchObject([{ id: "y", field: ["a"], report: [], source: "manuel" }]);
  const l = { payments: [pay([row()], "2026-12-11")!] };
  expect(paidSince(l, "2026-12-24T14:00:00Z")).toBe(10_000);
  expect(paidSince(l, "2026-12-24T16:00:00Z")).toBe(0);
});

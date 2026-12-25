import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { payBank } from "@/lib/coach-pay-core";
import { buildPayLines } from "@/lib/coach-pay-repo";
import type { PayrollRow } from "@/lib/coach-payroll-data";

it("un montant ajouté par JP entre dans la même paie que sa séance, sans heure de plus", () => {
  const row = { coachId: "n", attendance: "present", activityId: "x", activityDate: "2026-12-07", activityStart: "19:30", activityEnd: "20:55", activityLabel: "Filles", paid: false, hold: null, missingDetail: [], fieldHours: 1, fieldPayCents: 3_000, reportHourDue: false, extraCents: 5_750, extraLabel: "Rapport d'après-match" } as unknown as PayrollRow;
  const build = (r: PayrollRow) => buildPayLines("n", "2026-12-22", [r], [], new Map());
  const lines = build(row);
  expect(lines.map((l) => [l.label, l.hours, l.cents, l.payDate])).toEqual([["Filles", 1, 3_000, "2027-01-08"], ["Rapport d'après-match", 0, 5_750, "2027-01-08"]]);
  expect(payBank(lines, "2026-12-22").current).toMatchObject({ earnedHours: 1, earnedCents: 8_750 });
  expect(build({ ...row, extraCents: 0 })).toHaveLength(1);
});

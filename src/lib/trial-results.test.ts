import { describe, expect, it } from "vitest";

import { funnelRow, type FunnelLog, type FunnelTrial } from "@/lib/trial-funnel";
import { trialDays, trialResults } from "@/lib/trial-results";

const now = new Date("2026-12-24T17:00:00Z");
const today = "2026-12-24";
const t = (id: string, o: Partial<FunnelTrial> = {}): FunnelTrial => ({ ref: `registrations:${id}`, table: "registrations", id, program: "Essai filles", playerName: id, parentName: "P", parentEmail: `${id}@x.ca`, parentPhone: null, createdAt: "2026-12-01T15:00:00Z", trialDate: "2026-12-10", cancelled: false, converted: false, source: null, attendance: null, ...o });
const log = (id: string, step: string, day: string, kind = "relance"): FunnelLog => ({ trialRef: `registrations:${id}`, step, kind, at: `${day}T18:00:00Z`, parentEmail: `${id}@x.ca`, playerName: null, notes: null });
const row = (x: FunnelTrial, logs: FunnelLog[] = []) => funnelRow(x, [log(x.id, "contact", "2026-12-01"), ...logs], now);

describe("venue, absente, reportée, inscrite", () => {
  it("la présence notée à la pratique suffit ; ce qu'on note à la main passe avant", () => {
    expect(row(t("a", { attendance: "venue" }))).toMatchObject({ came: "venue", stage: "fait" });
    expect(row(t("b", { attendance: "absente" }))).toMatchObject({ came: "absente", stage: "absente" });
    expect(row(t("c", { attendance: "absente" }), [log("c", "venue", "2026-12-11")]).came).toBe("venue");
    expect(row(t("d"), [log("d", "venue", "2026-12-11"), log("d", "absente", "2026-12-12")]).came).toBe("absente");
    expect(row(t("e")).came).toBeNull();
    expect(row(t("f", { trialDate: "2027-01-11", attendance: "venue" })).came).toBeNull();
  });
  it("reportée : il faut une nouvelle date ; la nouvelle date une fois fixée, l'essai est réservé", () => {
    expect(row(t("g"), [log("g", "reportee", "2026-12-10")]).stage).toBe("a-planifier");
    expect(row(t("g", { trialDate: "2027-01-11" }), [log("g", "reportee", "2026-12-10")]).stage).toBe("reserve");
  });
  it("les totaux s'additionnent et rien n'est deviné", () => {
    const rows = [row(t("a", { attendance: "venue" })), row(t("b", { attendance: "absente" })), row(t("e")), row(t("h", { attendance: "venue", converted: true })), row(t("i", { attendance: "venue" }), [log("i", "refus", "2026-12-12", "refus")]), row(t("g", { trialDate: "2027-01-11" }), [log("g", "reportee", "2026-12-10")]), row({ ...t("z", { attendance: "venue" }), table: "boys_trials" })];
    expect(trialResults(rows, today)).toMatchObject({ held: 5, came: 3, missed: 1, moved: 1, signed: 1, notSigned: 1, thinking: 1, unknown: [{ name: "e" }] });
    expect(trialDays(rows, "2026-12-09", "2026-12-11")[1]).toEqual({ day: "2026-12-10", came: 3, missed: 1, moved: 1 });
  });
});

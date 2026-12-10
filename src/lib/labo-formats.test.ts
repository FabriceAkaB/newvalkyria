import { describe, expect, it } from "vitest";

import { laboVerdicts, snapshotDue, type LaboFormatId, type TrialMetrics } from "@/lib/labo-formats";

const m = (retention: number, views: number, shares = 0, saves = 0): TrialMetrics => ({ retention, views, shares, saves });
const three = (id: LaboFormatId, x: TrialMetrics) => [1, 2, 3].map(() => ({ format: id, metrics: x }));

describe("verdicts du labo des formats", () => {
  it("gagnant = au-dessus de la médiane du labo sur 2 mesures dont la rétention", () => {
    const trials = [...three("F1", m(60, 2000, 10, 10)), ...three("F2", m(30, 500, 0, 0)), ...three("F3", m(40, 3000, 1, 1)), ...three("F4", m(50, 1000, 0, 0))];
    const { results, lab } = laboVerdicts(trials);
    expect(lab.read).toBe(12);
    const v = Object.fromEntries(results.map((r) => [r.format.id, r.verdict]));
    expect(v.F1).toBe("gagnant");
    expect(v.F2).toBe("abandonne");
    expect(v.F3).toBe("a-retravailler");
    expect(v.F4).toBe("a-retravailler");
    expect(v.F5).toBe("en-cours");
    expect(results[0].format.id).toBe("F1");
  });
  it("aucun chiffre inventé : rétention inconnue = en cours, essais pas encore lus = en cours", () => {
    const { results } = laboVerdicts([...three("F1", { retention: null, views: 100, shares: 1, saves: 1 }), { format: "F2", metrics: m(50, 100) }, { format: "F2", metrics: null }]);
    expect(results.find((r) => r.format.id === "F1")!.verdict).toBe("en-cours");
    expect(results.find((r) => r.format.id === "F2")!.read).toBe(1);
  });
  it("on lit à 72 h, jamais avant", () => {
    const now = new Date("2026-12-18T12:00:00Z");
    expect(snapshotDue("2026-12-15T12:00:00Z", now)).toBe(true);
    expect(snapshotDue("2026-12-16T12:00:00Z", now)).toBe(false);
    expect(snapshotDue(null, now)).toBe(false);
  });
});

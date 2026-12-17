import { describe, expect, it } from "vitest";
import { computeLaunch, normalizeInputs } from "@/lib/launch-calculator";
import { evaluateProject } from "@/lib/project-pipeline";
import { MANUAL_REQUIREMENTS, projectRequirements, requirementsDone, taxCollected, taxThreshold } from "@/lib/finance-officer";

const camp = (checks: Record<string, boolean> = {}) => {
  const inputs = normalizeInputs({ priceCents: 52_900, capacity: 24, sessions: 5, hoursPerSession: 6, fieldHourlyCents: 4153, coachCount: 2, coachHourlyCents: 3000, startDate: "2027-06-28", jpHours: 10 });
  return { inputs, results: computeLaunch(inputs, "2026-11-17"), checks };
};

describe("responsable financier", () => {
  it("les conditions automatiques suivent la fiche et l'intérêt ; le financement se règle dans « Qui d'autre paie ? »", () => {
    const s = camp();
    const items = projectRequirements(s, evaluateProject({ yes: 30, maybe: 0, no: 0, answered: 30 }, s));
    expect(items.filter((i) => i.auto && !i.done).map((i) => i.key)).toEqual(["subvention"]);
    expect(requirementsDone(items)).toBe(5);
    const none = { ...s, inputs: { ...s.inputs, fundingNone: true } };
    expect(projectRequirements(none, evaluateProject({ yes: 30, maybe: 0, no: 0, answered: 30 }, none)).filter((i) => i.auto).every((i) => i.done)).toBe(true);
    const line = (status: "a_demander" | "demande") => ({ ...s, inputs: { ...s.inputs, fundingLines: [{ id: "f1", kind: "salariale" as const, name: "EÉC", amountCents: 900_000, per: "fixe" as const, covers: null, status, deadline: null, note: "" }] } });
    const req = (x: ReturnType<typeof line>) => projectRequirements(x, evaluateProject({ yes: 30, maybe: 0, no: 0, answered: 30 }, x)).find((i) => i.key === "subvention")!.done;
    expect(req(line("a_demander"))).toBe(false);
    expect(req(line("demande"))).toBe(true);
  });
  it("les conditions à la main se cochent", () => {
    const s = camp({ lieu: true, assurance: true });
    const items = projectRequirements(s, evaluateProject({ yes: 30, maybe: 0, no: 0, answered: 30 }, s));
    expect(items.filter((i) => !i.auto && i.done).map((i) => i.key)).toEqual(["lieu", "assurance"]);
    expect(items.filter((i) => !i.auto)).toHaveLength(MANUAL_REQUIREMENTS.length);
  });
  it("sans calcul, rien n'est prêt", () => {
    expect(requirementsDone(projectRequirements(null, evaluateProject({ yes: 3, maybe: 0, no: 0, answered: 3 }, null)))).toBe(0);
  });
  it("seuil de la TPS/TVQ : un trimestre ou 4 trimestres au-dessus de 30 000 $", () => {
    expect(taxThreshold([{ month: "2026-07", revenueCents: 2_000_000 }, { month: "2026-08", revenueCents: 1_500_000 }], "2026-11-17")).toMatchObject({ overThreshold: true, firstOver: "2026-T3" });
    expect(taxThreshold([{ month: "2026-01", revenueCents: 900_000 }, { month: "2026-04", revenueCents: 900_000 }, { month: "2026-07", revenueCents: 900_000 }], "2026-11-17").overThreshold).toBe(false);
    expect(taxThreshold([{ month: "2026-01", revenueCents: 900_000 }, { month: "2026-04", revenueCents: 900_000 }, { month: "2026-07", revenueCents: 900_000 }, { month: "2026-10", revenueCents: 900_000 }], "2026-11-17").firstOver).toBe("2026-T4");
  });
  it("taxe perçue à remettre", () => {
    expect(taxCollected([{ month: "2027-09", revenueCents: 114_975, revenueExTaxCents: 100_000 }])).toBe(14_975);
  });
});

import { promisedRevenue, promisedTotals, tournamentMoney } from "@/lib/finance-officer";
import type { ProjectDemand } from "@/lib/return-intents";

const demand = (over: Partial<Omit<ProjectDemand, "girls">> & { list: { bucket: "sure" | "probable" | "non" | "sans-reponse"; slots: string[]; priceCents: number | null }[] }): ProjectDemand => ({
  key: over.key ?? "valkyria-ete-2027",
  label: over.label ?? "Valkyria Été",
  when: "Été 2027",
  slotWord: "Plage",
  sources: [],
  girls: { sure: 0, probable: 0, non: 0, "sans-reponse": 0 },
  families: [{ familyKey: "f", bucket: "sure", slots: [], source: null, at: null, girls: over.list.map((g, i) => ({ key: `g${i}`, label: `G${i}`, ...g })) }],
  slots: [],
  multiSlot: 0,
  priceCents: over.priceCents ?? 54_900,
  priceNote: "grille",
  promisedCents: 0,
  probableCents: 0,
  expected: 0
});

describe("revenu promis par les sondages (prévision)", () => {
  it("sûres × prix, plage par plage ; une fille à 2 plages partage son prix", () => {
    const [row] = promisedRevenue([
      demand({
        list: [
          { bucket: "sure", slots: ["Lundi"], priceCents: 54_900 },
          { bucket: "sure", slots: ["Lundi", "Mardi"], priceCents: 54_900 },
          { bucket: "probable", slots: ["Mardi"], priceCents: 54_900 },
          { bucket: "non", slots: [], priceCents: 54_900 }
        ]
      })
    ]);
    expect(row.sure).toBe(2);
    expect(row.promisedCents).toBe(109_800);
    expect(row.probableCents).toBe(54_900);
    expect(row.headline.replace(/\s/g, " ")).toBe("Valkyria Été : 1 098 $ promis par 2 sûres");
    const lundi = row.slots.find((s) => s.label === "Lundi")!;
    const mardi = row.slots.find((s) => s.label === "Mardi")!;
    expect(lundi.promisedCents! + mardi.promisedCents!).toBe(109_800);
    expect(mardi.probable).toBe(1);
  });

  it("prix inconnu = « — » (null), jamais 0 $", () => {
    const [row] = promisedRevenue([demand({ key: "voyage", label: "Voyage", priceCents: null, list: [{ bucket: "sure", slots: [], priceCents: null }] })]);
    expect(row.promisedCents).toBeNull();
    expect(row.headline).toContain("prix à fixer");
    expect(promisedTotals([row]).unpriced).toBe(1);
  });
});

describe("tournois dans les finances", () => {
  const base = { slug: "t", name: "Easter Cup", dates: ["2027-04-03", "2027-04-02"], teams: 1, goPriceCents: 7500, goDeadline: "2026-12-24T04:59:00Z", offered: 9, paid: 3, collectedCents: 22_500, organizerPaidAt: null, test: false };
  it("encaissé, attendu, frais inconnus = « — »", () => {
    const m = tournamentMoney({ ...base, entryFeeCents: 0, coachFeeCents: 0 });
    expect(m.places).toBe(12);
    expect(m.expectedCents).toBe(67_500);
    expect(m.firstDate).toBe("2027-04-02");
    expect(m.organizerCents).toBeNull();
    expect(m.toPayCents).toBeNull();
    expect(m.missing).toHaveLength(2);
  });
  it("organisateur payé quand l'étape du suivi est cochée ; le coach reste à payer", () => {
    const m = tournamentMoney({ ...base, entryFeeCents: 90_000, coachFeeCents: 20_000, teams: 2, organizerPaidAt: "2027-01-10" });
    expect(m.organizerCents).toBe(180_000);
    expect(m.organizerPaid).toBe(true);
    expect(m.toPayCents).toBe(40_000);
  });
});

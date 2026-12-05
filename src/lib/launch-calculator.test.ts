import { describe, expect, it } from "vitest";

import {
  EMPTY_INPUTS,
  applyProgram,
  applyVenue,
  averageSessionHours,
  bestScenarioIndex,
  computeLaunch,
  daysBetween,
  dollars,
  fillCount,
  gapsSentence,
  isIsoDate,
  marginLabel,
  needsPresalesAlert,
  normalizeInputs,
  PROGRAM_COSTS_LABEL,
  selectLaunchAlerts,
  torontoDay,
  venueHourlyCents,
  verdictFromMargin,
  type FundingLine,
  type IncludedItem,
  type LaunchInputs,
  type LegacyLaunchInputs,
  type ProgramSource,
  type WatchedScenario
} from "@/lib/launch-calculator";

/** Exemple de référence : 10 séances de 1 h 30, terrain à 100 $/h, 2 éducateurs à 40 $/h,
 *  200 $ de matériel, 300 $ de marketing, uniforme à 50 $, 20 places.
 *  F = 1 500 + 1 200 + 200 + 300 = 3 200 $ ; Vbase = 50 $ + 0,30 $ = 50,30 $. */
const base: LaunchInputs = {
  ...EMPTY_INPUTS,
  capacity: 20,
  sessions: 10,
  hoursPerSession: 1.5,
  fieldHourlyCents: 10_000,
  coachCount: 2,
  coachHourlyCents: 4_000,
  equipmentCents: 20_000,
  marketingCents: 30_000,
  includedItems: [{ label: "Uniforme", for: "inscrite", costCents: 5_000, optionPriceCents: null, optionShare: 0 }],
  paymentsPerFamily: 1
};
const at = (priceCents: number, extra: Partial<LaunchInputs> = {}, today?: string) => computeLaunch({ ...base, priceCents, ...extra }, today);
const flat = (s: string) => s.replace(/[  ]/g, " ");

describe("coûts fixes et variables", () => {
  it("additionne terrain, éducateurs et autres coûts fixes", () => {
    const r = at(40_000);
    expect(r.programHours).toBe(15);
    expect(r.fixedLines.find((l) => l.key === "field")?.cents).toBe(150_000);
    expect(r.fixedLines.find((l) => l.key === "coaches")?.cents).toBe(120_000);
    expect(r.fixedCents).toBe(320_000);
  });

  it("calcule les frais Stripe : 2,9 % du prix + 0,30 $ par paiement", () => {
    const r = at(40_000);
    expect(r.stripeCents).toBe(1_190);
    expect(r.variableCents).toBe(6_190);
    expect(r.contributionCents).toBe(33_810);
    expect(at(40_000, { paymentsPerFamily: 3 }).stripeCents).toBe(1_250);
  });

  it("utilise le montant du contrat en mode contrat, peu importe les heures", () => {
    const r = at(40_000, { fieldMode: "contract", fieldContractCents: 539_000 });
    expect(r.fixedLines.find((l) => l.key === "field")?.cents).toBe(539_000);
  });

  it("respecte les heures saisies à la main pour le terrain et les éducateurs", () => {
    const r = at(40_000, { fieldHours: 20, coachHours: 10 });
    expect(r.fixedLines.find((l) => l.key === "field")?.cents).toBe(200_000);
    expect(r.fixedLines.find((l) => l.key === "coaches")?.cents).toBe(80_000);
  });
});

describe("prix planchers et seuils", () => {
  it("donne le prix coûtant à capacité pleine, le prix plancher de la méthode et le prix pour un GO", () => {
    const r = at(40_000);
    // (3 200 $ ÷ 20 + 50,30 $) ÷ (1 − 2,9 %) = 216,58 $
    expect(r.floorPriceCents).toBe(21_659);
    // (3 200 $ ÷ 16 + 50,30 $) ÷ (1 − 50 % − 2,9 %) = 531,42 $
    expect(r.methodFloorCents).toBe(53_143);
    // (3 200 $ ÷ 14 + 50,30 $) ÷ 0,471 = 592,08 $
    expect(r.goPriceCents).toBe(59_209);
  });

  it("le prix plancher de la méthode vaut 2 × (F ÷ N80 + V) sans frais en pourcentage", () => {
    const r = at(40_000);
    const withoutPercent = (320_000 / 16 + 5_030) * 2;
    expect(r.methodFloorCents).toBeGreaterThan(withoutPercent);
  });

  it("calcule le seuil de survie et le seuil de 50 % de marge", () => {
    const r = at(40_000);
    expect(r.breakEvenCount).toBe(10); // 3 200 $ ÷ 338,10 $ = 9,46
    expect(r.marginCount).toBe(24); // 3 200 $ ÷ 138,10 $ = 23,2
  });

  it("au seuil de survie, le profit est positif ; une inscrite de moins, il est négatif", () => {
    const r = at(40_000);
    const n = r.breakEvenCount!;
    expect(n * r.contributionCents - r.fixedCents).toBeGreaterThanOrEqual(0);
    expect((n - 1) * r.contributionCents - r.fixedCents).toBeLessThan(0);
  });

  it("un prix qui ne couvre même pas le coût par inscrite n'a aucun seuil", () => {
    const r = at(5_000);
    expect(r.contributionCents).toBeLessThan(0);
    expect(r.breakEvenCount).toBeNull();
    expect(r.marginCount).toBeNull();
    expect(r.verdict).toBe("no-go");
    expect(r.sentence).toContain("chaque inscrite coûte plus");
  });

  it("sans coûts fixes, la première inscrite couvre déjà ses coûts", () => {
    const r = computeLaunch({ ...EMPTY_INPUTS, priceCents: 10_000, capacity: 10, coachCount: 0, kitCents: 1_000 });
    expect(r.fixedCents).toBe(0);
    expect(r.ready).toBe(true);
    expect(r.breakEvenCount).toBe(0);
    expect(r.marginCount).toBe(1);
    expect(r.verdict).toBe("go");
  });

  it("aucun coût saisi : pas de verdict (sinon tout programme prérempli serait GO)", () => {
    const r = computeLaunch({ ...EMPTY_INPUTS, priceCents: 29_500, capacity: 10, sessions: 12, hoursPerSession: 1.5 });
    expect(r.ready).toBe(false);
    expect(r.missing).toBe("costs");
    expect(r.verdict).toBe("no-go");
    expect(r.headline).toBe("Entre les coûts du projet");
    expect(r.rules.every((x) => x.ok === null)).toBe(true);
    expect(at(40_000).missing).toBeNull();
    expect(at(0).missing).toBe("price-capacity");
  });

  it("terrain et éducateurs confirmés à 0 $ (un partenaire fournit tout) : le verdict se calcule", () => {
    const base = { ...EMPTY_INPUTS, priceCents: 29_500, capacity: 10, sessions: 12, hoursPerSession: 1.5 };
    expect(computeLaunch({ ...base, zeroOk: ["field"] }).missing).toBe("costs");
    const r = computeLaunch({ ...base, zeroOk: ["field", "coaches"] });
    expect(r.missing).toBeNull();
    expect(r.ready).toBe(true);
    // Un financement en nature confirmé pour le marketing seulement ne suffit pas à donner un verdict.
    const marketingOnly: FundingLine = { id: "m", kind: "partenaire", name: "Partenaire", amountCents: 0, per: "nature", covers: "marketing", status: "accorde", deadline: null, note: "" };
    expect(computeLaunch({ ...base, fundingLines: [marketingOnly] }).missing).toBe("costs");
  });
});

describe("verdict à 70 % de remplissage", () => {
  it("NO-GO quand la marge est sous 35 %", () => {
    const r = at(40_000);
    expect(r.pessimisticCount).toBe(14);
    expect(r.profit70Cents).toBe(153_340);
    expect(r.margin70).toBeCloseTo(0.2738, 3);
    expect(r.verdict).toBe("no-go");
    expect(r.headline).toBe("NO-GO : seulement 27 % de marge à 70 % de remplissage");
    expect(flat(r.sentence)).toContain("un prix d'au moins 593 $");
    expect(flat(r.sentence)).toContain("coûts fixes d'au plus 1 933 $");
  });

  it("À RISQUE entre 35 % et 50 %", () => {
    const r = at(50_000);
    expect(r.margin70).toBeCloseTo(0.4133, 3);
    expect(r.verdict).toBe("risque");
    expect(r.headline).toBe("À risque : 41 % de marge à 70 % de remplissage");
  });

  it("GO à 50 % de marge ou plus", () => {
    const r = at(60_000);
    expect(r.profit70Cents).toBe(425_220);
    expect(r.margin70).toBeCloseTo(0.5062, 3);
    expect(r.verdict).toBe("go");
    expect(r.headline).toBe("GO : 50 % de marge même à 70 % de remplissage");
    expect(r.rules.slice(0, 3).every((rule) => rule.ok === true)).toBe(true);
    expect(r.breakEvenCount).toBe(7);
    expect(r.marginCount).toBe(14);
  });

  it("un prix sous le prix coûtant perd de l'argent", () => {
    const r = at(20_000);
    expect(r.floorPriceCents!).toBeGreaterThan(20_000);
    expect(r.profit70Cents).toBeLessThan(0);
    expect(r.verdict).toBe("no-go");
    expect(flat(r.headline)).toBe("NO-GO : perte de 1 185 $ à 70 % de remplissage");
    expect(r.rules.find((x) => x.key === "pessimistic")?.ok).toBe(false);
    expect(r.rules.find((x) => x.key === "price")?.ok).toBe(false);
  });

  it("les scénarios de remplissage vont de la moitié au groupe plein", () => {
    const r = at(60_000);
    expect(r.scenarios.map((s) => s.count)).toEqual([10, 14, 16, 20]);
    const full = r.scenarios.find((s) => s.key === "full")!;
    expect(full.revenueCents).toBe(1_200_000);
    expect(full.costCents).toBe(320_000 + 20 * 6_770);
  });
});

describe("bornes", () => {
  it("N = 0 : pas de verdict, aucun prix plancher", () => {
    const r = at(40_000, { capacity: 0 });
    expect(r.ready).toBe(false);
    expect(r.floorPriceCents).toBeNull();
    expect(r.methodFloorCents).toBeNull();
    expect(r.goPriceCents).toBeNull();
    expect(r.pessimisticCount).toBe(0);
    expect(r.margin70).toBeNull();
    expect(r.verdict).toBe("no-go");
    expect(r.headline).toBe("Entre un prix et un nombre de places");
    expect(r.rules.every((x) => x.ok === null)).toBe(true);
  });

  it("prix à 0 : pas de verdict", () => {
    const r = at(0);
    expect(r.ready).toBe(false);
    expect(r.breakEvenCount).toBeNull();
  });

  it("une seule place : 70 % ne donne aucune inscrite", () => {
    const r = at(60_000, { capacity: 1 });
    expect(r.pessimisticCount).toBe(0);
    expect(r.verdict).toBe("no-go");
    expect(r.headline).toContain("trop peu de places");
  });

  it("entrées vides ou négatives ramenées à des valeurs sûres", () => {
    const n = normalizeInputs({ priceCents: -500, capacity: 12.7, hoursPerSession: "1,5" as unknown as number, presales: "" as unknown as number, startDate: "15/12/2026", paymentsPerFamily: Number.NaN });
    expect(n.priceCents).toBe(0);
    expect(n.capacity).toBe(12);
    expect(n.hoursPerSession).toBe(1.5);
    expect(n.presales).toBeNull();
    expect(n.startDate).toBeNull();
    expect(n.paymentsPerFamily).toBe(0);
    expect(normalizeInputs(null)).toEqual(EMPTY_INPUTS);
  });

  it("arrondit le remplissage vers le bas, sans erreur de virgule flottante", () => {
    expect(fillCount(18, 0.7)).toBe(12);
    expect(fillCount(10, 0.7)).toBe(7);
    expect(fillCount(30, 0.7)).toBe(21);
    expect(fillCount(0, 0.7)).toBe(0);
  });

  it("le verdict et l'affichage utilisent la même marge arrondie", () => {
    expect(verdictFromMargin(0.4996)).toBe("go");
    expect(marginLabel(0.4996)).toBe("50 %");
    expect(verdictFromMargin(0.4994)).toBe("risque");
    expect(marginLabel(0.4994)).toBe("49 %");
    expect(verdictFromMargin(0.35)).toBe("risque");
    expect(verdictFromMargin(0.3494)).toBe("no-go");
    expect(verdictFromMargin(null)).toBe("no-go");
    expect(marginLabel(-0.123)).toBe("−12 %");
    expect(marginLabel(null)).toBe("—");
  });

  it("formate les montants au dollar, vers le haut pour les prix planchers", () => {
    expect(flat(dollars(123_401))).toBe("1 234 $");
    expect(flat(dollars(21_601, true))).toBe("217 $");
    expect(flat(dollars(21_600, true))).toBe("216 $");
    expect(dollars(-5_000)).toBe("−50 $");
  });
});

describe("préventes et date de début", () => {
  it("à plus de 2 semaines du début, des préventes basses ne bloquent pas encore", () => {
    const r = at(60_000, { presales: 5, startDate: "2026-11-20" }, "2026-11-01");
    expect(r.presalesCheckDate).toBe("2026-11-06");
    expect(r.daysToStart).toBe(19);
    expect(r.presalesBlock).toBe(false);
    expect(r.verdict).toBe("go");
    expect(r.rules.find((x) => x.key === "presales")?.ok).toBeNull();
    expect(r.scenarios[0]).toMatchObject({ key: "presales", count: 5 });
  });

  it("à moins de 2 semaines, des préventes sous le seuil de survie donnent NO-GO", () => {
    const r = at(60_000, { presales: 5, startDate: "2026-11-20" }, "2026-11-10");
    expect(r.economicVerdict).toBe("go");
    expect(r.presalesBlock).toBe(true);
    expect(r.verdict).toBe("no-go");
    expect(r.headline).toBe("NO-GO : 5 préventes sur 7 nécessaires, à 10 jours du début");
    expect(r.rules.find((x) => x.key === "presales")?.ok).toBe(false);
  });

  it("des préventes au seuil de survie gardent le GO", () => {
    const r = at(60_000, { presales: 7, startDate: "2026-11-20" }, "2026-11-10");
    expect(r.presalesBlock).toBe(false);
    expect(r.verdict).toBe("go");
    expect(r.rules.find((x) => x.key === "presales")?.ok).toBe(true);
  });

  it("signale dans Aujourd'hui les lancements des 14 prochains jours sous le seuil", () => {
    expect(needsPresalesAlert({ startDate: "2026-11-20", presales: 5, breakEvenCount: 7 }, "2026-11-10")).toBe(true);
    expect(needsPresalesAlert({ startDate: "2026-11-20", presales: 7, breakEvenCount: 7 }, "2026-11-10")).toBe(false);
    expect(needsPresalesAlert({ startDate: "2026-12-20", presales: 0, breakEvenCount: 7 }, "2026-11-10")).toBe(false);
    expect(needsPresalesAlert({ startDate: "2026-11-01", presales: 0, breakEvenCount: 7 }, "2026-11-10")).toBe(false);
    expect(needsPresalesAlert({ startDate: "2026-11-15", presales: 20, breakEvenCount: null }, "2026-11-10")).toBe(true);
    expect(daysBetween("2026-11-10", "2026-11-24")).toBe(14);
  });
});

describe("préremplissage et comparaison", () => {
  const program: ProgramSource = {
    kind: "session",
    id: "garcons-2014",
    key: "session:garcons-2014",
    label: "Programme intensif spécial garçons 2014",
    group: "Programmes à dates fixes",
    priceCents: 29_500,
    capacity: 10,
    sessions: 12,
    hoursPerSession: 1.5,
    presales: 6,
    otherFixedCents: 0,
    startDate: "2026-10-31",
    note: null
  };

  it("reprend le prix, les places, les séances, les préventes et la date d'un programme", () => {
    const r = applyProgram(base, { ...program, otherFixedCents: 12_300 });
    expect(r).toMatchObject({ priceCents: 29_500, capacity: 10, sessions: 12, hoursPerSession: 1.5, presales: 6, startDate: "2026-10-31" });
    expect(r.costLines).toEqual([{ label: PROGRAM_COSTS_LABEL, cents: 12_300, per: "fixe" }]);
    const again = applyProgram(r, { ...program, capacity: null, sessions: null, otherFixedCents: 4_000 });
    expect(again).toMatchObject({ capacity: 10, sessions: 12 });
    // Reprendre un autre programme remplace la ligne, sans l'additionner.
    expect(again.costLines).toEqual([{ label: PROGRAM_COSTS_LABEL, cents: 4_000, per: "fixe" }]);
  });

  it("reprend le coût horaire et le montant d'un contrat de terrain", () => {
    expect(venueHourlyCents(539_000, 154)).toBe(3_500);
    expect(venueHourlyCents(100_000, 0)).toBe(0);
    const r = applyVenue(base, { id: "v", label: "École de la Voltige", period: "", hours: 154, totalCents: 539_000, hourlyCents: 3_500, taxIncluded: false });
    expect(r.fieldHourlyCents).toBe(3_500);
    expect(r.fieldContractCents).toBe(539_000);
    expect(r.fieldMode).toBe("hourly");
  });

  it("calcule la durée moyenne d'une séance", () => {
    expect(averageSessionHours([{ start: "18:30", end: "19:45" }])).toBe(1.25);
    expect(averageSessionHours([{ start: "9:00", end: "10:30" }, { start: "18 h 30", end: "20 h" }])).toBe(1.5);
    expect(averageSessionHours([{ start: null, end: "10:00" }])).toBeNull();
    expect(averageSessionHours([])).toBeNull();
  });

  it("trouve le scénario à la meilleure marge", () => {
    expect(bestScenarioIndex([{ margin70: 0.2 }, { margin70: null }, { margin70: 0.55 }, { margin70: 0.41 }])).toBe(2);
    expect(bestScenarioIndex([{ margin70: null }])).toBeNull();
    expect(bestScenarioIndex([])).toBeNull();
  });
});

describe("dates", () => {
  it("refuse une date qui n'existe pas (sinon le calcul de la date de vérification plante)", () => {
    expect(isIsoDate("2026-11-20")).toBe(true);
    expect(isIsoDate("2026-13-45")).toBe(false);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-11-2")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
    expect(normalizeInputs({ startDate: "2026-13-45" }).startDate).toBeNull();
    expect(() => computeLaunch({ ...base, priceCents: 60_000, startDate: "2026-02-30" }, "2026-02-20")).not.toThrow();
  });

  it("date d'enregistrement à l'heure du Québec, pas en UTC", () => {
    expect(torontoDay("2026-11-07T02:30:00.000Z")).toBe("2026-11-06");
    expect(torontoDay("2026-11-07T06:30:00+00:00")).toBe("2026-11-07");
    expect(torontoDay("2026-07-01T03:59:00Z")).toBe("2026-06-30");
  });
});

describe("alerte des préventes dans Aujourd'hui", () => {
  const scenario = (over: Omit<Partial<WatchedScenario>, "inputs"> & { inputs?: Partial<LaunchInputs> }): WatchedScenario => ({
    id: over.id ?? "a",
    name: over.name ?? "Camp des Fêtes",
    sourceKey: over.sourceKey ?? null,
    startDate: over.startDate === undefined ? "2026-11-20" : over.startDate,
    updatedAt: over.updatedAt ?? "2026-11-01T12:00:00+00:00",
    inputs: { ...base, priceCents: 60_000, presales: 5, ...(over.inputs ?? {}) }
  });
  const none = () => null;

  it("signale un lancement des 14 prochains jours sous le seuil de survie", () => {
    const alerts = selectLaunchAlerts([scenario({})], none, "2026-11-10");
    expect(alerts).toEqual([{ scenarioId: "a", name: "Camp des Fêtes", startDate: "2026-11-20", daysToStart: 10, presales: 5, breakEvenCount: 7, linked: false }]);
    expect(selectLaunchAlerts([scenario({ inputs: { presales: 7 } })], none, "2026-11-10")).toEqual([]);
    expect(selectLaunchAlerts([scenario({ startDate: "2026-12-20" })], none, "2026-11-10")).toEqual([]);
    expect(selectLaunchAlerts([scenario({ startDate: null })], none, "2026-11-10")).toEqual([]);
  });

  it("préventes non saisies : à entrer ; scénario sans coûts : pas d'alerte", () => {
    expect(selectLaunchAlerts([scenario({ inputs: { presales: null } })], none, "2026-11-10")[0]?.presales).toBeNull();
    const noCosts = scenario({ inputs: { ...EMPTY_INPUTS, priceCents: 30_000, capacity: 10, presales: 0 } });
    expect(selectLaunchAlerts([noCosts], none, "2026-11-10")).toEqual([]);
  });

  it("un programme relié compte les inscrites en direct", () => {
    const linked = scenario({ sourceKey: "session:garcons-2014", inputs: { presales: 2 } });
    expect(selectLaunchAlerts([linked], () => 9, "2026-11-10")).toEqual([]);
    expect(selectLaunchAlerts([linked], () => 3, "2026-11-10")[0]).toMatchObject({ presales: 3, linked: true });
  });

  it("seul le scénario le plus récent d'un programme compte : un lancement reporté n'alerte plus", () => {
    const old = scenario({ id: "old", sourceKey: "session:camp", startDate: "2026-11-20", updatedAt: "2026-11-01T12:00:00+00:00" });
    const postponed = scenario({ id: "new", sourceKey: "session:camp", startDate: "2027-01-10", updatedAt: "2026-11-08T12:00:00+00:00" });
    expect(selectLaunchAlerts([old, postponed], () => 2, "2026-11-10")).toEqual([]);
    expect(selectLaunchAlerts([old], () => 2, "2026-11-10").map((a) => a.scenarioId)).toEqual(["old"]);
  });

  it("une autre version plus récente du même programme ne cache pas l'alerte de la version retenue (revue du 4 déc. 2026)", () => {
    const main = scenario({ id: "main", sourceKey: "session:garcons-2014", inputs: { presales: 2 }, updatedAt: "2026-11-01T12:00:00+00:00" });
    const variant = { ...scenario({ id: "var", sourceKey: "session:garcons-2014", updatedAt: "2026-11-08T12:00:00+00:00" }) };
    variant.inputs = { ...variant.inputs, variantOf: "main", priceCents: 90_000 };
    expect(selectLaunchAlerts([main, variant], none, "2026-11-10").map((a) => a.scenarioId)).toEqual(["main"]);
  });

  it("un projet reporté, laissé tomber ou une autre version n'alerte pas (critique du 4 déc. 2026)", () => {
    const s = scenario({ id: "x", sourceKey: null, startDate: "2026-11-20", updatedAt: "2026-11-01T12:00:00+00:00" });
    const withInputs = (extra: Partial<LaunchInputs>) => ({ ...s, inputs: { ...s.inputs, ...extra } });
    expect(selectLaunchAlerts([s], () => null, "2026-11-10").length).toBe(selectLaunchAlerts([s], () => null, "2026-11-10").length);
    for (const extra of [{ decision: { status: "annule" as const, date: "2026-11-05", note: "pas assez" } }, { decision: { status: "reporte" as const, date: "2026-11-05", note: "" } }, { variantOf: "00000000-0000-4000-8000-000000000000" }]) {
      expect(selectLaunchAlerts([withInputs(extra)], () => null, "2026-11-10")).toEqual([]);
    }
  });
});

const fund = (amountCents: number, status: FundingLine["status"] = "accorde", extra: Partial<FundingLine> = {}): FundingLine => ({
  id: extra.id ?? "f1",
  kind: "subvention",
  name: "Emplois d'été Canada",
  amountCents,
  per: "fixe",
  covers: null,
  status,
  deadline: null,
  note: "",
  ...extra
});

describe("financement confirmé compté comme revenu (JP, 26 nov. et 4 déc. 2026)", () => {
  it("s'ajoute aux revenus de chaque remplissage et améliore la marge", () => {
    const sans = at(40_000);
    const avec = at(40_000, { fundingLines: [fund(100_000)] });
    const p70 = (r: ReturnType<typeof at>) => r.scenarios.find((s) => s.key === "pessimistic")!;
    expect(p70(avec).revenueCents).toBe(p70(sans).revenueCents + 100_000);
    expect(avec.profit70Cents).toBe(sans.profit70Cents + 100_000);
    expect(avec.margin70!).toBeGreaterThan(sans.margin70!);
    expect(avec.grantCents).toBe(100_000);
  });

  it("baisse le seuil de survie et le prix plancher", () => {
    const sans = at(40_000);
    const avec = at(40_000, { fundingLines: [fund(100_000)] });
    expect(avec.breakEvenCount!).toBeLessThan(sans.breakEvenCount!);
    expect(avec.methodFloorCents!).toBeLessThan(sans.methodFloorCents!);
    // Au prix plancher, la marge à 80 % est bien d'au moins 50 %, financement compris.
    const check = at(avec.methodFloorCents!, { fundingLines: [fund(100_000)] }).scenarios.find((s) => s.key === "method")!;
    expect(check.margin!).toBeGreaterThanOrEqual(0.5 - 1e-6);
  });

  it("un financement qui couvre tous les coûts fixes : aucune inscrite nécessaire pour survivre", () => {
    const r = at(40_000, { fundingLines: [fund(400_000, "recu")] });
    expect(r.breakEvenCount).toBe(0);
    expect(flat(r.sentence)).toContain("Le financement confirmé couvre déjà les coûts fixes");
  });

  it("pas encore confirmé (à demander, demandé), il ne compte pas : il donne le verdict « si c'est confirmé »", () => {
    const sans = at(40_000);
    for (const status of ["a_demander", "demande"] as const) {
      const r = at(40_000, { fundingLines: [fund(100_000, status)] });
      expect(r.margin70).toBe(sans.margin70);
      expect(r.breakEvenCount).toBe(sans.breakEvenCount);
      expect(r.grantCents).toBe(0);
      expect(r.fundingExpectedCents).toBe(100_000);
      const confirmed = at(40_000, { fundingLines: [fund(100_000)] });
      expect(r.ifFunded).toEqual({ verdict: confirmed.economicVerdict, margin70: confirmed.margin70, profit70Cents: confirmed.profit70Cents, breakEvenCount: confirmed.breakEvenCount });
    }
    const refused = at(40_000, { fundingLines: [fund(100_000, "refuse")] });
    expect(refused.margin70).toBe(sans.margin70);
    expect(refused.fundingExpectedCents).toBe(0);
    expect(refused.ifFunded).toBeNull();
  });

  it("l'ancienne subvention devient une ligne « à demander » : elle ne compte plus tant qu'elle n'est pas confirmée", () => {
    const legacy = normalizeInputs({ ...base, priceCents: 40_000, grantCents: 100_000, grantCounted: true } as Partial<LaunchInputs> & LegacyLaunchInputs);
    expect(legacy.fundingLines).toEqual([fund(100_000, "a_demander", { name: "Subvention (à préciser)" })]);
    expect(computeLaunch(legacy).grantCents).toBe(0);
    expect(computeLaunch(legacy).ifFunded?.margin70).toBe(at(40_000, { fundingLines: [fund(100_000)] }).margin70);
  });
});

describe("qui d'autre paie : par inscrite, en nature, ou tout (critique du 4 déc. 2026)", () => {
  it("par inscrite : un revenu de plus par inscrite qui ne passe pas par Stripe", () => {
    const sans = at(40_000);
    const r = at(40_000, { fundingLines: [fund(5_000, "accorde", { per: "inscrite", kind: "ecole" })] });
    expect(r.fundingPerSignupCents).toBe(5_000);
    expect(r.revenuePerSignupCents).toBe(45_000);
    expect(r.stripeCents).toBe(sans.stripeCents);
    expect(r.contributionCents).toBe(sans.contributionCents + 5_000);
    // Le prix minimal pour un GO baisse d'environ 5 000 × (1 − 0,5) ÷ (1 − 0,5 − 2,9 %).
    expect(Math.abs(sans.goPriceCents! - r.goPriceCents! - Math.round((5_000 * 0.5) / (0.5 - 0.029)))).toBeLessThanOrEqual(1);
    const check = at(r.goPriceCents!, { fundingLines: [fund(5_000, "accorde", { per: "inscrite" })] });
    expect(check.margin70!).toBeGreaterThanOrEqual(0.5 - 1e-6);
  });

  it("en nature : le coût fourni tombe à 0 $ (le terrain prêté par l'école), le montant saisi reste affiché", () => {
    const r = at(40_000, { fundingLines: [fund(0, "accorde", { per: "nature", covers: "field", kind: "ecole", name: "École Hubert-Maisonneuve" })] });
    const field = r.fixedLines.find((l) => l.key === "field")!;
    expect(field).toMatchObject({ cents: 0, coveredBy: "École Hubert-Maisonneuve", grossCents: 150_000 });
    expect(r.fixedCents).toBe(320_000 - 150_000);
    expect(r.gaps).not.toContain("field");
    // Espéré seulement : le coût reste, l'espéré vaut le coût fourni.
    const hoped = at(40_000, { fundingLines: [fund(0, "demande", { per: "nature", covers: "field" })] });
    expect(hoped.fixedCents).toBe(320_000);
    expect(hoped.fundingExpectedCents).toBe(150_000);
    expect(hoped.ifFunded?.margin70).toBe(r.margin70);
  });

  it("deux demandes en nature pour le même coût (l'école ou la ville) : l'espéré ne le compte qu'une fois", () => {
    const two = at(40_000, {
      fundingLines: [fund(0, "demande", { id: "a", per: "nature", covers: "field", kind: "ecole" }), fund(0, "a_demander", { id: "b", per: "nature", covers: "field", kind: "ville" })]
    });
    expect(two.fundingExpectedCents).toBe(150_000);
  });

  it("un organisme paie tout : un prix de 0 $ aux familles donne quand même un verdict, sans frais Stripe", () => {
    const contract = at(0, { fundingLines: [fund(800_000, "accorde", { kind: "ecole", name: "Contrat de l'école" })] });
    expect(contract.ready).toBe(true);
    expect(contract.stripeCents).toBe(0);
    expect(contract.verdict).toBe("go");
    const notSigned = at(0, { fundingLines: [fund(800_000, "demande", { kind: "ecole" })] });
    expect(notSigned.ready).toBe(true);
    expect(notSigned.verdict).toBe("no-go");
    expect(notSigned.ifFunded?.verdict).toBe("go");
    // Sans aucun financement, un prix de 0 $ attend toujours le prix.
    expect(at(0).missing).toBe("price-capacity");
  });
});

describe("ce qui est inclus, options à part, coûts libres et imprévus (JP, 4 déc. 2026)", () => {
  const item = (x: Partial<IncludedItem>): IncludedItem => ({ label: "Article", for: "inscrite", costCents: 0, optionPriceCents: null, optionShare: 0, ...x });

  it("les anciens champs deviennent des lignes sans changer un seul chiffre", () => {
    const old = { ...base, priceCents: 40_000, includedItems: undefined, kitCents: 5_000, welcomeItems: [{ label: "Chandail", cents: 2_000 }], newShare: 0.5, otherFixedCents: 10_000, otherVariableCents: 300 } as unknown as Partial<LaunchInputs> & LegacyLaunchInputs;
    const i = normalizeInputs(old);
    expect(i.includedItems).toEqual([item({ label: "Kit remis à chaque inscrite", costCents: 5_000 }), item({ label: "Chandail", for: "nouvelle", costCents: 2_000 })]);
    expect(i.costLines).toEqual([
      { label: "Autres coûts fixes", cents: 10_000, per: "fixe" },
      { label: "Autres coûts par inscrite", cents: 300, per: "inscrite" }
    ]);
    const r = computeLaunch(i);
    expect(r.fixedCents).toBe(330_000);
    expect(r.variableCents).toBe(5_000 + 1_000 + 300 + 30 + Math.round(0.029 * 40_000));
    // Relire ce qu'on a enregistré ne change rien (idempotent).
    expect(normalizeInputs(JSON.parse(JSON.stringify(i)))).toEqual(i);
  });

  it("une option payante ne compte pas dans le verdict : elle se montre à part", () => {
    const sans = at(40_000);
    const r = at(40_000, { includedItems: [...base.includedItems, item({ label: "Garde prolongée", costCents: 2_000, optionPriceCents: 6_000, optionShare: 0.5 })] });
    expect(r.margin70).toBe(sans.margin70);
    expect(r.goPriceCents).toBe(sans.goPriceCents);
    expect(r.optionRevenueCents).toBe(3_000);
    expect(r.optionProfitPerSignupCents).toBe(Math.round(0.5 * (6_000 * (1 - 0.029) - 2_000)));
  });

  it("camp : un article « chaque enfant, une fois » se répartit sur ses semaines", () => {
    const camp: Partial<LaunchInputs> = { format: "camp", weeks: 4, perWeek: 20, daysPerWeek: 5, weeksPerChild: 2, includedItems: [item({ label: "Chandail", for: "enfant", costCents: 2_000 })] };
    expect(at(30_000, camp).includedPerSignupCents).toBe(1_000);
    expect(at(30_000, { ...camp, includedItems: [item({ label: "Collation", costCents: 2_000 })] }).includedPerSignupCents).toBe(2_000);
  });

  it("un coût par séance se multiplie par les séances ; les imprévus prennent un % des coûts fixes", () => {
    const r = at(40_000, { costLines: [{ label: "Arbitre", cents: 5_000, per: "seance" }], contingencyPct: 0.05 });
    expect(r.fixedLines.find((l) => l.key === "other")?.cents).toBe(50_000);
    expect(r.fixedLines.find((l) => l.key === "contingency")?.cents).toBe(Math.round(370_000 * 0.05));
    expect(r.fixedCents).toBe(370_000 + 18_500);
  });
});

describe("vide n'est pas 0 $ : verdict provisoire (critique du 4 déc. 2026)", () => {
  it("liste ce qui manque : assurance, lieu, heures de JP", () => {
    const r = at(40_000);
    expect(r.ready).toBe(true);
    expect(r.gaps).toEqual(["insurance", "location", "jpHours"]);
    expect(r.provisional).toBe(true);
    expect(gapsSentence(r.gaps)).toBe("il manque l’assurance, le lieu et tes heures");
  });

  it("un 0 $ confirmé, le lieu et les heures enlèvent l'avertissement", () => {
    const r = at(40_000, { zeroOk: ["insurance"], location: "Gymnase de l'école", jpHours: 10 });
    expect(r.gaps).toEqual([]);
    expect(r.provisional).toBe(false);
  });
});

describe("éducateurs un par un, avec budget (JP, 26 nov. 2026)", () => {
  const lines = [
    { name: "Maéva", hours: null, hourlyCents: 4_000 },
    { name: "William", hours: null, hourlyCents: 2_500 },
    { name: "Noura", hours: 10, hourlyCents: 2_300 }
  ];

  it("chaque éducateur a son taux et ses heures ; le total remplace Nombre × taux", () => {
    const r = at(40_000, { coachLines: lines });
    expect(r.coachPay.map((c) => c.cents)).toEqual([60_000, 37_500, 23_000]);
    expect(r.fixedLines.find((l) => l.key === "coaches")?.cents).toBe(120_500);
    expect(r.coachPay[0].share!).toBeCloseTo(60_000 / 120_500, 6);
  });

  it("le budget dit ce qui reste ou ce qui dépasse", () => {
    expect(at(40_000, { coachLines: lines, coachBudgetCents: 150_000 }).coachBudget.leftCents).toBe(29_500);
    expect(at(40_000, { coachLines: lines, coachBudgetCents: 100_000 }).coachBudget.leftCents).toBe(-20_500);
  });

  it("sans ligne chiffrée, le budget sert de coût des éducateurs", () => {
    const r = at(40_000, { coachCount: 0, coachBudgetCents: 90_000 });
    expect(r.coachBudget.budgetUsed).toBe(true);
    expect(r.fixedLines.find((l) => l.key === "coaches")?.cents).toBe(90_000);
  });

  it("l'ancien calcul (Nombre × heures × taux) reste lu pour les scénarios enregistrés", () => {
    const r = at(40_000);
    expect(r.coachPay).toHaveLength(2);
    expect(r.coachPay.every((c) => c.cents === 60_000)).toBe(true);
  });
});

describe("frais de paiement en versements (JP, 26 nov. 2026)", () => {
  it("ajoutent un revenu par inscrite selon la part des familles en versements", () => {
    const sans = at(40_000);
    const avec = at(40_000, { installmentFeeCents: 2_000, installmentShare: 0.5 });
    expect(avec.installmentExtraCents).toBe(1_000);
    expect(avec.revenuePerSignupCents).toBe(41_000);
    expect(avec.profit70Cents).toBeGreaterThan(sans.profit70Cents);
    // Le prix plancher reste un prix (sans les frais) : il baisse d'environ les frais moyens.
    expect(avec.methodFloorCents!).toBeLessThan(sans.methodFloorCents!);
  });
});

describe("camp à la semaine (JP, 26 nov. 2026)", () => {
  it("places = semaines × places par semaine, et les phrases parlent d'inscriptions", () => {
    const r = computeLaunch({ ...base, format: "camp", weeks: 8, perWeek: 30, daysPerWeek: 5, hoursPerSession: 7, priceCents: 27_500 });
    expect(r.pessimisticCount).toBe(168);
    expect(r.programHours).toBe(280);
    expect(flat(r.sentence)).toContain("168 inscriptions sur 240");
    expect(flat(r.sentence)).not.toMatch(/inscrite/);
  });
});

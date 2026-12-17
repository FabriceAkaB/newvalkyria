import { describe, expect, it } from "vitest";

import { EMPTY_INPUTS, computeLaunch, normalizeInputs, type FundingLine, type LaunchInputs } from "@/lib/launch-calculator";
import { calculatorInputsSchema } from "@/lib/launch-inputs-schema";
import { answerSignals, ficheSteps, launchPlan, nextAction, planRef, projectStage, saleOpenDate, whoPays, type PlanScenario } from "@/lib/launch-plan";

const TODAY = "2026-12-04";
const ID = "11111111-1111-4111-8111-111111111111";

const complete: Partial<LaunchInputs> = {
  pitch: "Une semaine de soccer au féminin, du lundi au vendredi",
  audience: "Filles de 7 à 12 ans",
  format: "camp",
  weeks: 8,
  perWeek: 30,
  daysPerWeek: 5,
  hoursPerSession: 7,
  priceCents: 52_900,
  fieldHourlyCents: 4_153,
  coachCount: 3,
  coachHourlyCents: 2_000,
  insuranceCents: 50_000,
  marketingCents: 80_000,
  location: "Synthétique de Sainte-Thérèse",
  startDate: "2027-06-28",
  endDate: "2027-08-20",
  jpHours: 60,
  fundingNone: true,
  includedItems: [{ label: "Chandail du camp", for: "enfant", costCents: 1_500, optionPriceCents: null, optionShare: 0 }]
};

const scenario = (over: Partial<LaunchInputs> = {}, extra: Partial<PlanScenario> = {}): PlanScenario => {
  const inputs = normalizeInputs({ ...EMPTY_INPUTS, ...complete, ...over });
  return { id: ID, name: "Camp de jour Valkyria", inputs, results: computeLaunch(inputs, TODAY), checks: {}, projectKey: "camp-ete-2027", ...extra };
};

const line = (x: Partial<FundingLine>): FundingLine => ({ id: "eec", kind: "salariale", name: "Emplois d'été Canada", amountCents: 900_000, per: "fixe", covers: null, status: "a_demander", deadline: null, note: "", ...x });

describe("revue du 4 déc. 2026", () => {
  it("une demande « à demander » sans montant reste en attente, jamais « refusée »", () => {
    const sig = answerSignals(scenario({ fundingNone: false, fundingLines: [line({ amountCents: 0 })] }), null).find((x) => x.key === "financement")!;
    expect(sig.tone).toBe("warn");
    expect(sig.detail).toContain("montant à préciser");
    expect(sig.detail).not.toContain("refusé");
    const refused = answerSignals(scenario({ fundingNone: false, fundingLines: [line({ status: "refuse" })] }), null).find((x) => x.key === "financement")!;
    expect(refused.detail).toBe("La demande a été refusée : tout vient des familles.");
  });

  it("un projet lancé sans date de fin ne passe pas au bilan le lendemain du début", () => {
    const go = { status: "go" as const, date: "2027-06-01", note: "" };
    const camp = scenario({ endDate: null, decision: go });
    expect(projectStage(camp, "2027-06-29")).toBe("en-cours");
    expect(projectStage(camp, "2027-08-20")).toBe("en-cours");
    expect(projectStage(camp, "2027-08-23")).toBe("bilan");
    // Date de fin avant le début : estimée elle aussi.
    expect(projectStage(scenario({ endDate: "2027-01-01", decision: go }), "2027-07-05")).toBe("en-cours");
    // Le bilan est dû une semaine après la fin estimée, pas après la date de début.
    expect(nextAction(camp, "2027-08-23")).toMatchObject({ due: "2027-08-29", anchor: "lc-decider" });
  });

  it("l'étape « Quand et où » demande la date de fin", () => {
    const todo = (over: Partial<LaunchInputs>) => ficheSteps(scenario(over)).find((x) => x.key === "quand")?.todo;
    expect(todo({ endDate: null })).toBe("Fixe la date de fin (la même pour une seule journée)");
    expect(todo({ endDate: "2027-06-01" })).toBe("La date de fin est avant la date de début");
  });
});

describe("les 8 étapes de la fiche", () => {
  it("une fiche complète a ses 7 premières étapes finies ; la décision reste à prendre", () => {
    const steps = ficheSteps(scenario());
    expect(steps.map((s) => [s.n, s.key, s.done])).toEqual([
      [1, "idee", true],
      [2, "quand", true],
      [3, "recoit", true],
      [4, "coute", true],
      [5, "paie", true],
      [6, "prix", true],
      [7, "familles", true],
      [8, "decider", false]
    ]);
    // L'étape 2 garde l'ancre « lc-horaire » : le calendrier des projets y mène déjà.
    expect(steps[1].anchor).toBe("lc-horaire");
  });

  it("dit ce qui manque à chaque étape, en mots simples", () => {
    const s = scenario({ pitch: "", insuranceCents: 0, fundingNone: false, includedItems: [], location: "" }, { projectKey: null });
    const todo = Object.fromEntries(ficheSteps(s).map((st) => [st.key, st.todo]));
    expect(todo).toMatchObject({
      idee: "Écris la promesse en une phrase",
      quand: "Choisis le lieu",
      recoit: "Dis ce qui est inclus pour les familles",
      coute: "Entre l’assurance (ou confirme 0 $)",
      paie: "Dis si quelqu'un d'autre paie (ou « personne »)",
      familles: "Relie la fiche au sondage, ou note les inscrites à ce jour"
    });
    expect(ficheSteps(scenario({ fundingNone: false, fundingLines: [line({})] })).find((s) => s.key === "paie")?.todo).toBe("Trouve la date limite : Emplois d'été Canada");
  });
});

describe("plan de lancement daté", () => {
  it("été : vente le 15 janvier ; sinon 2 mois avant le début", () => {
    expect(saleOpenDate("2027-06-28")).toBe("2027-01-15");
    expect(saleOpenDate("2027-03-01")).toBe("2026-12-31");
    expect(saleOpenDate("2027-09-07")).toBe("2027-07-09");
  });

  it("chaque étape a sa date, son responsable et sa tâche ; une étape en retard garde sa vraie date", () => {
    const plan = launchPlan(scenario({ planWho: { taxes: "Christine" } }));
    const by = Object.fromEntries(plan.map((p) => [p.key, p]));
    expect(by.lieu).toMatchObject({ due: "2027-02-28", who: "JP", ref: `lancement:${ID}:lieu`, done: false });
    expect(by.vente).toMatchObject({ due: "2027-01-15", who: "Christine" });
    expect(by.page.due).toBe("2027-01-08");
    expect(by.preventes.due).toBe("2027-06-14");
    expect(by.taxes.who).toBe("Christine");
    expect(plan.map((p) => p.due)).toEqual([...plan.map((p) => p.due)].sort());
    const late = launchPlan(scenario({ startDate: "2027-01-10" }));
    expect(late.find((p) => p.key === "lieu")?.due).toBe("2026-09-12");
  });

  it("une demande de financement : 2 semaines avant la date limite, cochée dès qu'elle est envoyée", () => {
    const withDate = launchPlan(scenario({ fundingLines: [line({ deadline: "2027-01-20" })] }))[0];
    expect(withDate).toMatchObject({ key: "financement:eec", label: "Envoyer la demande : Emplois d'été Canada", due: "2027-01-06", funding: true, done: false, ref: `financement:${ID}:eec` });
    const noDate = launchPlan(scenario({ fundingLines: [line({})] })).find((p) => p.funding)!;
    expect(noDate).toMatchObject({ label: "Trouver la date limite : Emplois d'été Canada", due: null });
    expect(launchPlan(scenario({ fundingLines: [line({ status: "demande", deadline: "2027-01-20" })] })).find((p) => p.funding)?.done).toBe(true);
    expect(launchPlan(scenario({ fundingLines: [line({ status: "refuse" })] })).some((p) => p.funding)).toBe(false);
    expect(planRef(ID, "vente")).toBe(`lancement:${ID}:vente`);
  });

  it("une case cochée fait l'étape", () => {
    expect(launchPlan({ ...scenario(), checks: { lieu: true } }).find((p) => p.key === "lieu")?.done).toBe(true);
  });
});

describe("où en est le projet, et la prochaine chose à faire", () => {
  const decided = (status: "go" | "reporte" | "annule", over: Partial<LaunchInputs> = {}) => scenario({ ...over, decision: { status, date: TODAY, note: status === "annule" ? "Pas assez de familles" : "" } });

  it("à compléter tant que le verdict est provisoire, puis à décider", () => {
    expect(projectStage(scenario({ insuranceCents: 0 }), TODAY)).toBe("a-completer");
    expect(projectStage(scenario({ priceCents: 0 }), TODAY)).toBe("a-completer");
    expect(projectStage(scenario({ insuranceCents: 0, zeroOk: ["insurance"] }), TODAY)).toBe("a-decider");
    expect(nextAction(scenario(), TODAY)).toMatchObject({ label: "Décider : on y va, plus tard, ou on laisse tomber", due: "2027-02-28" });
    expect(nextAction(scenario({ insuranceCents: 0 }), TODAY)).toMatchObject({ label: "Entre l’assurance (ou confirme 0 $)", anchor: "lc-couts" });
  });

  it("lancé, en cours, bilan à faire, terminé ; reporté et écarté sortent du chemin", () => {
    expect(projectStage(decided("go"), TODAY)).toBe("lance");
    expect(projectStage(decided("go"), "2027-07-02")).toBe("en-cours");
    expect(projectStage(decided("go"), "2027-08-25")).toBe("bilan");
    expect(projectStage(decided("go", { actuals: { signups: 180, revenueCents: 9_000_000, costCents: 5_000_000, lesson: "Vendre plus tôt" } }), "2027-08-25")).toBe("termine");
    expect(projectStage(decided("reporte"), TODAY)).toBe("reporte");
    expect(projectStage(decided("annule"), TODAY)).toBe("ecarte");
    expect(nextAction(decided("annule"), TODAY)).toBeNull();
    expect(nextAction(decided("go"), "2027-08-25")?.label).toMatch(/^Faire le bilan/);
  });

  it("après le go : la prochaine étape du plan ; une demande de financement passe avant", () => {
    expect(nextAction(decided("go"), TODAY)).toMatchObject({ label: "Page d'inscription et paiement prêts", due: "2027-01-08", who: "JP" });
    expect(nextAction(decided("go", { fundingNone: false, fundingLines: [line({ deadline: "2027-02-15" })] }), TODAY)).toMatchObject({ label: "Envoyer la demande : Emplois d'été Canada", due: "2027-02-01" });
  });
});

describe("la réponse : 4 voyants", () => {
  it("rentable, familles, heure de JP et financement", () => {
    const signals = answerSignals(scenario(), 300);
    expect(signals.map((s) => [s.key, s.tone])).toEqual([
      ["rentable", "good"],
      ["familles", "good"],
      ["heure", "good"],
      ["financement", "good"]
    ]);
  });

  it("financement pas confirmé = à surveiller, avec le verdict « si c'est confirmé »", () => {
    const s = answerSignals(scenario({ fundingNone: false, fundingLines: [line({ status: "demande" })] }), null).find((x) => x.key === "financement")!;
    expect(s.tone).toBe("warn");
    expect(s.detail).toMatch(/pas encore confirmés : GO si c'est confirmé/);
  });

  it("sans données : gris, avec quoi faire", () => {
    const s = answerSignals(scenario({ jpHours: 0, fundingNone: false, presales: null }), null);
    expect(s.filter((x) => x.tone === "unknown").map((x) => x.key)).toEqual(["familles", "heure", "financement"]);
  });

  it("qui paie, en mots", () => {
    expect(whoPays(scenario().inputs)).toBe("Les familles");
    expect(whoPays(scenario({ priceCents: 0, fundingLines: [line({ kind: "ecole", name: "École Hubert-Maisonneuve", status: "accorde" })] }).inputs)).toBe("École Hubert-Maisonneuve");
  });
});

describe("la route garde tout ce que la fiche enregistre", () => {
  it("normalizeInputs passe le schéma de la route sans rien perdre", () => {
    const full = normalizeInputs({
      ...EMPTY_INPUTS,
      ...complete,
      variantOf: ID,
      fundingNone: false,
      fundingLines: [line({ deadline: "2027-01-20" }), line({ id: "ecole", kind: "ecole", per: "nature", covers: "field", status: "accorde" })],
      costLines: [{ label: "Arbitres", cents: 3_000, per: "seance" }],
      contingencyPct: 0.05,
      zeroOk: ["marketing"],
      planWho: { vente: "JP" },
      days: [1, 2, 3, 4, 5],
      startTime: "09:00",
      endTime: "16:00",
      skipDates: ["2027-07-01"],
      coachLines: [{ name: "Annie", hours: 280, hourlyCents: 2_000 }]
    });
    const parsed = calculatorInputsSchema.parse(JSON.parse(JSON.stringify(full)));
    // Décision et bilan passent par leurs propres actions : jamais par l'enregistrement de la fiche.
    const { decision: _d, actuals: _a, ...rest } = full;
    expect(normalizeInputs(parsed)).toEqual({ ...rest, decision: null, actuals: null });
  });
});

describe("les familles en veulent : places déjà promises par les sondages (16 déc. 2026)", () => {
  it("vert dès que les sûres couvrent le seuil, jaune si seulement avec les probables", () => {
    const s = scenario({});
    const need = s.results.breakEvenCount!;
    const green = answerSignals(s, need + 2, { sure: need, probable: 4 }).find((x) => x.key === "familles")!;
    expect(green.tone).toBe("good");
    expect(green.detail).toContain("déjà promise");
    const yellow = answerSignals(s, need, { sure: Math.max(0, need - 2), probable: 4 }).find((x) => x.key === "familles")!;
    expect(yellow.tone).toBe("warn");
  });
});

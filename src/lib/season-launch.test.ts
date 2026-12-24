import { describe, expect, it } from "vitest";

import { STRIPE_PERCENT } from "@/lib/launch-calculator";
import { chargeForSeason, defaultLaunch, guessDemand, goalHead, headcount, keepValidations, launchGates, launchLevers, launchMoney, mediaDayMoney, mediaDaySplit, normalizeLaunch, productRow, seasonSlug, seatBar, sessionDates, switchBlocker, type LaunchData } from "@/lib/season-launch";
import type { SeasonTotals } from "@/lib/season-budget";

const budget = { field: 100_000, coaches: 200_000, jp: 0, equipment: 5_000, kit: 24_000, marketing: 10_000, insurance: 1_000, stripe: 2_000, other: 0, charges: 7_000 };
const totals = {
  lines: [
    { id: "a", included: true, format: "program", count: 100 },
    { id: "b", included: true, format: "camp", count: 40 },
    { id: "c", included: false, format: "program", count: 500 }
  ],
  signups: 140,
  revenueCents: 1_000_000,
  costCents: 342_000,
  jpSalaryCents: 50_000,
  budget: Object.entries(budget).map(([key, cents]) => ({ key, label: key, category: "", cents }))
} as unknown as SeasonTotals;

const empty = (p: Partial<LaunchData> = {}): LaunchData => ({ ...defaultLaunch("Été 2027"), mediaDay: { ...defaultLaunch("Été 2027").mediaDay, mode: "non" }, products: [], equipment: [], charges: [], experience: [], discounts: [], coaches: 5, newShare: 0.3, catchUp: { count: false, skip: [] }, workshop: { minutes: 0, people: 4, hourlyCents: 0 }, delivery: { mode: "pratique", perBoxCents: null, estimate: false }, ...p });
const product = (p: object) => ({ id: "x", name: "X", for: "joueuse", unitCents: 1000, estimate: false, qty: null, sellCents: null, take: 0, quality: "", supplier: "", url: "", sample: "aucun", note: "", ...p }) as LaunchData["products"][number];

describe("lancement de saison : les montants", () => {
  it("compte les personnes : un enfant au camp 2 semaines n'a qu'une trousse", () => {
    expect(headcount(totals, { b: 2 }, { coaches: 5, newShare: 0.3 })).toEqual({ players: 100, campers: 20, coaches: 5, newcomers: 30 });
  });
  it("sans rien de chiffré ici, garde les coûts des fiches", () => {
    const m = launchMoney(totals, empty());
    // Les frais de carte se paient aussi sur la TPS et la TVQ que la famille ajoute au prix.
    expect(m.costCents).toBe(100_000 + 200_000 + 3_000 + 24_000 + 10_000 + 5_000 + 7_000 + m.taxFeeCents);
    expect(m.taxFeeCents).toBe(Math.round(149_750 * STRIPE_PERCENT));
    expect(m.leftCents).toBe(1_000_000 - m.costCents - 50_000);
  });
  it("la trousse chiffrée ici remplace celle des fiches, jamais les deux", () => {
    const m = launchMoney(totals, empty({ products: [product({})] }));
    const p = m.posts.find((x) => x.key === "trousse")!;
    expect(p.cents).toBe(110 * 1000); // 100 joueuses + 10 %
    expect(p.replacesCents).toBe(24_000);
  });
  it("un prix inconnu n'est pas un zéro : il est nommé et le résultat est provisoire", () => {
    const m = launchMoney(totals, empty({ products: [product({ name: "Short", unitCents: null })], reserveCents: 0 }));
    expect(m.missing).toContain("Short");
    expect(m.posts.find((x) => x.key === "trousse")!.cents).toBe(24_000);
  });
  it("un article vendu rapporte seulement ce qui est vendu", () => {
    const r = productRow(product({ for: "vente", take: 0.2, sellCents: 3000, qty: 50 }), { players: 100, campers: 0, coaches: 5, newcomers: 30 });
    expect([r.people, r.order, r.costCents, r.salesCents]).toEqual([20, 50, 50_000, 60_000]);
  });
  it("les charges : par mois, par an, pour la saison", () => {
    const base = { ventes: 1_000_000, coachs: 200_000, jp: 0 };
    expect([chargeForSeason({ cents: 540, every: "ventes" }, 4, base), chargeForSeason({ cents: 1600, every: "coachs" }, 4, base), chargeForSeason({ cents: 500, every: "jp" }, 4, base)]).toEqual([54_000, 32_000, 0]);
    expect([chargeForSeason({ cents: 1200, every: "mois" }, 4, base), chargeForSeason({ cents: 1200, every: "an" }, 4, base), chargeForSeason({ cents: 1200, every: "saison" }, 4, base), chargeForSeason({ cents: null, every: "an" }, 4, base)]).toEqual([4800, 400, 1200, null]);
  });
  it("le montage : minutes par boîte, personnes en même temps", () => {
    const m = launchMoney(totals, empty({ workshop: { minutes: 6, people: 4, hourlyCents: 2000 } }));
    expect([m.workshopHours, m.workshopDays, m.posts.find((x) => x.key === "livraison")!.cents]).toEqual([10, 1, 20_000]);
  });
});

describe("lancement de saison : rattrapage", () => {
  const facts = { seasonLabel: "Hiver", endsOn: "2027-04-18", today: "2026-12-21", bank: { cents: 0, on: "2026-12-21" }, lines: [{ key: "a", kind: "facture" as const, label: "Gymnase", cents: 30_000, due: null, estimate: false, detail: "" }] };
  it("ce que la dernière saison laisse à payer sort du résultat, une seule fois", () => {
    const off = launchMoney(totals, empty(), {}, facts);
    const m = launchMoney(totals, empty({ catchUp: { count: true, skip: [] } }), {}, facts);
    expect(m.leftCents).toBe(off.leftCents - 30_000);
    expect(m.seasonLeftCents).toBe(off.leftCents);
    expect(m.costCents).toBe(off.costCents);
  });
  it("compté par défaut dans la première saison lancée seulement ; écarter une ligne rouvre la section", () => {
    expect(normalizeLaunch({ months: 4 }, "Été 2027").catchUp.count).toBe(true);
    expect(normalizeLaunch({ months: 4 }, "Hiver 2027-2028").catchUp.count).toBe(false);
    const before = empty({ validated: { rattrapage: "x", charges: "x", argent: "x" } });
    expect(keepValidations(before, { ...before, catchUp: { count: true, skip: ["a"] } })).toEqual({ charges: "x" });
  });
});

describe("lancement de saison : média day", () => {
  const md = { ...defaultLaunch("Été 2027").mediaDay, mode: "option" as const, photographerCents: 60_000, placeCents: 20_000, perGirlCents: 1000, sellCents: 6000, take: 0.5 };
  it("en option : ventes, coût et combien de filles pour ne rien perdre", () => {
    const r = mediaDayMoney(md, 100);
    expect([r.girls, r.salesCents, r.costCents, r.missing.length]).toEqual([50, 300_000, 130_000, 0]);
    expect(r.breakEven).toBe(17);
    const m = launchMoney(totals, empty({ mediaDay: md }));
    expect(m.salesCents).toBe(300_000);
    expect(m.posts.find((x) => x.key === "mediaday")!.cents).toBe(130_000);
    expect(m.posts.find((x) => x.key === "experience")!.cents).toBe(0);
  });
  it("groupe choisi : moitié élite, moitié autres, offert ; sans nombre de filles, c'est nommé", () => {
    const g = { ...md, mode: "groupe" as const, chosen: 21, eliteShare: 0.5 };
    expect(mediaDaySplit(g)).toEqual({ elite: 11, others: 10 });
    expect(mediaDayMoney(g, 100)).toMatchObject({ girls: 21, costCents: 101_000, salesCents: 0, missing: [], breakEven: null });
    expect(mediaDayMoney({ ...g, chosen: null }, 100).missing).toEqual(["Média day : nombre de filles"]);
    expect(normalizeLaunch({ mediaDay: { mode: "groupe", chosen: 20 } }, "Été 2027").mediaDay).toMatchObject({ chosen: 20, eliteShare: 0.5 });
  });
  it("offert : un coût pour toutes, aucune vente ; un prix inconnu est nommé", () => {
    expect(mediaDayMoney({ ...md, mode: "offert" }, 100)).toMatchObject({ girls: 100, costCents: 180_000, salesCents: 0, breakEven: null });
    expect(mediaDayMoney({ ...md, placeCents: null, sellCents: null }, 100).missing).toEqual(["Média day : lieu", "Média day : prix de vente"]);
    expect(mediaDayMoney({ ...md, mode: "non" }, 100)).toMatchObject({ costCents: 0, missing: [] });
  });
});

describe("lancement de saison : valider", () => {
  it("changer un prix efface la validation de la trousse et du résultat, pas des autres", () => {
    expect(goalHead({ players: 82, campers: 0, coaches: 5, newcomers: 25 }, { goalPlayers: 200, newShare: 0.3 })).toMatchObject({ players: 200, newcomers: 60 });
    expect(goalHead({ players: 82, campers: 0, coaches: 5, newcomers: 25 }, { goalPlayers: null, newShare: 0.3 }).players).toBe(82);
    const before = empty({ products: [product({})], validated: { trousse: "x", charges: "x", argent: "x" } });
    expect(keepValidations(before, { ...before, products: [product({ unitCents: 2000 })] })).toEqual({ charges: "x" });
    expect(keepValidations(before, { ...before })).toEqual(before.validated);
  });
  it("on n'archive jamais la saison en cours avant sa fin, ni deux fois", () => {
    const v = { createdAt: "x", switchedAt: null, seasonId: "ete-2027", today: "2027-04-19", active: { label: "Hiver", endsOn: "2027-04-18" } };
    expect(switchBlocker(v)).toBeNull();
    expect(switchBlocker({ ...v, today: "2027-04-18" })).toMatch(/Possible dès/);
    expect(switchBlocker({ ...v, createdAt: null })).toMatch(/pas encore créée/);
    expect(switchBlocker({ ...v, active: { label: "Hiver", endsOn: null } })).toMatch(/date de fin/);
    expect(switchBlocker({ ...v, switchedAt: "x" })).toBe("Déjà fait.");
  });
  it("rien n'est prêt au départ, et un programme sans lieu bloque", () => {
    const d = defaultLaunch("Été 2027");
    const p = { id: "a", name: "Pré-académie", live: true, included: true, decided: true, priceCents: 1, capacity: 10, hasPlace: false, hasDates: true, hasCoaches: true, verdict: "go" as const };
    const g = launchGates([p], d, launchMoney(totals, d));
    expect(g.find((x) => x.section === "projets")).toMatchObject({ ok: false, detail: "Pré-académie (le lieu)" });
    expect(g.every((x) => x.ok)).toBe(false);
  });
});

describe("lancement de saison : places, dates, données", () => {
  it("sûres, peut-être, libres, et ce qui dépasse", () => {
    expect(seatBar(32, 24, 5)).toEqual({ sure: 24, probable: 5, free: 3, over: 0 });
    expect(seatBar(20, 24, 5)).toEqual({ sure: 20, probable: 0, free: 0, over: 9 });
  });
  it("devine la plage du sondage par la ville et le jour, jamais au hasard", () => {
    const o = ["Lundi soir à Rosemère", "Mardi soir à Saint-Jérôme", "Dimanche matin à Rosemère"].map((l) => ({ value: `ete|${l}`, label: `Été : ${l}` }));
    expect(guessDemand({ name: "Pré-académie ( st jerome )", location: "", days: [1], format: "program" }, o)).toBe("ete|Mardi soir à Saint-Jérôme");
    expect(guessDemand({ name: "Pré-académie (Rosemère)", location: "", days: [7], format: "program" }, o)).toBe("ete|Dimanche matin à Rosemère");
    expect(guessDemand({ name: "Pré-académie (Rosemère)", location: "", days: [2], format: "program" }, o)).toBeNull();
    expect(guessDemand({ name: "Académie", location: "", days: [6], format: "program" }, o)).toBeNull();
  });
  it("les séances : jours cochés, sans les congés, au plus le nombre prévu", () => {
    expect(sessionDates({ startDate: "2027-05-03", endDate: "2027-05-31", days: [1], skipDates: ["2027-05-24"], sessions: 3, format: "program" })).toEqual(["2027-05-03", "2027-05-10", "2027-05-17"]);
    expect(sessionDates({ startDate: "2027-05-03", endDate: "2027-05-31", days: [1], skipDates: ["2027-05-24"], sessions: 20, format: "program" })).toHaveLength(4);
  });
  it("les données reçues sont nettoyées", () => {
    const d = normalizeLaunch({ products: [{ id: "a", name: "A", url: "javascript:alert(1)", unitCents: -5, take: 9 }], jersey: { body: "red", number: "1a0" } }, "Été 2027");
    expect(d.products[0]).toMatchObject({ url: "", unitCents: null, take: 1 });
    expect(d.jersey.body).toBe("#FFFFFF");
    expect(seasonSlug("Hiver 2027-2028")).toBe("hiver-2027-2028");
  });
  it("les conseils sont triés par ce qu'ils rapportent", () => {
    const d = empty();
    const l = launchLevers(totals, d, launchMoney(totals, d), { leftCents: 900_000, label: "80 %" }, 60_000);
    expect(l[0].gainCents).toBeGreaterThanOrEqual(l[1].gainCents);
  });
});

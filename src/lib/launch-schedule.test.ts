import { describe, expect, it } from "vitest";

import { EMPTY_INPUTS, computeLaunch, normalizeInputs } from "@/lib/launch-calculator";
import {
  calendarWindow,
  daysLabel,
  durationHours,
  fieldBookings,
  findConflicts,
  groupConflicts,
  hoursLabelOf,
  mondayOf,
  monthWeeks,
  monthsBetween,
  samePlace,
  scenarioItems,
  scheduleInfo,
  scheduleSuggestion,
  weekdayOf,
  weeklyHours,
  type BusyItem
} from "@/lib/launch-schedule";

const sched = (over: Record<string, unknown> = {}) => ({
  ...EMPTY_INPUTS,
  startDate: "2027-01-04", // lundi
  endDate: "2027-01-31",
  days: [1, 3],
  startTime: "18:00",
  endTime: "19:30",
  location: "Sainte-Thérèse, gymnase",
  ...over
});

describe("dates", () => {
  it("jour de la semaine et lundi de la semaine", () => {
    expect(weekdayOf("2027-01-04")).toBe(1);
    expect(weekdayOf("2027-01-10")).toBe(7);
    expect(mondayOf("2027-01-10")).toBe("2027-01-04");
    expect(mondayOf("2027-01-04")).toBe("2027-01-04");
  });
  it("durée entre deux heures", () => {
    expect(durationHours("18:00", "19:30")).toBe(1.5);
    expect(durationHours("19:30", "18:00")).toBeNull();
    expect(durationHours(null, "18:00")).toBeNull();
    expect(hoursLabelOf(1.5)).toBe("1 h 30");
    expect(hoursLabelOf(2)).toBe("2 h");
  });
  it("jours en mots", () => {
    expect(daysLabel([3, 1])).toBe("lundis et mercredis");
    expect(daysLabel([1, 2, 3, 4, 5])).toBe("du lundi au vendredi");
    expect(daysLabel([6])).toBe("samedis");
    expect(daysLabel([1, 3, 5])).toBe("lundis, mercredis et vendredis");
  });
});

describe("horaire d'un scénario", () => {
  it("place les séances aux jours cochés, entre le début et la fin", () => {
    const info = scheduleInfo(sched());
    expect(info.complete).toBe(true);
    // Lundis et mercredis du 4 au 31 janv. 2027 : 4, 6, 11, 13, 18, 20, 25, 27.
    expect(info.dates).toEqual(["2027-01-04", "2027-01-06", "2027-01-11", "2027-01-13", "2027-01-18", "2027-01-20", "2027-01-25", "2027-01-27"]);
    expect(info.hoursPerSession).toBe(1.5);
    expect(info.totalHours).toBe(12);
    expect(info.weeks).toBe(4);
    expect(info.label).toBe("Lundis et mercredis, 18 h à 19 h 30, du 4 janv. au 31 janv. 2027 · 8 séances");
  });
  it("enlève les dates sans séance (congés), sans compter celles hors horaire", () => {
    const info = scheduleInfo(sched({ skipDates: ["2027-01-11", "2027-01-12"] }));
    expect(info.dates).not.toContain("2027-01-11");
    expect(info.dates).toHaveLength(7);
    expect(info.skipped).toBe(1);
  });
  it("aucun horaire saisi : vide, sans erreur", () => {
    const info = scheduleInfo({ ...EMPTY_INPUTS, startDate: "2027-01-04" });
    expect(info.empty).toBe(true);
    expect(info.complete).toBe(false);
    expect(info.issues).toEqual([]);
  });
  it("dit ce qui manque ou ce qui cloche", () => {
    expect(scheduleInfo(sched({ endDate: null })).issues).toContain("Il manque la date de fin.");
    expect(scheduleInfo(sched({ endDate: "2026-12-01" })).issues).toContain("La date de fin est avant la date de début.");
    expect(scheduleInfo(sched({ days: [] })).issues).toContain("Cochez au moins un jour.");
    expect(scheduleInfo(sched({ startTime: "20:00", endTime: "19:00" })).issues).toContain("L'heure de fin doit être après l'heure de début.");
    expect(scheduleInfo(sched({ startDate: "2027-01-05", endDate: "2027-01-05", days: [1] })).issues[0]).toMatch(/Aucune séance/);
  });
  it("une fin en 2072 est coupée, jamais une boucle sans fin", () => {
    const info = scheduleInfo(sched({ endDate: "2072-01-01", days: [1, 2, 3, 4, 5, 6, 7] }));
    expect(info.truncated).toBe(true);
    expect(info.dates.length).toBe(730);
  });
  it("propose les séances et la durée tirées de l'horaire, seulement si elles diffèrent", () => {
    expect(scheduleSuggestion(sched({ sessions: 10, hoursPerSession: 1 }))).toEqual({ sessions: 8, hoursPerSession: 1.5 });
    expect(scheduleSuggestion(sched({ sessions: 8, hoursPerSession: 1.5 }))).toBeNull();
    expect(scheduleSuggestion(sched({ endDate: null }))).toBeNull();
  });
  it("camp : propose semaines, jours par semaine et heures par jour", () => {
    const camp = sched({ format: "camp", startDate: "2027-06-28", endDate: "2027-07-09", days: [1, 2, 3, 4, 5], startTime: "09:00", endTime: "16:00", weeks: 1, daysPerWeek: 5, perWeek: 30 });
    expect(scheduleSuggestion(camp)).toEqual({ weeks: 2, hoursPerSession: 7 });
  });
  it("normalise et garde l'horaire (jours en double, heures et dates invalides)", () => {
    const i = normalizeInputs({ days: [3, 1, 3, 9, 0], startTime: "7:05", endTime: "25:00", endDate: "2027-02-30", skipDates: ["2027-01-11", "x", "2027-01-11"], location: "  Rosemère  " });
    expect(i.days).toEqual([1, 3]);
    expect(i.startTime).toBe("07:05");
    expect(i.endTime).toBeNull();
    expect(i.endDate).toBeNull();
    expect(i.skipDates).toEqual(["2027-01-11"]);
    expect(i.location).toBe("Rosemère");
  });
});

describe("accueil des nouvelles joueuses", () => {
  const base = { ...EMPTY_INPUTS, priceCents: 69_000, capacity: 20, sessions: 20, hoursPerSession: 1.5, fieldHourlyCents: 5_000 };
  const forNew = (label: string, costCents: number) => ({ label, for: "nouvelle" as const, costCents, optionPriceCents: null, optionShare: 0 });
  it("ajoute part de nouvelles × total d'accueil au coût par inscrite", () => {
    const without = computeLaunch(base);
    const withWelcome = computeLaunch({ ...base, newShare: 0.4, includedItems: [forNew("Uniforme", 4_500), forNew("Cadeau de bienvenue", 1_500)] });
    expect(withWelcome.welcomePerNewCents).toBe(6_000);
    expect(withWelcome.welcomeAvgCents).toBe(2_400);
    expect(withWelcome.variableCents - without.variableCents).toBe(2_400);
    // Plus de coûts : le prix plancher monte.
    expect(withWelcome.methodFloorCents!).toBeGreaterThan(without.methodFloorCents!);
  });
  it("sans part de nouvelles, l'accueil ne coûte rien ; il compte comme un coût saisi", () => {
    expect(computeLaunch({ ...base, includedItems: [forNew("Uniforme", 4_500)] }).welcomeAvgCents).toBe(0);
    const onlyWelcome = computeLaunch({ ...EMPTY_INPUTS, priceCents: 10_000, capacity: 10, newShare: 1, includedItems: [forNew("Uniforme", 4_500)] });
    expect(onlyWelcome.ready).toBe(true);
  });
  it("normalise la part (0 à 100 %) et les articles ; les anciens articles d'accueil sont repris", () => {
    const i = normalizeInputs({ newShare: 1.7, includedItems: [{ label: "  Uniforme ", for: "nouvelle", costCents: -5, optionPriceCents: null, optionShare: 0 }] as never });
    expect(i.newShare).toBe(1);
    expect(i.includedItems).toEqual([forNew("Uniforme", 0)]);
    expect(normalizeInputs({ welcomeItems: [{ label: "Chandail", cents: 3_000 }] } as never).includedItems).toEqual([forNew("Chandail", 3_000)]);
  });
});

const item = (over: Partial<BusyItem>): BusyItem => ({ id: Math.random().toString(36), groupId: "p1", date: "2027-01-04", start: "18:00", end: "19:30", title: "Pré-académie", location: "Sainte-Thérèse", source: "projet", ...over });

describe("conflits", () => {
  it("même lieu à la même heure, puis autre lieu à la même heure", () => {
    const items = [
      item({}),
      item({ groupId: "academie", source: "academie", title: "Lundi 2016-2017 AV", start: "19:00", end: "20:25", location: "Sainte-Thérèse, gymnase" }),
      item({ groupId: "jp", source: "jp", title: "FC Elevate", start: "18:30", end: "20:00", location: "Rosemère" })
    ];
    const c = findConflicts(items);
    expect(c).toHaveLength(2);
    expect(c[0].sameLocation).toBe(true);
    expect(c[0].overlap).toBe(30);
    expect(c[0].a.source).toBe("projet");
    expect(c[1].sameLocation).toBe(false);
  });
  it("bout à bout n'est pas un conflit ; deux activités de l'académie entre elles non plus", () => {
    const items = [
      item({ end: "19:00" }),
      item({ groupId: "academie", source: "academie", start: "19:00", end: "20:00" }),
      item({ id: "x", groupId: "academie", source: "academie", start: "19:00", end: "20:00" }),
      item({ id: "y", groupId: "jp", source: "jp", start: "19:15", end: "20:00" })
    ];
    expect(findConflicts(items)).toEqual([]);
  });
  it("les séances d'un même projet ne se gênent pas ; onlyGroup ne garde que ce projet", () => {
    const items = [item({}), item({ id: "b" }), item({ groupId: "p2", title: "Camp" }), item({ groupId: "p3", title: "Clinique", date: "2027-01-05" }), item({ groupId: "p4", title: "Autre", date: "2027-01-05" })];
    expect(findConflicts(items).length).toBe(3);
    expect(findConflicts(items, { onlyGroup: "p3" }).length).toBe(1);
  });
  it("regroupe les dates d'un même conflit", () => {
    const items = [item({ date: "2027-01-04" }), item({ date: "2027-01-11" }), item({ groupId: "academie", source: "academie", title: "Pratique", date: "2027-01-04" }), item({ groupId: "academie", source: "academie", title: "Pratique", date: "2027-01-11" })];
    const g = groupConflicts(findConflicts(items));
    expect(g).toHaveLength(1);
    expect(g[0].dates).toEqual(["2027-01-04", "2027-01-11"]);
  });
  it("même lieu : sans accents ni ponctuation, l'un dans l'autre ; jamais sans lieu", () => {
    expect(samePlace("Sainte-Thérèse", "sainte therese gymnase")).toBe(true);
    expect(samePlace("Rosemère", "Sainte-Thérèse")).toBe(false);
    expect(samePlace(null, "Rosemère")).toBe(false);
    // « Laval » n'est pas dans « Lavaltrie » (mot entier).
    expect(samePlace("Laval", "Lavaltrie")).toBe(false);
    // Le nom du lieu compte, pas la ville de l'adresse ; deux terrains du même complexe = même lieu.
    expect(samePlace("École Saint-Gabriel, Sainte-Thérèse", "Sainte-Thérèse")).toBe(false);
    expect(samePlace("Centre multisports de Rosemère – 354, montée Lesage, Rosemère (Terrain 3)", "Centre multisports de Rosemère – 354, montée Lesage, Rosemère (Terrain 1)")).toBe(true);
  });
});

describe("scénarios, réservations et heures", () => {
  it("les séances d'un scénario deviennent des activités ; incomplet = aucune", () => {
    const items = scenarioItems({ id: "s1", name: "Pré-académie", inputs: sched() });
    expect(items).toHaveLength(8);
    expect(items[0]).toMatchObject({ groupId: "s1", date: "2027-01-04", start: "18:00", end: "19:30", source: "projet", location: "Sainte-Thérèse, gymnase" });
    expect(scenarioItems({ id: "s2", name: "x", inputs: sched({ days: [] }) })).toEqual([]);
  });
  it("réservations : une ligne par lieu, jour et heure, avec les dates et les heures", () => {
    const items = [...scenarioItems({ id: "s1", name: "Pré-académie", inputs: sched() }), item({ source: "academie", groupId: "academie" })];
    const b = fieldBookings(items);
    expect(b).toHaveLength(2);
    expect(b[0]).toMatchObject({ weekday: 1, start: "18:00", end: "19:30", from: "2027-01-04", to: "2027-01-25", hours: 6, programs: ["Pré-académie"] });
    expect(b[0].dates).toHaveLength(4);
    expect(b[1].weekday).toBe(3);
  });
  it("un projet sans lieu va dans « Lieu à choisir », après les lieux connus", () => {
    const b = fieldBookings([...scenarioItems({ id: "s1", name: "A", inputs: sched({ location: "" }) }), ...scenarioItems({ id: "s2", name: "B", inputs: sched({ days: [6], location: "Rosemère" }) })]);
    expect(b[0].location).toBe("Rosemère");
    expect(b[b.length - 1].location).toBe("Lieu à choisir");
  });
  it("heures par semaine, toutes les semaines de la période", () => {
    const items = scenarioItems({ id: "s1", name: "A", inputs: sched() });
    const w = weeklyHours(items, "2026-12-28", "2027-02-07");
    expect(w.map((x) => x.week)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"]);
    expect(w[1]).toMatchObject({ total: 3, byGroup: { s1: 3 } });
    expect(w[0].total).toBe(0);
  });
});

describe("grille des mois", () => {
  it("mois entre deux dates et semaines du lundi au dimanche", () => {
    expect(monthsBetween("2026-11-15", "2027-02-01")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    const feb = monthWeeks("2027-02"); // 1er févr. 2027 = lundi
    expect(feb[0][0]).toBe("2027-02-01");
    expect(feb).toHaveLength(4);
    const dec = monthWeeks("2026-12"); // 1er déc. 2026 = mardi
    expect(dec[0][0]).toBeNull();
    expect(dec[0][1]).toBe("2026-12-01");
    expect(dec[dec.length - 1].length).toBe(7);
  });
  it("période : du mois en cours, 12 mois au moins, jusqu'à la dernière séance, 18 mois au plus", () => {
    expect(calendarWindow([], "2026-12-04")).toEqual({ from: "2026-12-01", to: "2027-11-30" });
    expect(calendarWindow([item({ date: "2028-03-10" })], "2026-12-04")).toEqual({ from: "2026-12-01", to: "2028-03-31" });
    expect(calendarWindow([item({ date: "2030-01-01" })], "2026-12-04")).toEqual({ from: "2026-12-01", to: "2028-05-31" });
  });
});

describe("projectColors", () => {
  it("donne une couleur fixe par projet, dans l'ordre de création, et regroupe le 9e et les suivants", async () => {
    const { projectColors } = await import("./launch-schedule");
    const list = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, createdAt: `2026-12-${String(10 - i).padStart(2, "0")}T00:00:00Z`, scheduled: i !== 3 }));
    const colors = projectColors(list);
    expect(colors.get("p9")).toBe(1);
    expect(colors.has("p3")).toBe(false);
    expect(colors.get("p0")).toBe(0);
    expect([...colors.values()].filter((c) => c > 0)).toHaveLength(8);
    // Filtrer la liste ne repeint pas les autres : la couleur vient de l'ordre de création de tous les projets.
    expect(projectColors(list).get("p5")).toBe(colors.get("p5"));
  });
});

describe("corrections de la revue", () => {
  it("sans les heures, l'horaire n'est pas complet (aucun conflit ne peut se vérifier)", () => {
    const info = scheduleInfo(sched({ startTime: null, endTime: null }));
    expect(info.complete).toBe(false);
    expect(info.issues).toContain("Il manque l'heure de début.");
    expect(info.issues).toContain("Il manque l'heure de fin.");
    expect(scenarioItems({ id: "s", name: "S", inputs: sched({ endTime: null }) })).toEqual([]);
  });

  it("la durée proposée (1 h 20 = 1,33) ne revient plus une fois reprise", () => {
    const base = sched({ startTime: "18:00", endTime: "19:20" });
    const first = scheduleSuggestion(base)!;
    expect(first.hoursPerSession).toBe(1.33);
    expect(scheduleSuggestion({ ...base, ...first })).toBeNull();
  });

  it("deux pratiques d'un même groupe à des heures ou des lieux différents restent deux lignes", () => {
    const items = [
      item({ groupId: "camp", date: "2027-01-04", start: "19:00", end: "20:30", location: "Rosemère" }),
      item({ groupId: "camp", date: "2027-01-07", start: "19:00", end: "20:30", location: "Rosemère" }),
      item({ groupId: "academie", source: "academie", title: "Filles 2015", date: "2027-01-04", start: "19:30", end: "20:55", location: "Sainte-Thérèse" }),
      item({ groupId: "academie", source: "academie", title: "Filles 2015", date: "2027-01-07", start: "19:50", end: "21:05", location: "École des Falaises, Prévost" })
    ];
    const groups = groupConflicts(findConflicts(items));
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.b.start).sort()).toEqual(["19:30", "19:50"]);
  });

  it("deux projets à la même plage à des périodes différentes : une réservation chacun", () => {
    const hiver = scenarioItems({ id: "h", name: "Hiver", inputs: sched({ startDate: "2027-01-04", endDate: "2027-03-29", days: [1], location: "Rosemère" }) });
    const automne = scenarioItems({ id: "a", name: "Automne", inputs: sched({ startDate: "2027-09-06", endDate: "2027-12-13", days: [1], location: "Rosemère" }) });
    const rows = fieldBookings([...hiver, ...automne]);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.programs[0] === "Hiver")!.to).toBe("2027-03-29");
    expect(rows.find((r) => r.programs[0] === "Automne")!.from).toBe("2027-09-06");
  });

  it("deux variantes au même horaire : deux lignes qu'on distingue par leur projet (clés d'affichage uniques)", () => {
    const a = scenarioItems({ id: "p150", name: "Pré-académie 150 $", inputs: sched({ location: "Rosemère" }) });
    const b = scenarioItems({ id: "p175", name: "Pré-académie 175 $", inputs: sched({ location: "Rosemère" }) });
    const rows = fieldBookings([...a, ...b]);
    const keys = rows.map((r) => `${r.groupId}-${r.weekday}-${r.start}-${r.end}-${r.from}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(rows.map((r) => r.groupId))).toEqual(new Set(["p150", "p175"]));
  });

  it("les heures par semaine comptent la semaine entière aux deux bouts", () => {
    // Du mardi 1er déc. 2026 au mardi 30 nov. 2027 : le lundi 30 nov. 2026 et le mercredi 1er déc. 2027 comptent.
    const items = [item({ date: "2026-11-30" }), item({ date: "2026-12-02" }), item({ date: "2027-11-29" }), item({ date: "2027-12-01" })];
    const weeks = weeklyHours(items, "2026-12-01", "2027-11-30");
    expect(weeks[0].total).toBe(3);
    expect(weeks[weeks.length - 1].total).toBe(3);
  });

  it("camp : l'accueil se répartit sur les semaines d'une enfant", () => {
    const base = { ...EMPTY_INPUTS, format: "camp" as const, weeks: 8, perWeek: 30, daysPerWeek: 5, hoursPerSession: 7, priceCents: 27_500, newShare: 1, includedItems: [{ label: "Chandail", for: "nouvelle" as const, costCents: 3_000, optionPriceCents: null, optionShare: 0 }] };
    expect(computeLaunch(normalizeInputs(base), "2026-12-04").welcomeAvgCents).toBe(3_000);
    expect(computeLaunch(normalizeInputs({ ...base, weeksPerChild: 2 }), "2026-12-04").welcomeAvgCents).toBe(1_500);
    // Jamais plus de semaines par enfant que de semaines de camp, jamais moins d'une ; toujours 1 pour un programme.
    expect(normalizeInputs({ ...base, weeksPerChild: 20 }).weeksPerChild).toBe(8);
    expect(normalizeInputs({ ...base, weeksPerChild: 0 }).weeksPerChild).toBe(1);
    expect(normalizeInputs({ ...base, format: "program", weeksPerChild: 3 }).weeksPerChild).toBe(1);
  });
});

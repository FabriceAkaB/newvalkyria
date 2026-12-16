import { describe, expect, it } from "vitest";

import { applyAdjustments, bulletinKey, bulletinReadiness, parseAdjustments, familyPeriod, profileDomains, summarize, parseFamilyComment, shownWellbeing, isHeldForFamily, parseConfirmedBulletins, parseHeldBulletins } from "@/lib/bulletin-report";

describe("bulletins retenus par JP et confirmés un par un", () => {
  it("lit la liste des périodes retenues, rien d'autre", () => {
    expect(parseHeldBulletins('["mi-saison"]')).toEqual(["mi-saison"]);
    expect(parseHeldBulletins('["mi-saison","x"]')).toEqual(["mi-saison"]);
    expect(parseHeldBulletins("pas du json")).toEqual([]);
    expect(parseHeldBulletins(null)).toEqual([]);
  });
  it("un bulletin retenu s'ouvre seulement une fois confirmé", () => {
    const held = parseHeldBulletins('["mi-saison"]');
    const confirmed = parseConfirmedBulletins(JSON.stringify([bulletinKey("a", "mi-saison")]));
    expect(isHeldForFamily(held, confirmed, "a", "mi-saison")).toBe(false);
    expect(isHeldForFamily(held, confirmed, "b", "mi-saison")).toBe(true);
    expect(isHeldForFamily(held, confirmed, "b", "fin-saison")).toBe(false);
    expect(isHeldForFamily([], new Set(), "b", "mi-saison")).toBe(false);
  });
  it("règle des 6 pratiques : pas de bulletin pour une arrivée récente", () => {
    expect(bulletinReadiness(1, 6).ready).toBe(true);
    expect(bulletinReadiness(4, 5)).toMatchObject({ ready: false, message: "Pas de bulletin cette fois : 5 pratiques sur 6 (arrivée récente)" });
    expect(bulletinReadiness(0, 8).ready).toBe(false);
    expect(bulletinReadiness(4).ready).toBe(true);
  });
  it("bien-être : toute question avec au moins une réponse s'affiche, rien n'est effacé", () => {
    expect(shownWellbeing([{ key: "a", count: 5 }, { key: "b", count: 1 }, { key: "c", count: 0 }]).map((w) => w.key)).toEqual(["a", "b"]);
    expect(shownWellbeing([{ key: "learning", count: 3, value: 4.5 }, { key: "fun", count: 3, value: 2 }]).map((w) => w.key)).toEqual(["fun"]);
    expect(shownWellbeing([{ key: "learning", count: 3, value: 5 }]).map((w) => w.key)).toEqual(["learning"]);
    expect(bulletinReadiness(0, 3, false, true).ready).toBe(true);
    expect(bulletinReadiness(0, 3, false, false).ready).toBe(false);
  });
  it("famille : fin de saison seulement une fois la saison finie", () => {
    expect(familyPeriod("automne-hiver-2026", "2026-12-16")).toBe("mi-saison");
    expect(familyPeriod("automne-hiver-2026", "2027-04-18")).toBe("fin-saison");
  });
  it("mot pour la famille découpé en rubriques", () => {
    const t = "Elle progresse.\n\nPour la 2e partie de la saison, nous attendons de Sofia :\nÀ travailler\n• Sa force.\n• Parler.\nÀ continuer\n• A.\n• B.\n• C.\n\nSon super pouvoir : sa force. Vraiment.";
    expect(parseFamilyComment(t)).toEqual({ intro: "Elle progresse.", work: ["Sa force.", "Parler."], keep: ["A.", "B.", "C."], superpower: "sa force. Vraiment." });
    expect(parseFamilyComment("Juste un mot.")).toEqual({ intro: "Juste un mot.", work: [], keep: [], superpower: null });
  });
  it("où en est-elle : 4 volets, pratiques et matchs ensemble, physique à venir sans match", () => {
    const summary = summarize({
      evaluations: [1, 2, 3, 4].map((i) => ({ date: `2026-10-0${i}`, coachId: "c", ratings: { "Ball mastery": 4, Prestation: 3, Attitude: 5 } })),
      attendance: [{ date: "2026-10-01", status: "present", practice_rating: 9, fatigue: 1 }],
      captaincies: [],
      from: "2026-09-01",
      to: "2026-12-15"
    });
    const p = profileDomains({ summary, matches: [], theme: { asked: 4, correct: 3 } });
    expect(p.map((d) => d.key)).toEqual(["technique", "jeu", "physique", "mental"]);
    expect(p[0].value).toBe(4);
    expect(p[2].value).toBe(4); // physique : 4 d'office sans fiche de match
    expect(p[2].facts.join(" ")).not.toMatch(/fatigue/i);
    expect(p[1].facts.join(" ")).not.toContain("fois sur");
    const withMatch = profileDomains({ summary, matches: [{ date: "2026-10-05", criteria: { vitesse: 2, endurance: 4, duels: 3 } }] });
    expect(withMatch[2].value).toBe(3);
  });
  it("note ajustée par JP : le critère, la globale et les volets suivent ; parents sans nombres", () => {
    const summary = summarize({
      evaluations: [1, 2, 3, 4].map((i) => ({ date: `2026-10-0${i}`, coachId: "c", ratings: { "Ball mastery": 4.3, Prestation: 5, Attitude: 5 } })),
      attendance: [],
      captaincies: [],
      from: "2026-09-01",
      to: "2026-12-15"
    });
    const adj = parseAdjustments(JSON.stringify({ "r:mi-saison": { "Ball mastery": 3.6, Faux: 9 } }));
    expect(adj).toEqual({ "r:mi-saison": { "Ball mastery": 3.6 } });
    const s2 = applyAdjustments(summary, adj["r:mi-saison"]);
    expect(s2.criteria[0].value).toBe(3.6);
    expect(s2.global).toBe(4.5);
    const p = profileDomains({ summary: s2, matches: [], hideCounts: true });
    expect(p[0].value).toBe(3.6);
    expect(p[0].facts[0]).toBe("Ball mastery en pratique : 3,6 sur 5");
  });
});

describe("arrivée tardive (JP, 15 déc. 2026)", () => {
  it("moins de 45 jours avant la fin de la période = pas de bulletin, le sien en février", async () => {
    const { isLateJoiner, bulletinReadiness, lateBulletinMessage } = await import("@/lib/bulletin-report");
    expect(isLateJoiner("2026-11-10", "2026-12-15")).toBe(true);
    expect(isLateJoiner("2026-10-20", "2026-12-15")).toBe(false);
    expect(isLateJoiner(null, "2026-12-15")).toBe(false);
    const r = bulletinReadiness(5, 12, true);
    expect(r.ready).toBe(false);
    expect(r.late).toBe(true);
    expect(lateBulletinMessage("Maeva")).toContain("disponible en février");
  });
});

describe("file des bulletins (JP, 15 déc. 2026)", () => {
  it("compte les confirmés et donne la suivante pas encore confirmée", async () => {
    const { queueNav } = await import("@/lib/bulletin-report");
    const q = [
      { id: "a", name: "Ana", confirmed: true },
      { id: "b", name: "Béa", confirmed: false },
      { id: "c", name: "Cleo", confirmed: true },
      { id: "d", name: "Dana", confirmed: false }
    ];
    const n = queueNav(q, "b");
    expect([n.done, n.total, n.left, n.position]).toEqual([2, 4, 2, 2]);
    expect(n.next?.id).toBe("d");
    expect(queueNav(q, "d").next?.id).toBe("b");
    expect(queueNav(q, "a").prev?.id).toBe("d");
  });
});

describe("aucun bulletin aux familles avant le 16 déc. 2026 à midi (JP)", () => {
  it("fermé à 11 h 59 à Montréal, ouvert à midi", async () => {
    const { beforeFamilyOpening } = await import("@/lib/bulletin-report");
    expect(beforeFamilyOpening(Date.parse("2026-12-16T11:59:00-05:00"))).toBe(true);
    expect(beforeFamilyOpening(Date.parse("2026-12-16T12:00:00-05:00"))).toBe(false);
  });
});

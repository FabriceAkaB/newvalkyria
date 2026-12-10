import { describe, expect, it } from "vitest";

import {
  buildPlan90,
  FAMILIES,
  HOOK_BANK,
  isWinnerReuse,
  MIN_TESTS_PER_WEEK,
  NETWORKS_DEFAULT,
  plan90ForSeed,
  planProblems,
  planWeek,
  PLAN90_END,
  PLAN90_START,
  POSTS_PER_WEEK,
  SHOOT_DAYS,
  shootDayFor,
  WINNER_FROM,
  weekBalance
} from "@/lib/content-plan-90";
import { NETWORKS } from "@/lib/marketing-posts-core";
import { CTA, FORMATS } from "@/lib/shooting-guide-core";

const plan = buildPlan90();
const tests = plan.filter((p) => p.postKind === "essai");
const days = [...new Set(plan.map((p) => p.date))];

describe("calendrier de contenu 90 jours, volume Hormozi", () => {
  it("3 publications par jour pendant 90 jours, du lundi 30 nov. 2026 (jour 1) au samedi 27 févr. 2027 (jour 90)", () => {
    expect(PLAN90_START).toBe("2026-11-30");
    expect(PLAN90_END).toBe("2027-02-27");
    expect(days).toHaveLength(90);
    expect(days[0]).toBe(PLAN90_START);
    expect(days.at(-1)).toBe(PLAN90_END);
    expect(plan).toHaveLength(90 * 3);
    for (const d of days) expect(plan.filter((p) => p.date === d).map((p) => p.version)).toEqual(["A", "B", "C"]);
  });

  it("chaque semaine complète : 21 publications, 9 haut, 9 milieu, 3 bas, au moins 15 tests, 3 reprises du gagnant", () => {
    expect(planProblems(plan)).toEqual([]);
    expect(POSTS_PER_WEEK).toBe(21);
    for (let w = 1; w <= 12; w++) {
      const list = plan.filter((p) => p.week === w);
      const b = weekBalance(list);
      expect(list).toHaveLength(21);
      expect([b.haut, b.milieu, b.bas]).toEqual([9, 9, 3]);
      expect(b.essais).toBeGreaterThanOrEqual(MIN_TESTS_PER_WEEK);
      expect(b.gagnants).toBe(3);
    }
    // Semaine 0 : du lundi 30 nov. au samedi 5 déc., que des tests (le gagnant revient à partir du 8 déc.).
    expect(weekBalance(plan.filter((p) => p.week === 0)).gagnants).toBe(0);
  });

  it("les 3 publications d'un jour viennent du même tournage et restent dans la même place de l'entonnoir", () => {
    for (const d of days) {
      const list = plan.filter((p) => p.date === d);
      expect(new Set(list.map((p) => p.shoot)).size).toBe(1);
      expect(new Set(list.map((p) => p.funnel)).size).toBe(1);
      const bare = list.map((p) => p.hook.toLowerCase().replace(/[^a-z0-9àâçéèêëîïôûùüÿœ]+/g, " ").trim());
      for (const a of bare) expect(bare.filter((b) => b.includes(a))).toHaveLength(1);
    }
  });

  it("la règle du gagnant : la version C du mardi, du jeudi et du samedi, dès le mardi 8 déc.", () => {
    expect(WINNER_FROM).toBe("2026-12-08");
    const winners = plan.filter((p) => p.winnerReuse);
    expect(winners.every((p) => p.date >= WINNER_FROM && [2, 4, 6].includes(new Date(`${p.date}T12:00:00Z`).getUTCDay()) && p.version === "C")).toBe(true);
    expect(winners.every((p) => isWinnerReuse(p.title) && p.postKind === "organique")).toBe(true);
    expect(plan.filter((p) => !p.winnerReuse).some((p) => isWinnerReuse(p.title))).toBe(false);
  });

  it("la banque a 163 crochets différents (150 + 13 coulisses ajoutés le 10 déc.), chacun testé au plus une fois sur une vidéo de sa famille (144 en 90 jours, 19 en réserve)", () => {
    expect(HOOK_BANK).toHaveLength(163);
    expect(new Set(HOOK_BANK.map((h) => h.text)).size).toBe(163);
    expect(new Set(HOOK_BANK.map((h) => h.id)).size).toBe(163);
    // Les 150 premiers gardent leur numéro : les ajouts sont à la suite.
    expect(HOOK_BANK.slice(150).every((h) => h.family === "coulisses")).toBe(true);
    for (const f of FAMILIES) expect(HOOK_BANK.filter((h) => h.family === f.id).length).toBeGreaterThanOrEqual(10);
    const banked = tests.filter((t) => t.hookId);
    expect(banked).toHaveLength(144);
    expect(new Set(banked.map((t) => t.hookId)).size).toBe(144);
    for (const t of banked) expect(HOOK_BANK.find((h) => h.id === t.hookId)!.family).toBe(t.family);
  });

  it("les 5 familles sont toutes utilisées, chacune dans une place de l'entonnoir qui lui convient", () => {
    for (const f of FAMILIES) expect(plan.some((p) => p.family === f.id)).toBe(true);
    for (const p of plan) expect(FAMILIES.find((f) => f.id === p.family)!.funnels).toContain(p.funnel);
  });

  it("chaque publication a un crochet, l'appel à l'action, un format du guide et des réseaux connus", () => {
    const formats = new Set(FORMATS.map((f) => f.id));
    const networks = new Set(NETWORKS.map((n) => n.id as string));
    expect(NETWORKS_DEFAULT).toEqual(["instagram", "facebook", "tiktok", "youtube"]);
    for (const p of plan) {
      expect(p.hook.length).toBeGreaterThan(5);
      expect(p.cta).toBe(CTA);
      expect(formats.has(p.format)).toBe(true);
      expect(p.shots.length).toBeGreaterThan(20);
      for (const n of p.networks) expect(networks.has(n)).toBe(true);
      expect(p.networks).toContain("instagram");
    }
    expect(new Set(plan.map((p) => `${p.date}|${p.title}`)).size).toBe(plan.length);
  });

  it("le jour 1 (lundi 30 nov.) se publie avec le tournage du 27 nov. : pas ajouté par le seed", () => {
    const seed = plan90ForSeed();
    expect(seed.some((p) => p.date === "2026-11-30")).toBe(false);
    expect(seed).toHaveLength(plan.length - 3);
    expect(plan.filter((p) => p.date === "2026-11-30").every((p) => p.shootOn === "2026-11-27")).toBe(true);
  });

  it("deux jours de tournage par semaine : lundi 4 vidéos (mardi à vendredi), jeudi 3 vidéos (samedi à lundi)", () => {
    expect(SHOOT_DAYS.map((s) => [s.day, s.videos])).toEqual([[1, 4], [4, 3]]);
    expect(shootDayFor("2026-12-01")).toBe("2026-11-30");
    expect(shootDayFor("2026-12-04")).toBe("2026-11-30");
    expect(shootDayFor("2026-12-05")).toBe("2026-12-03");
    expect(shootDayFor("2026-12-06")).toBe("2026-12-03");
    expect(shootDayFor("2026-12-07")).toBe("2026-12-03");
    for (let w = 1; w <= 12; w++) {
      const shoots = new Map<string, Set<string>>();
      for (const p of plan.filter((x) => x.week === w)) shoots.set(p.shootOn, (shoots.get(p.shootOn) ?? new Set()).add(p.shoot + p.date));
      // Les entrevues cosy se tournent le vendredi des journées solo (dès le 15 janv.).
      for (const [d] of shoots) expect(d >= "2027-01-15" ? [1, 4, 5] : [1, 4]).toContain(new Date(`${d}T12:00:00Z`).getUTCDay());
    }
    const videos = (shootOn: string) => new Set(plan.filter((p) => p.shootOn === shootOn).map((p) => p.date)).size;
    expect(videos("2026-12-07")).toBe(4);
    expect(videos("2026-12-10")).toBe(3);
  });

  it("les semaines vont du dimanche au samedi", () => {
    expect(planWeek("2026-11-30")).toBe(0);
    expect(planWeek("2026-12-05")).toBe(0);
    expect(planWeek("2026-12-06")).toBe(1);
    expect(planWeek("2027-02-27")).toBe(12);
  });

  it("aucun tiret cadratin, aucune mention de JP Coach ni des garçons", () => {
    const all = JSON.stringify(plan) + JSON.stringify(HOOK_BANK);
    expect(all).not.toMatch(/—/);
    expect(all).not.toMatch(/JP Coach|garçon/i);
  });

  it("dès le 14 déc. : les 5 piliers de la stratégie avant-après, chaque semaine (5 / 6 / 4 / 3 / 3)", async () => {
    const { PILLARS, REALIGN_FROM, HOLIDAYS, PROMISE_FROM } = await import("@/lib/content-plan-90");
    expect(PILLARS.reduce((a, p) => a + p.perWeek, 0)).toBe(21);
    expect(PILLARS.reduce((a, p) => a + p.share, 0)).toBe(100);
    for (let w = planWeek("2026-12-20"); w <= 12; w++) {
      const list = plan.filter((p) => p.week === w);
      expect(PILLARS.map((p) => list.filter((x) => x.family === p.family).length)).toEqual(PILLARS.map((p) => p.perWeek));
    }
    // Avant le 14 déc., rien ne change.
    expect(plan.filter((p) => p.date < REALIGN_FROM && p.family === "coulisses" && new Date(`${p.date}T12:00:00Z`).getUTCDay() === 3)).toHaveLength(0);
    // Pendant les Fêtes, rien ne se tourne : la banque du 17 déc. ou les routines du défi filmées par JP le 21 déc.
    for (const p of plan.filter((x) => x.date >= "2026-12-22" && x.date <= HOLIDAYS.to)) expect(["2026-12-17", "2026-12-21"]).toContain(p.shootOn);
    // La promesse de 20 semaines dans le bas de l'entonnoir dès février.
    for (const p of plan.filter((x) => x.date >= PROMISE_FROM && x.funnel === "bas" && x.version === "A")) expect(`${p.title} ${p.hook} ${p.message}`).toMatch(/20 semaines/);
    // Amène ton amie n°1 annoncé avant la semaine du 25 janv.
    expect(plan.some((p) => p.date === "2027-01-17" && /amène ton amie/i.test(p.title))).toBe(true);
  });

  it("section 13 : chaque semaine dès le 14 déc., au moins 5 « elles progressent » et 3 « elles adorent ça »", () => {
    for (let w = planWeek("2026-12-20"); w <= 12; w++) {
      const list = plan.filter((p) => p.week === w);
      expect(list.filter((p) => p.proof === "progres").length).toBeGreaterThanOrEqual(5);
      expect(list.filter((p) => p.proof === "plaisir").length).toBeGreaterThanOrEqual(3);
    }
  });
  it("jamais plus de 2 reels d'essai Instagram par jour, labo des formats compris", async () => {
    const { laboTrialsOn, laboTrials, LABO_FORMATS } = await import("@/lib/labo-formats");
    const days = new Set(plan.map((p) => p.date));
    for (const d of days) expect(plan.filter((p) => p.date === d && p.trialReel).length + laboTrialsOn(d)).toBeLessThanOrEqual(2);
    for (const p of plan.filter((x) => x.trialReel)) expect(p.format).not.toBe("carrousel");
    const trials = laboTrials();
    expect(trials).toHaveLength(30);
    for (const f of LABO_FORMATS) expect(trials.filter((t) => t.format.id === f.id).map((t) => t.trial)).toEqual([1, 2, 3]);
    expect(new Set(trials.map((t) => t.hook)).size).toBe(30);
    expect(trials[0].date).toBe("2026-12-15");
    expect(trials.at(-1)!.date).toBe("2027-01-10");
    // Tout se tourne la semaine du 14 déc. ; JP face caméra le 14 pour F2, F5, F8 et F10.
    for (const f of LABO_FORMATS) expect(["2026-12-14", "2026-12-17"]).toContain(f.shootOn);
    expect(LABO_FORMATS.filter((f) => f.shotBy === "JP").map((f) => f.id)).toEqual(["F2", "F5", "F8", "F10"]);
    // Les crochets du labo ne répètent pas ceux du calendrier.
    const planHooks = new Set(plan.map((p) => p.hook));
    for (const t of trials) expect(planHooks.has(t.hook)).toBe(false);
  });

  it("section 14 : toujours 14 jours d'avance, on compte les jours prêts consécutifs", async () => {
    const { contentReserve, nextShootDay } = await import("@/lib/content-plan-90");
    const rows = [
      { date: "2026-12-14", status: "monte" },
      { date: "2026-12-15", status: "publie" },
      { date: "2026-12-16", status: "idee" },
      { date: "2026-12-17", status: "monte" },
      { date: "2027-02-27", status: "idee" }
    ];
    expect(contentReserve(rows, "2026-12-14")).toEqual({ days: 2, firstGap: "2026-12-16", missing: 1 });
    expect(contentReserve([{ date: "2026-12-14", status: "monte" }], "2026-12-14").days).toBe(14);
    expect(nextShootDay("2026-12-15")).toBe("2026-12-17");
    expect(nextShootDay("2026-12-14")).toBe("2026-12-14");
  });
});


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
  it("refait le 16 déc. 2026 : New Valkyria publie dès le lundi 4 janv. 2027 et monte en volume jusqu'au samedi 27 févr.", async () => {
    const { VERSION_RAMP, versionsOn } = await import("@/lib/content-plan-90");
    expect(PLAN90_START).toBe("2027-01-04");
    expect(PLAN90_END).toBe("2027-02-27");
    expect(VERSION_RAMP.map((r) => [r.from, r.versions])).toEqual([["2027-01-04", 0], ["2027-01-18", 1], ["2027-02-01", 2], ["2027-02-03", 3]]);
    // Rien avant le 18 janv. : le labo des formats publie seul les 2 premières semaines.
    expect(days[0]).toBe("2027-01-18");
    expect(days.at(-1)).toBe(PLAN90_END);
    for (const d of days) expect(plan.filter((p) => p.date === d).map((p) => p.version)).toEqual(["A", "B", "C"].slice(0, versionsOn(d)));
    expect(plan).toHaveLength(14 * 1 + 2 * 2 + 25 * 3);
    // Une seule version = pas un test de crochet : publiée en organique.
    for (const p of plan.filter((x) => versionsOn(x.date) === 1)) expect(p.postKind).toBe("organique");
  });

  it("chaque semaine au volume complet : 21 publications, 9 haut, 9 milieu, 3 bas, au moins 15 tests, 3 reprises du gagnant", () => {
    expect(planProblems(plan)).toEqual([]);
    expect(POSTS_PER_WEEK).toBe(21);
    for (let w = planWeek("2027-02-07"); w <= planWeek(PLAN90_END); w++) {
      const list = plan.filter((p) => p.week === w);
      const b = weekBalance(list);
      expect(list).toHaveLength(21);
      expect([b.haut, b.milieu, b.bas]).toEqual([9, 9, 3]);
      expect(b.essais).toBeGreaterThanOrEqual(MIN_TESTS_PER_WEEK);
      expect(b.gagnants).toBe(3);
    }
    // La montée : 6 et 7 publications du calendrier les semaines du 17 et du 24 janv. (plus le labo), puis 17.
    expect([2, 3, 4].map((w) => plan.filter((p) => p.week === w).length)).toEqual([6, 7, 17]);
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

  it("la règle du gagnant : la version C du mardi, du jeudi et du samedi, dès le jeudi 4 févr.", () => {
    expect(WINNER_FROM).toBe("2027-02-04");
    const winners = plan.filter((p) => p.winnerReuse);
    expect(winners).toHaveLength(11);
    expect(winners.every((p) => p.date >= WINNER_FROM && [2, 4, 6].includes(new Date(`${p.date}T12:00:00Z`).getUTCDay()) && p.version === "C")).toBe(true);
    expect(winners.every((p) => isWinnerReuse(p.title) && p.postKind === "organique")).toBe(true);
    expect(plan.filter((p) => !p.winnerReuse).some((p) => isWinnerReuse(p.title))).toBe(false);
  });

  it("la banque a 163 crochets différents, chacun testé au plus une fois sur une vidéo de sa famille, choisi d'après le sujet", async () => {
    const { pickHook } = await import("@/lib/content-plan-90");
    expect(HOOK_BANK).toHaveLength(163);
    expect(new Set(HOOK_BANK.map((h) => h.text)).size).toBe(163);
    expect(new Set(HOOK_BANK.map((h) => h.id)).size).toBe(163);
    // Les 150 premiers gardent leur numéro : les ajouts sont à la suite.
    expect(HOOK_BANK.slice(150).every((h) => h.family === "coulisses")).toBe(true);
    for (const f of FAMILIES) expect(HOOK_BANK.filter((h) => h.family === f.id).length).toBeGreaterThanOrEqual(10);
    const banked = tests.filter((t) => t.hookId);
    expect(banked).toHaveLength(41);
    expect(new Set(banked.map((t) => t.hookId)).size).toBe(41);
    for (const t of banked) expect(HOOK_BANK.find((h) => h.id === t.hookId)!.family).toBe(t.family);
    // Pas générique (JP, 16 déc. 2026) : le crochet qui partage le plus de mots avec le sujet passe d'abord.
    const queue = HOOK_BANK.filter((h) => h.family === "educatif");
    expect(queue[pickHook(queue, "Changer de rythme, lent lent vite", "Lent, lent, vite.")].text).toMatch(/rythme/i);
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

  it("le seed ajoute tout le calendrier ; les gestes expliqués se tournent aux matins des Fêtes, le reste 2 semaines avant", async () => {
    const { FETES_SHOOT_FOR_POST, HOLIDAY_SHOOT_DAYS } = await import("@/lib/content-plan-90");
    expect(plan90ForSeed()).toHaveLength(plan.length);
    for (const [date, shoot] of Object.entries(FETES_SHOOT_FOR_POST)) {
      expect(HOLIDAY_SHOOT_DAYS).toContain(shoot);
      expect(plan.filter((p) => p.date === date).every((p) => p.shootOn === shoot)).toBe(true);
    }
    // Hors des Fêtes, rien ne se tourne entre le 1er et le 3 janv. ni pendant les congés.
    expect(plan.some((p) => p.shootOn >= "2027-01-01" && p.shootOn <= "2027-01-03")).toBe(false);
    for (const p of plan) expect(p.shootOn <= p.date).toBe(true);
  });

  it("deux jours de tournage par semaine à la rentrée : lundi 4 vidéos (mardi à vendredi), jeudi 3 vidéos (samedi à lundi)", async () => {
    const { HOLIDAY_SHOOT_DAYS } = await import("@/lib/content-plan-90");
    expect(SHOOT_DAYS.map((s) => [s.day, s.videos])).toEqual([[1, 4], [4, 3]]);
    expect(shootDayFor("2027-01-19")).toBe("2027-01-18");
    expect(shootDayFor("2027-01-22")).toBe("2027-01-18");
    expect(shootDayFor("2027-01-23")).toBe("2027-01-21");
    expect(shootDayFor("2027-01-25")).toBe("2027-01-21");
    for (const p of plan) {
      if (HOLIDAY_SHOOT_DAYS.includes(p.shootOn)) continue;
      // Lundi ou jeudi de pratique, ou le vendredi des journées solo pour les entrevues cosy.
      expect([1, 4, 5]).toContain(new Date(`${p.shootOn}T12:00:00Z`).getUTCDay());
    }
  });

  it("les semaines vont du dimanche au samedi", () => {
    expect(planWeek("2027-01-04")).toBe(0);
    expect(planWeek("2027-01-09")).toBe(0);
    expect(planWeek("2027-01-10")).toBe(1);
    expect(planWeek("2027-02-27")).toBe(7);
  });

  it("aucun tiret cadratin, aucune mention de JP Coach ni des garçons", () => {
    const all = JSON.stringify(plan) + JSON.stringify(HOOK_BANK);
    expect(all).not.toMatch(/—/);
    expect(all).not.toMatch(/JP Coach|garçon/i);
  });

  it("les 5 piliers de la stratégie avant-après, chaque semaine au volume complet (5 / 6 / 4 / 3 / 3) ; plus de Valkyria Lab", async () => {
    const { PILLARS, PROMISE_FROM } = await import("@/lib/content-plan-90");
    expect(PILLARS.reduce((a, p) => a + p.perWeek, 0)).toBe(21);
    expect(PILLARS.reduce((a, p) => a + p.share, 0)).toBe(100);
    for (let w = planWeek("2027-02-07"); w <= planWeek(PLAN90_END); w++) {
      const list = plan.filter((p) => p.week === w);
      expect(PILLARS.map((p) => list.filter((x) => x.family === p.family).length)).toEqual(PILLARS.map((p) => p.perWeek));
    }
    // Le Valkyria Lab des familles n'est plus une rubrique de contenu (JP, 16 déc. 2026).
    expect(JSON.stringify(plan)).not.toMatch(/valkyria lab|défi des fêtes/i);
    // La promesse de 20 semaines dans le bas de l'entonnoir dès février.
    for (const p of plan.filter((x) => x.date >= PROMISE_FROM && x.funnel === "bas" && x.version === "A")) expect(`${p.title} ${p.hook} ${p.message}`).toMatch(/20 semaines/);
    // Amène ton amie n°1 annoncé le dimanche avant la semaine du 25 janv.
    expect(plan.some((p) => p.date === "2027-01-24" && /amène ton amie/i.test(p.title))).toBe(true);
  });

  it("section 13 : chaque semaine au volume complet, au moins 5 « elles progressent » et 3 « elles adorent ça »", () => {
    for (let w = planWeek("2027-02-07"); w <= planWeek(PLAN90_END); w++) {
      const list = plan.filter((p) => p.week === w);
      expect(list.filter((p) => p.proof === "progres").length).toBeGreaterThanOrEqual(5);
      expect(list.filter((p) => p.proof === "plaisir").length).toBeGreaterThanOrEqual(3);
    }
  });
  it("jamais plus de 2 reels d'essai Instagram par jour, labo des formats compris", async () => {
    const { laboTrialsOn, laboTrials, LABO_FORMATS, LABO_VERDICTS } = await import("@/lib/labo-formats");
    const { HOLIDAY_SHOOT_DAYS } = await import("@/lib/content-plan-90");
    const trials = laboTrials();
    const all = new Set([...plan.map((p) => p.date), ...trials.map((t) => t.date)]);
    for (const d of all) expect(plan.filter((p) => p.date === d && p.trialReel).length + laboTrialsOn(d)).toBeLessThanOrEqual(2);
    for (const p of plan.filter((x) => x.trialReel)) expect(p.format).not.toBe("carrousel");
    expect(trials).toHaveLength(30);
    for (const f of LABO_FORMATS) expect(trials.filter((t) => t.format.id === f.id).map((t) => t.trial)).toEqual([1, 2, 3]);
    expect(new Set(trials.map((t) => t.hook)).size).toBe(30);
    // Le labo est la première publication : 1 par jour du 4 janv. au 2 févr., verdicts le 5 févr.
    expect(trials[0].date).toBe("2027-01-04");
    expect(trials.at(-1)!.date).toBe("2027-02-02");
    expect(new Set(trials.map((t) => t.date)).size).toBe(30);
    expect(LABO_VERDICTS).toBe("2027-02-05");
    // Les formats de JP se tournent aux matins des Fêtes ; ceux de Will à la rentrée, avant leur 1re publication.
    for (const t of trials) {
      expect(t.shootOn < t.date).toBe(true);
      if (t.format.shotBy !== "Will") expect(HOLIDAY_SHOOT_DAYS).toContain(t.shootOn);
    }
    // Les 2 premières semaines ne demandent que les formats de JP (aucune pratique avant le 4 janv.).
    for (const t of trials.filter((x) => x.date < "2027-01-18")) expect(t.format.shotBy).not.toBe("Will");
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


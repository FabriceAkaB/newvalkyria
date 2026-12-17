import { describe, expect, it } from "vitest";

import { PLAN } from "@/lib/mandalart-plan";
import { AGENT_BLUEPRINTS, JP_PRIORITIES, PROPOSED_AGENTS, SCHEDULED_AGENTS } from "@/lib/agents-blueprint";
import { agentAlerts, agentDayState, contactRewriteProblem, lastDueDay, localClock, type TaskPass } from "@/lib/agents-daily";

// 16 déc. 2026, heure de Montréal (UTC-5).
const at = (local: string) => new Date(`${local}-05:00`);
const daily = { days: [] as number[], dueMinutes: 7 * 60, graceMinutes: 180 };
const pass = (p: Partial<TaskPass>): TaskPass => ({ at: "2026-12-16T12:05:00Z", day: "2026-12-16", step: "fin", ok: true, summary: "3 scripts écrits par Claude", ...p });

describe("heure locale et jour dû", () => {
  it("lit le jour et l'heure de Montréal", () => {
    expect(localClock(at("2026-12-16T21:30:00"))).toEqual({ day: "2026-12-16", minutes: 21 * 60 + 30 });
  });

  it("le jour dû est celui dont l'heure + le délai sont passés", () => {
    expect(lastDueDay(daily, at("2026-12-16T09:59:00"))).toBe("2026-12-15");
    expect(lastDueDay(daily, at("2026-12-16T10:00:00"))).toBe("2026-12-16");
  });

  it("un délai qui passe minuit (21 h + 3 h) se règle le lendemain", () => {
    const soir = { days: [], dueMinutes: 21 * 60, graceMinutes: 180 };
    expect(lastDueDay(soir, at("2026-12-16T23:59:00"))).toBe("2026-12-15");
    expect(lastDueDay(soir, at("2026-12-17T00:00:00"))).toBe("2026-12-16");
  });

  it("rien n'est dû avant le premier jour de la tâche", () => {
    expect(lastDueDay({ ...daily, since: "2026-12-16" }, at("2026-12-16T09:00:00"))).toBeNull();
  });

  it("une tâche du lundi seulement regarde le dernier lundi", () => {
    expect(lastDueDay({ days: [1], dueMinutes: 7 * 60, graceMinutes: 240 }, at("2026-12-16T12:00:00"))).toBe("2026-12-14");
  });
});

describe("état de l'agent du jour", () => {
  const now = at("2026-12-16T12:00:00");
  it("fait quand la tâche de l'app a rangé sa production", () => {
    expect(agentDayState(daily, { now, passes: [pass({})], productions: [] }).status).toBe("fait");
  });
  it("secours quand seul le site a produit (sans IA)", () => {
    const s = agentDayState(daily, { now, passes: [], productions: [{ day: "2026-12-16", summary: "3 scripts (sans IA).", byClaude: false }] });
    expect(s.status).toBe("secours");
    expect(s.detail).toMatch(/secours/);
  });
  it("raté quand rien n'a été produit", () => {
    expect(agentDayState(daily, { now, passes: [pass({ day: "2026-12-15" })], productions: [] }).status).toBe("rate");
  });
  it("commencé quand il a lu son contexte sans rien ranger", () => {
    expect(agentDayState(daily, { now, passes: [pass({ step: "debut" })], productions: [] }).status).toBe("commence");
  });
  it("erreur quand la commande a échoué", () => {
    expect(agentDayState(daily, { now, passes: [pass({ ok: false, summary: "Rapport refusé" })], productions: [] }).status).toBe("erreur");
  });
  it("en pause quand JP l'a arrêté", () => {
    expect(agentDayState(daily, { now, passes: [], productions: [], paused: true }).status).toBe("pause");
  });
  it("alerte seulement pour raté, erreur, commencé et secours", () => {
    const st = (status: any) => ({ status, dueDay: "2026-12-16", label: status, detail: "", lastPass: null, production: null });
    const alerts = agentAlerts([{ name: "A", state: st("fait"), href: "x" }, { name: "B", state: st("rate"), href: "x" }, { name: "C", state: st("pause"), href: "x" }, { name: "D", state: st("secours"), href: "x" }]);
    expect(alerts.map((a) => a.title.split(" :")[0])).toEqual(["B", "D"]);
  });
});

describe("messages des contacts réécrits par l'agent", () => {
  const ok = "Bonjour Julie ! C'est JP de New Valkyria. Léa progresse vraiment bien, elle ose plus en un contre un.";
  it("refuse toute réécriture pour une famille de l'essai (merci seulement)", () => {
    expect(contactRewriteProblem("essai", ok)).toMatch(/essai/);
  });
  it("refuse un prix, un rabais ou un pourcentage", () => {
    expect(contactRewriteProblem("ancienne-famille", `${ok} L'été est à 595 $.`)).toMatch(/prix/);
    expect(contactRewriteProblem("ancienne-famille", `${ok} 25 % de rabais.`)).toMatch(/prix/);
  });
  it("garde « l'essai est gratuit » et les liens du site", () => {
    expect(contactRewriteProblem("famille-actuelle", `${ok} L'essai est gratuit : https://www.newvalkyria.com/inscription/essai?ref=ABC`)).toBeNull();
    expect(contactRewriteProblem("famille-actuelle", `${ok} https://bit.ly/x`)).toMatch(/liens/);
  });
});

describe("agents de chaque jour : cohérents avec le Mandalart et le cahier de charges", () => {
  const codes = new Set(PLAN.pillars.flatMap((p) => p.objectives.flatMap((o) => o.tasks.map((t) => t.code))));
  const objectives = new Set(PLAN.pillars.flatMap((p) => p.objectives.map((o) => o.code)));
  it("chaque tâche, objectif et indicateur cité existe dans le plan", () => {
    const missing = SCHEDULED_AGENTS.flatMap((a) => [
      ...a.mandalart.tasks.filter((c) => !codes.has(c)),
      ...a.mandalart.objectives.filter((c) => !objectives.has(c)),
      ...a.mandalart.kpis.filter((k) => !PLAN.kpis.some((x) => x.id === k))
    ]);
    expect(missing).toEqual([]);
  });
  it("chaque agent sert au moins une tâche de la contrainte n°1 ou est la revue de direction", () => {
    const n1 = new Set(PLAN.constraint?.tasks ?? []);
    const off = SCHEDULED_AGENTS.filter((a) => a.blueprint !== "A11" && !a.mandalart.tasks.some((c) => n1.has(c))).map((a) => a.taskId);
    expect(off).toEqual([]);
  });
  it("chaque agent est rangé dans une case du cahier de charges, comme les agents proposés", () => {
    const ids = new Set(AGENT_BLUEPRINTS.map((b) => b.id));
    expect([...SCHEDULED_AGENTS, ...PROPOSED_AGENTS].filter((a) => !ids.has(a.blueprint))).toEqual([]);
  });
  it("l'heure prévue égale l'expression cron", () => {
    for (const a of SCHEDULED_AGENTS) {
      const [m, h] = a.cron.split(" ").map(Number);
      expect(h * 60 + m, a.taskId).toBe(a.dueMinutes);
    }
  });
  it("chaque agent a ses tâches du jour et ses permissions écrites", () => {
    for (const a of SCHEDULED_AGENTS) {
      expect(a.missions.length, a.taskId).toBeGreaterThan(0);
      expect(a.permissions.length, a.taskId).toBeGreaterThan(0);
    }
  });
  it("les priorités de JP commencent par la contrainte n°1", () => {
    expect(JP_PRIORITIES[0].title).toMatch(/Contrainte n°1/);
    expect(JP_PRIORITIES.some((p) => /imperméable/i.test(p.title))).toBe(true);
    expect(JP_PRIORITIES.some((p) => /liste d'attente/i.test(p.title))).toBe(true);
  });
});

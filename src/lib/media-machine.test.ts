import { describe, expect, it } from "vitest";

import { comboCount, freeDays, isLate, modules, nextCombos, normalizePieces, planDays, planSummary, stepOf, type ModuleInput, type PlanRow } from "@/lib/media-machine";

const row = (x: Partial<PlanRow> = {}): PlanRow => ({ id: "1", title: "Vidéo", hook: null, account: null, status: "idee", publishState: null, shootOn: null, publishOn: "2027-01-11", networks: [], postKind: null, ...x });
const T = "2027-01-10";

describe("la machine : ce qui est planifié", () => {
  it("dit la prochaine étape de chaque vidéo", () => {
    expect([row(), row({ status: "planifie" }), row({ status: "tourne" }), row({ status: "monte" }), row({ status: "monte", publishState: "erreur" }), row({ publishState: "approuve" }), row({ status: "publie" })].map(stepOf)).toEqual(["filmer", "filmer", "monter", "valider", "valider", "partir", "publie"]);
  });
  it("prévient quand une vidéo ne sera pas prête", () => {
    expect(isLate(row({ publishOn: "2027-01-12" }), T)).toBe(true);
    expect(isLate(row({ publishOn: "2027-01-13" }), T)).toBe(false);
    expect(isLate(row({ publishOn: "2027-01-10", publishState: "approuve" }), T)).toBe(false);
    expect(isLate(row({ publishOn: null }), T)).toBe(false);
  });
  it("jour par jour, les tournages et les sorties, sans jour vide", () => {
    const rows = [row({ shootOn: "2027-01-10" }), row({ id: "2", status: "tourne", shootOn: "2027-01-10", publishOn: "2027-01-14" })];
    expect(planDays(rows, T, 7).map((d) => [d.date, d.shoots.length, d.posts.length])).toEqual([["2027-01-10", 1, 0], ["2027-01-11", 0, 1], ["2027-01-14", 0, 1]]);
    expect(planSummary(rows, T, 7)).toMatchObject({ total: 2, filmer: 1, monter: 1, late: 1, last: "2027-01-14" });
  });
});

describe("les 4 modules", () => {
  const base: ModuleInput = { today: T, veilleDay: T, veilleIdeas: 3, scripts: 2, toFilm: 0, waitingOk: 0, contactsToday: 10, contactsDone: 10, hubWaiting: 0, inboxWaiting: 0, publishOn: true, connected: ["YouTube"], missing: [] };
  it("vert seulement si ça tourne vraiment", () => {
    expect(modules(base).map((m) => m.tone)).toEqual(["good", "good", "good", "good"]);
    const off = modules({ ...base, veilleDay: "2027-01-01", toFilm: 4, inboxWaiting: 1, publishOn: false, connected: [] });
    expect(off.map((m) => m.tone)).toEqual(["bad", "warn", "warn", "bad"]);
    for (const m of off) expect(m.fix).toBeTruthy();
    expect(off[0].fact).toContain("9 jours");
  });
  it("ne montre pas la page de JP à la gérante", () => {
    expect(modules({ ...base, hubWaiting: null })[2].fact).not.toContain("ta page");
  });
});

describe("quoi poster", () => {
  const p = normalizePieces({ hooks: [{ level: 1, text: "A un" }, { level: 1, text: "A deux" }, { level: 2, text: "B un" }, { level: 3, text: "C un" }, { level: 3, text: "c UN" }, { level: 9, text: "x" }, { level: 1, text: " " }], bodies: ["corps 1", "corps 2", "corps 1"], calls: ["appel"] });
  it("nettoie et compte les combinaisons", () => {
    expect([p.hooks.length, p.bodies.length, comboCount(p)]).toEqual([4, 2, 8]);
    expect(comboCount(normalizePieces(null))).toBe(0);
  });
  it("une accroche une seule fois, un niveau différent chaque jour", () => {
    const c = nextCombos(p, [], 10);
    expect(c.map((x) => x.hook)).toEqual(["A un", "B un", "C un", "A deux"]);
    expect(c.map((x) => x.body)).toEqual(["corps 1", "corps 2", "corps 1", "corps 2"]);
    expect(nextCombos(p, ["« À un »", null], 10).map((x) => x.hook)).toEqual(["A deux", "B un", "C un"]);
    expect(nextCombos({ ...p, calls: [] }, [], 3)).toEqual([]);
  });
  it("remplit les jours libres sans dépasser le rythme", () => {
    expect(freeDays(["2027-01-11", "2027-01-13", null], "2027-01-11", 1, 3)).toEqual(["2027-01-12", "2027-01-14", "2027-01-15"]);
    expect(freeDays(["2027-01-11"], "2027-01-11", 2, 3)).toEqual(["2027-01-11", "2027-01-12", "2027-01-12"]);
  });
});

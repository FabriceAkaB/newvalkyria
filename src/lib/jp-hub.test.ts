import { describe, expect, it } from "vitest";

import { AGES, comeBackText, contactError, demandOf, emailsOf, funnelOf, GOALS, HELPS, networkParam, nextQuestion, NO_ANSWERS, outcomeOf, OPEN_HELPS, PLAN_OPEN, questionsFor, readHub, readWants, SEGMENT_ORDER, segmentOf, ZONES, type Gender, type HubAnswers, type Who } from "@/lib/jp-hub";

const A = (x: Partial<HubAnswers> = {}): HubAnswers => ({ ...NO_ANSWERS, ...x });
const base = { clientId: "11111111-2222-4333-8444-555555555555", name: "Parent Test", email: "Parent@Exemple.com", phone: "450 555-0100", network: "tiktok" };
const read = (x: object) => readHub({ ...base, ...x } as Record<string, unknown>);
const girl = { help: "groupe", forWhom: "enfant", gender: "fille", age: 10, zone: "rive-nord" } as const;

/** Tous les parcours possibles, de la première question à la fin. */
function* paths(): Generator<HubAnswers> {
  for (const h of HELPS) {
    if (h.id === "collab") { yield A({ help: "collab", message: "Bonjour" }); continue; }
    for (const forWhom of ["moi", "enfant"] as Who[]) for (const gender of ["fille", "gars", "autre"] as Gender[]) for (const age of AGES) for (const z of ZONES) {
      const a = A({ help: h.id, forWhom, gender, age, parentOk: true, goal: h.id === "plan" || h.id === "aide" ? "ballon" : null });
      yield questionsFor(a).includes("zone") ? { ...a, zone: z.id } : a;
    }
  }
}

describe("page de JP Coach", () => {
  it("nom, numéro et courriel d'abord", () => {
    expect(contactError({ name: "", phone: "", email: "" })).toBe("Écris ton nom.");
    expect(contactError({ name: "Al", phone: "450", email: "" })).toBe("Vérifie ton numéro.");
    expect(contactError({ name: "Al", phone: "450 555 0100", email: "a@b" })).toBe("Vérifie ton courriel.");
    expect(contactError({ name: "Al", phone: "+33 6 12 34 56 78", email: "a@b.fr" })).toBeNull();
  });
  it("chaque besoin a sa propre suite de questions", () => {
    expect(questionsFor(A({ help: "collab" }))).toEqual(["help", "message"]);
    expect(questionsFor(A({ help: "plan", forWhom: "moi", gender: "gars", age: 16 }))).toEqual(["help", "forWhom", "gender", "age", "goal"]);
    expect(questionsFor(A({ help: "un-a-un", forWhom: "moi", gender: "gars", age: 16 }))).toEqual(["help", "forWhom", "gender", "age", "zone"]);
    expect(questionsFor(A({ help: "plan", forWhom: "enfant", gender: "fille", age: 10 }))).toEqual(["help", "forWhom", "gender", "age", "goal", "zone"]);
    expect(questionsFor(A({ help: "plan", forWhom: "moi", gender: "gars", age: 12 }))).toContain("parent");
    expect(nextQuestion(A())).toBe("help");
  });
  it("tous les parcours finissent, dans un canal, avec une seule prochaine étape", () => {
    let n = 0;
    for (const a of paths()) {
      n++;
      expect(nextQuestion(a)).toBeNull();
      expect(SEGMENT_ORDER).toContain(segmentOf(a));
      expect(segmentOf(a)).not.toBe("a-trier");
      const o = outcomeOf(a);
      expect(o.title.length).toBeGreaterThan(5);
      // Personne n'arrive au bout sans quelque chose à faire, et jamais l'académie pour un gars ou une adulte.
      expect(o.kind === "merci" || o.kind === "academie" || o.want !== null).toBe(true);
      expect(o.kind === "academie").toBe(segmentOf(a) === "filles-academie");
      expect(o.text).not.toMatch(/\$|garanti/i);
    }
    expect(n).toBeGreaterThan(500);
  });
  it("la fin répond à ce qui a été demandé", () => {
    expect(outcomeOf(A(girl)).title).toBe("Ce groupe existe déjà");
    expect(outcomeOf(A({ ...girl, help: "un-a-un" }))).toMatchObject({ kind: "academie", want: "un-a-un" });
    expect(outcomeOf(A({ ...girl, gender: "gars" }))).toMatchObject({ kind: "liste", want: "groupe" });
    expect(outcomeOf(A({ ...girl, gender: "gars", zone: "ailleurs" }))).toMatchObject({ kind: "distance", want: "distance" });
  });
  it("sans plan pour le moment : personne ne se le fait offrir, et l'aide mène à une réponse de JP", () => {
    expect(OPEN_HELPS.some((h) => h.id === "plan")).toBe(PLAN_OPEN);
    expect(OPEN_HELPS[0].id).toBe("aide");
    expect(questionsFor(A({ help: "aide", forWhom: "moi", gender: "gars", age: 16 }))).toEqual(["help", "forWhom", "gender", "age", "goal", "zone"]);
    expect(outcomeOf(A({ ...girl, help: "aide", goal: "ballon", gender: "gars" }))).toMatchObject({ kind: "merci", want: null });
    expect(outcomeOf(A({ ...girl, help: "aide", goal: "ballon" }))).toMatchObject({ kind: "academie" });
    if (!PLAN_OPEN) for (const h of OPEN_HELPS) expect(`${h.label} ${comeBackText({ contactName: "Alex", network: null, help: h.id })}`).not.toMatch(/plan/i);
  });
  it("les canaux de JP", () => {
    const s = (x: Partial<HubAnswers>) => segmentOf(A({ ...girl, ...x }));
    expect([s({}), s({ gender: "gars" }), s({ age: 16 }), s({ age: 18, gender: "gars" }), s({ zone: "quebec" }), s({ age: 7 })]).toEqual(["filles-academie", "garcons", "juveniles", "adultes", "autres", "autres"]);
  });
  it("gardé dès les coordonnées, même parti avant la première question", () => {
    expect(read({})).toMatchObject({ keep: { segment: "a-trier", done: false, email: "parent@exemple.com", notify: false } });
    expect(read({ email: "parent@exem" })).toMatchObject({ keep: { email: null, phone: "450 555-0100" } });
    expect(read({ email: "", phone: "450" })).toBeNull();
    expect(read({ clientId: "1" })).toBeNull();
  });
  it("fini et canal sont calculés ici ; l'accord ne compte qu'à la fin", () => {
    expect(read({ ...girl, segment: "garcons", done: false })).toMatchObject({ keep: { segment: "filles-academie", done: true } });
    expect(read({ help: "groupe", notify: true, wants: ["groupe"] })).toMatchObject({ keep: { done: false, notify: false, wants: [] } });
    expect(read({ ...girl, gender: "gars", notify: true, wants: ["groupe", "faux"] })).toMatchObject({ keep: { notify: true, wants: ["groupe"] } });
    expect(read({ ...girl, phone: "" })).toMatchObject({ keep: { done: false } });
  });
  it("moins de 14 ans et seul : rien n'est gardé avant les coordonnées du parent", () => {
    expect(read({ help: "plan", forWhom: "moi", gender: "gars", age: 12 })).toEqual({ forget: base.clientId });
    expect(read({ help: "plan", forWhom: "moi", gender: "gars", age: 12, parentOk: true, goal: "ballon" })).toMatchObject({ keep: { done: true, segment: "garcons" } });
    expect(read({ help: "plan", forWhom: "moi", gender: "gars", age: 14, goal: "ballon" })).toMatchObject({ keep: { done: true } });
  });
  it("chaque objectif a un plan qui couvre la semaine, sans promesse ni prix", () => {
    for (const g of GOALS) {
      const days = new Set(g.plan.flatMap((p) => { const n = p.days.match(/\d/g)!.map(Number); return / à /.test(p.days) ? Array.from({ length: n[1] - n[0] + 1 }, (_, i) => n[0] + i) : n; }));
      expect(days.size).toBe(7);
      expect(JSON.stringify(g)).not.toMatch(/\$|garanti/i);
    }
  });
  it("envoi de groupe seulement à ceux qui ont dit « Avertis-moi » ; un mot pour chaque besoin", () => {
    expect(emailsOf([{ email: "a@b.ca", consent: true }, { email: "A@b.ca", consent: true }, { email: "non@b.ca", consent: false }, { email: null, consent: true }])).toBe("a@b.ca");
    const t = [null, ...HELPS.map((h) => h.id)].map((help) => comeBackText({ contactName: "Alex Test", network: "tiktok", help }));
    expect(new Set(t).size).toBe(5);
    for (const x of t) expect(x.startsWith("Salut Alex, c'est JP")).toBe(true);
  });
  it("le chemin d'une visite et la demande par âge et région", () => {
    expect(funnelOf([{ visit: "a", path: "/jp" }, { visit: "a", path: "/jp/commence" }, { visit: "b", path: "/jp" }, { visit: "c", path: "/jp/fini" }])).toEqual({ seen: 3, started: 2, reached: 1, finished: 1 });
    const row = { segment: "garcons" as const, age: 12, zone: "rive-nord", gender: "gars", help: "groupe" as const, wants: readWants(["un-a-un", "faux"]) };
    expect(demandOf([row, row, { ...row, segment: "filles-academie" }])).toMatchObject([{ count: 2, wants: { "un-a-un": 2, groupe: 2, distance: 0 } }]);
    expect(networkParam("<script>")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { AGES, demandOf, emailsOf, funnelOf, GOALS, needsParent, networkParam, readContact, readDraft, readWants, SEGMENT_ORDER, SEGMENTS, segmentOf, ZONES } from "@/lib/jp-hub";

const ok = { clientId: "11111111-2222-4333-8444-555555555555", consent: true, interest: "plan", forWhom: "enfant", firstName: "Test", gender: "fille", age: 10, zone: "rive-nord", goal: "ballon", contactName: "Parent Test", email: "Parent@Exemple.com", network: "tiktok" };
const read = (x: object) => readContact({ ...ok, ...x } as Record<string, unknown>);
const seg = (x: object) => { const r = read(x); return r.ok ? r.value.segment : r.error; };

describe("page de liens de JP Coach", () => {
  it("les trois canaux de JP", () => {
    expect(seg({})).toBe("filles-academie");
    expect(seg({ gender: "gars" })).toBe("garcons");
    expect(seg({ gender: "gars", age: 16 })).toBe("juveniles");
    expect(seg({ gender: "fille", age: 15 })).toBe("juveniles");
  });
  it("les adultes, gars et filles, ont leur canal", () => {
    expect(seg({ age: 18 })).toBe("adultes");
    expect(seg({ age: 18, gender: "gars", zone: "ailleurs", forWhom: "moi" })).toBe("adultes");
  });
  it("le chemin d'une visite et la demande par âge et région", () => {
    expect(funnelOf([{ visit: "a", path: "/jp" }, { visit: "a", path: "/jp/commence" }, { visit: "b", path: "/jp" }, { visit: "c", path: "/jp/fini" }])).toEqual({ seen: 3, started: 2, reached: 1, finished: 1 });
    const row = { segment: "garcons" as const, age: 12, zone: "rive-nord", gender: "gars", wants: readWants(["un-a-un", "faux"]) };
    expect(demandOf([row, row, { ...row, segment: "filles-academie" }])).toEqual([{ age: "11 à 14 ans", zone: "Laurentides, Lanaudière ou Rive-Nord", gender: "Gars", count: 2, wants: { "un-a-un": 2, groupe: 0, distance: 0 } }]);
  });
  it("une fille trop loin ou hors âge ne va pas à l'académie, mais on ne la perd pas", () => {
    expect(seg({ zone: "ailleurs" })).toBe("autres");
    expect(seg({ age: 7 })).toBe("autres");
  });
  it("chaque réponse possible tombe dans un canal connu", () => {
    for (const gender of ["fille", "gars", "autre"] as const) for (const age of AGES) for (const z of ZONES) expect(SEGMENT_ORDER).toContain(segmentOf({ gender, age, zone: z.id }));
    for (const s of SEGMENT_ORDER) expect(SEGMENTS[s].next.length).toBeGreaterThan(20);
  });
  it("moins de 14 ans : c'est le parent qui laisse ses coordonnées", () => {
    expect(needsParent("moi", 13)).toBe(true);
    expect(needsParent("moi", 14)).toBe(false);
    expect(needsParent("enfant", 17)).toBe(true);
    expect(read({ forWhom: "moi", age: 13, firstName: "" }).ok).toBe(false);
    const self = read({ forWhom: "moi", age: 16, firstName: "", contactName: "Alex Test" });
    expect(self.ok && self.value.firstName).toBe("Alex");
  });
  it("rien sans la case cochée, un vrai courriel et toutes les réponses", () => {
    for (const bad of [{ consent: false }, { email: "x@y" }, { age: 99 }, { goal: "rien" }, { zone: "lune" }, { contactName: "" }, { clientId: "1" }]) expect(read(bad).ok).toBe(false);
    const r = read({ segment: "garcons" });
    expect(r.ok && [r.value.segment, r.value.email]).toEqual(["filles-academie", "parent@exemple.com"]);
  });
  it("quelqu'un qui n'a pas fini est gardé dès qu'on peut le joindre", () => {
    const d = (x: object) => readDraft({ ...ok, consent: false, contactName: "", firstName: "", ...x } as Record<string, unknown>);
    expect(d({})).toMatchObject({ email: "parent@exemple.com", contactName: null, segment: "filles-academie" });
    expect(d({ email: "parent@exem", phone: "450 555-0100" })).toMatchObject({ email: null, phone: "450 555-0100" });
    expect(d({ email: "parent@", phone: "450 55" })).toBeNull();
    expect(d({ forWhom: "moi", age: 13 })).toBeNull();
    expect(d({ forWhom: "moi", age: 14 })).not.toBeNull();
    expect(d({ interest: "collab", message: "Bon" })?.segment).toBe("collab");
  });
  it("un club ou une marque écrit un message", () => {
    expect(seg({ interest: "collab", message: "Bonjour JP" })).toBe("collab");
    expect(read({ interest: "collab", message: "" }).ok).toBe(false);
  });
  it("chaque objectif a un plan qui couvre la semaine, sans promesse ni prix", () => {
    for (const g of GOALS) {
      expect(g.plan).toHaveLength(3);
      const days = new Set(g.plan.flatMap((p) => { const n = p.days.match(/\d/g)!.map(Number); return / à /.test(p.days) ? Array.from({ length: n[1] - n[0] + 1 }, (_, i) => n[0] + i) : n; }));
      expect(days.size).toBe(7);
      expect(JSON.stringify(g)).not.toMatch(/\$|garanti/i);
    }
  });
  it("réseau de provenance et courriels sans doublon", () => {
    expect(networkParam("TikTok")).toBe("tiktok");
    expect(networkParam("<script>")).toBeNull();
    expect(emailsOf([{ email: "a@b.ca", draft: false }, { email: "A@b.ca", draft: false }, { email: "c@d.ca", draft: false }, { email: "pas@fini.ca", draft: true }, { email: null, draft: true }])).toBe("a@b.ca, c@d.ca");
  });
});

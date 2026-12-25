import { describe, expect, it } from "vitest";

import { DEFAULT_TERMS } from "@/lib/club-partners";
import { channelStats, parseChannel, partnerKit, potentialGirls, type KitInput } from "@/lib/partner-kit";
import { EMPTY_DRAFT } from "@/lib/partner-trial";

const input: KitInput = { club: "Académie Test", contact: "Alex Roy", link: "https://x.ca/avec/TEST1", page: "https://x.ca/partenaire-club/abc", site: "https://x.ca", code: "TEST1", terms: { ...DEFAULT_TERMS, rateFirst: 0.5, rateNext: 0.5 }, reward: "argent", transfer: true, girls: 111, score: { average: 9.4, families: 66 } };

describe("les filles potentielles, lues dans nos notes", () => {
  it("compte les filles par âge, jamais les garçons", () => {
    const g = potentialGirls([{ on: "2026-12-24", text: "Discussion via Messenger.  Ils ont des catégories garçons U7 à U13.  Ils ont deux filles U8… Une fille U11 et une fille U12." }], [2018])!;
    expect(g.girls.map((x) => [x.label, x.year, x.count, x.came])).toEqual([["U8", 2018, 2, 1], ["U11", 2015, 1, 0], ["U12", 2014, 1, 0]]);
    expect(potentialGirls([{ on: "2026-12-24", text: "Ils ont 12 garçons U8 et 3 gars 2014." }], [])).toBeNull();
  });
  it("pour chaque âge, la note la plus récente fait foi, et l'année de naissance marche aussi", () => {
    const g = potentialGirls([{ on: "2026-12-01", text: "5 filles U9" }, { on: "2027-01-10", text: "Maintenant 3 filles 2016 et 2 nées en 2014" }, { on: "2027-01-12", text: "À rappeler lundi" }, { on: "2026-11-01", text: "9 filles 2016" }], [])!;
    expect(g.on).toBe("2027-01-10");
    expect(g.girls.map((x) => [x.year, x.count])).toEqual([[2017, 5], [2016, 3], [2014, 2]]);
  });
});

describe("un lien par moyen", () => {
  it("chaque message porte le sien", () => {
    const k = partnerKit(input);
    expect(k.sms).toContain("/avec/TEST1?par=texto");
    expect(k.smsReminder).toContain("?par=texto");
    expect(k.photoText).toContain("?par=photo");
    expect(k.family.html).toContain("?par=courriel");
    expect(k.family.html).not.toMatch(/par=(texto|photo)/);
    expect([parseChannel("texto"), parseChannel("pirate"), parseChannel(undefined)]).toEqual(["texto", "autre", "autre"]);
  });
  it("compte la famille pour le moyen qui l'a amenée", () => {
    const lead = (id: string, channel: "texto" | "courriel", done: boolean) => ({ id, parentName: "", email: id, phone: "", createdAt: "2026-12-26", at: "", draft: EMPTY_DRAFT, done, channel, ref: `r${id}` });
    const r = channelStats({ texto: { "2026-12-26": 4, "2025-01-01": 9 }, courriel: { "2026-12-26": 2 } }, [lead("a", "texto", true), lead("b", "texto", false), lead("c", "courriel", false)], new Set(["ra"]), "2026-08-01");
    expect(r.map((x) => [x.id, x.visits, x.leads, x.trials, x.signed])).toEqual([["courriel", 2, 1, 0, 0], ["texto", 4, 2, 1, 1], ["photo", 0, 0, 0, 0], ["site", 0, 0, 0, 0]]);
  });
});

describe("les textes", () => {
  it("les parents savent que la fille change d'académie et que l'académie est partenaire ; aucun montant", () => {
    const k = partnerKit(input);
    expect(k.family.text).toContain("elle continue son soccer avec New Valkyria");
    expect(k.family.text).toContain("reçoit une part de l'inscription");
    expect(k.family.text).toContain("Plus de 100 filles");
    for (const t of [k.family.text, k.sms, k.smsReminder, k.photoText]) expect(t).not.toMatch(/\d\s?\$|50 %/);
    expect(partnerKit({ ...input, transfer: false }).family.text).toContain("Elle reste une joueuse de Académie Test");
    expect(partnerKit({ ...input, girls: null, score: null }).family.text).not.toMatch(/sur 10|déjà entraînées/);
  });
  it("l'académie lit sa part, sans une seule fille ni un nombre de nos notes", () => {
    const k = partnerKit(input);
    expect(k.welcome.text).toContain("50 % de ses inscriptions pendant un an");
    expect(k.welcome.text).toContain(k.sms);
    expect(k.welcome.text).not.toMatch(/U8|potentiel/);
  });
});

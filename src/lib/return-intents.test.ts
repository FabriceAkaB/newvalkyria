import { describe, expect, it } from "vitest";

import { buildDemand, byProgram, shortNames, checkedIn, girlIntents, interestWithDates, parseReturn, referralFamilies, returnSignal, shortName, shortSlot, summerSignal, type DemandSignal } from "@/lib/return-intents";

const g = (name: string, parentEmail: string, program = "TV", priceCents = 100_000) => ({ name, parentEmail, program, priceCents });

describe("joueuses confirmées pour la prochaine saison", () => {
  it("lit Oui / Peut-être / Non", () => {
    expect([parseReturn("Oui"), parseReturn("Peut-être"), parseReturn("non"), parseReturn("")]).toEqual(["oui", "peut-etre", "non", null]);
  });

  it("la réponse la plus récente du parent, pour la fille nommée ; les sœurs non nommées restent sans réponse", () => {
    const list = girlIntents(
      [
        { parentEmail: "A@x.ca", playerNames: "Léa Tremblay", answer: "Non", at: "2026-12-15T10:00:00Z" },
        { parentEmail: "a@x.ca", playerNames: "Léa Tremblay", answer: "Oui", at: "2026-12-16T10:00:00Z" },
        { parentEmail: "b@x.ca", playerNames: null, answer: "Peut-être", at: "2026-12-16T10:00:00Z" }
      ],
      [g("Léa Tremblay", "a@x.ca"), g("Mia Tremblay", "a@x.ca"), g("Zoé Roy", "b@x.ca", "SV", 60_000), g("Ana Li", "c@x.ca")]
    );
    expect(list.map((x) => x.answer)).toEqual(["oui", "sans-reponse", "peut-etre", "sans-reponse"]);
    expect(byProgram(list)).toEqual([
      { program: "SV", oui: 0, peutEtre: 1, non: 0, sansReponse: 0, promisedCents: 0, likelyCents: 30_000 },
      { program: "TV", oui: 1, peutEtre: 0, non: 0, sansReponse: 2, promisedCents: 100_000, likelyCents: 100_000 }
    ]);
  });
});

describe("portrait des familles (sondage du bulletin)", () => {
  it("la réponse la plus récente compte, « 5 et plus » = 5, jamais plus de joueurs que d'enfants", async () => {
    const { familyPortrait, parseCount } = await import("@/lib/return-intents");
    expect(parseCount("5 et plus")).toBe(5);
    expect(parseCount("beaucoup")).toBeNull();
    const p = familyPortrait([
      { parentEmail: "a@x.ca", children: "2", soccer: "1", at: "2026-12-01" },
      { parentEmail: "A@x.ca", children: "3", soccer: "1", at: "2026-12-05" },
      { parentEmail: "b@x.ca", children: "1", soccer: "4", at: "2026-12-02" },
      { parentEmail: "c@x.ca", children: "", soccer: "", at: "2026-12-02" }
    ]);
    expect(p).toMatchObject({ answered: 2, avgChildren: 2, totalChildren: 4, soccerKids: 2, notPlaying: 2, multiKid: 1 });
    expect(p.byChildren.map((b) => b.count)).toEqual([1, 0, 1, 0]);
  });
});

describe("clientes déjà là, projet par projet", () => {
  const LUN = "Le lundi à Rosemère, de 18 h à 20 h 55";
  const MAR = "Le mardi à Saint-Jérôme, de 18 h à 20 h 55";
  const sig = (familyKey: string, playerNames: string | null, s: { bucket: DemandSignal["bucket"]; slots: string[] } | null, at = "2026-12-16T10:00:00Z", source = "Bulletin"): DemandSignal => ({ familyKey, playerNames, bucket: s!.bucket, slots: s!.slots, at, source });
  const project = { key: "valkyria-ete-2027", label: "Valkyria Été", when: "été", slotWord: "Plage", sources: ["Bulletin"], priceCents: 54_900, priceNote: "grille" };

  it("prénom + initiale, plages raccourcies", () => {
    expect([shortName("LINA-ROSE PICHE"), shortName("Rimesse Ben amor"), shortName("béatrice"), shortName("Isabella Batista Maceirinha")]).toEqual(["Lina-Rose P.", "Rimesse B.", "Béatrice", "Isabella B."]);
    const l = shortNames(["Béatrice Pépin", "Béatrice Prévost", "Béatrice Prévost", "Mia Roy"]);
    expect([l.get("Béatrice Pépin"), l.get("Béatrice Prévost"), l.get("Mia Roy")]).toEqual(["Béatrice Pé.", "Béatrice Pr.", "Mia R."]);
    expect(shortSlot("Le dimanche matin à Rosemère, de 9 h à 12 h (comme l'été passé)")).toBe("Dimanche matin à Rosemère, de 9 h à 12 h");
    expect(shortSlot("Family Day Cup : 14 et 15 février 2027 (le lundi 15 est un jour d'école)")).toBe("Family Day Cup : 14 et 15 février 2027");
  });

  it("plage d'été : plage + Oui = sûre, plage + Peut-être = probable, Aucune = non, ancienne liste = probable sans plage", () => {
    expect(summerSignal({ ete_plage: [MAR], retour: "Oui" })).toEqual({ bucket: "sure", slots: ["Mardi à Saint-Jérôme, de 18 h à 20 h 55"] });
    expect(summerSignal({ ete_plage: [LUN], retour: "Peut-être" })?.bucket).toBe("probable");
    expect(summerSignal({ ete_plage: ["Aucune de ces options"], retour: "Oui" })).toEqual({ bucket: "non", slots: [] });
    expect(summerSignal({ projets: ["Valkyria Été", "Tournois"], retour: "Oui" })).toEqual({ bucket: "probable", slots: [] });
    expect(summerSignal({ retour: "Oui" })).toBeNull();
    expect(returnSignal({ retour: "Non" })?.bucket).toBe("non");
    expect(checkedIn(undefined, "x")).toBeNull();
  });

  it("tournoi, voyage : Oui + date = sûre, Oui sans date ou Peut-être = probable, seulement « Aucune » = non", () => {
    expect(interestWithDates("Oui, très intéressée", ["Easter Cup : lundi de Pâques 29 mars 2027 (congé au Québec)"])).toEqual({ bucket: "sure", slots: ["Easter Cup : lundi de Pâques 29 mars 2027"] });
    expect(interestWithDates("Oui", [])?.bucket).toBe("probable");
    expect(interestWithDates("Peut-être", ["Du lundi 8 au mardi 16 mai 2028"])?.bucket).toBe("probable");
    expect(interestWithDates("Oui", ["Aucune de ces périodes"])?.bucket).toBe("non");
    expect(interestWithDates("Non", ["x"])?.bucket).toBe("non");
    expect(interestWithDates("", ["x"])).toBeNull();
  });

  it("une fille comptée une fois (l'autre parent a répondu plus tard), sœurs ensemble, plages et revenu promis", () => {
    const d = buildDemand(
      project,
      [
        sig("a@x.ca", "Léa Roy, Mia Roy", summerSignal({ ete_plage: [LUN, MAR], retour: "Oui" })),
        sig("papa@x.ca", "LEA ROY", summerSignal({ ete_plage: [MAR], retour: "Peut-être" }), "2026-12-17T10:00:00Z"),
        sig("b@x.ca", null, summerSignal({ ete_plage: ["Aucune de ces options"], retour: "Oui" }))
      ],
      [
        { name: "Léa Roy", familyKey: "A@x.ca" },
        { name: "Mia Roy", familyKey: "a@x.ca" },
        { name: "Zoé Li", familyKey: "b@x.ca" },
        { name: "Ana Tremblay", familyKey: "c@x.ca" }
      ]
    );
    expect(d.girls).toEqual({ sure: 1, probable: 1, non: 1, "sans-reponse": 1 });
    expect(d.promisedCents).toBe(54_900);
    expect(d.probableCents).toBe(54_900);
    expect(d.expected).toBe(1);
    expect(d.multiSlot).toBe(1);
    expect(d.slots).toEqual([
      { label: "Mardi à Saint-Jérôme, de 18 h à 20 h 55", sure: ["Mia R. (2 choix)"], probable: ["Léa R."] },
      { label: "Lundi à Rosemère, de 18 h à 20 h 55", sure: ["Mia R. (2 choix)"], probable: [] }
    ]);
    // Mia reste avec sa famille ; Léa suit la réponse la plus récente (papa).
    expect(d.families.map((f) => [f.familyKey, f.bucket, f.girls.map((g) => g.label)])).toEqual([
      ["a@x.ca", "sure", ["Mia R."]],
      ["papa@x.ca", "probable", ["Léa R."]],
      ["b@x.ca", "non", ["Zoé L."]],
      ["c@x.ca", "sans-reponse", ["Ana T."]]
    ]);
  });

  it("réinscription : la plage est le groupe actuel, le prix celui de chaque fille", () => {
    const d = buildDemand(
      { ...project, key: "saison", priceCents: null, slotFromProgram: true },
      [sig("a@x.ca", null, { bucket: "sure", slots: [] })],
      [
        { name: "Léa Roy", familyKey: "a@x.ca", program: "TV", priceCents: 90_000 },
        { name: "Mia Roy", familyKey: "a@x.ca", program: "SV", priceCents: 60_000 }
      ]
    );
    expect(d.promisedCents).toBe(150_000);
    expect(d.slots.map((s) => [s.label, s.sure])).toEqual([["SV", ["Mia R."]], ["TV", ["Léa R."]]]);
    expect(d.families).toHaveLength(1);
  });

  it("parrainage d'été : les familles qui ont dit Oui (réponse la plus récente), avec leur case de l'été", () => {
    const summer = buildDemand(project, [sig("a@x.ca", "Léa Roy", summerSignal({ ete_plage: [LUN], retour: "Oui" }))], [{ name: "Léa Roy", familyKey: "a@x.ca" }]);
    const list = referralFamilies(
      [
        { familyKey: "a@x.ca", playerNames: "Léa Roy", answer: "Oui", at: "2026-12-16T10:00:00Z" },
        { familyKey: "b@x.ca", playerNames: "Zoé Li", answer: "Oui", at: "2026-12-15T10:00:00Z" },
        { familyKey: "b@x.ca", playerNames: "Zoé Li", answer: "Non", at: "2026-12-16T10:00:00Z" },
        { familyKey: "c@x.ca", playerNames: "Ana Tremblay", answer: "Oui", at: "2026-12-16T10:00:00Z" }
      ],
      summer
    );
    expect(list).toEqual([
      { familyKey: "a@x.ca", girls: ["Léa R."], summer: "sure", slots: ["Lundi à Rosemère, de 18 h à 20 h 55"] },
      { familyKey: "c@x.ca", girls: ["Ana T."], summer: "sans-reponse", slots: [] }
    ]);
  });
});

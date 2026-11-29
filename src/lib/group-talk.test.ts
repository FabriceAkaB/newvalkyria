import { describe, expect, it } from "vitest";

import {
  attribute,
  EDUCATOR_ID,
  GROUP_SPEAKER,
  missingChunks,
  sanitizeMarks,
  sanitizeReport,
  sanitizeSegments,
  seqFromPath,
  chunkPath,
  shortName,
  simpleReport,
  stripLastNames,
  transcriptText,
  UNKNOWN_SPEAKER,
  validClientId
} from "@/lib/group-talk";

const names = new Map([
  ["a", "Léa M."],
  ["b", "Zoé T."]
]);

describe("causerie de groupe", () => {
  it("prénom et initiale", () => {
    expect(shortName("LÉA", "Martin")).toBe("Léa M.");
    expect(shortName("lina-rose", "")).toBe("Lina-Rose");
    expect(shortName("", "")).toBe(UNKNOWN_SPEAKER);
  });

  it("donne chaque morceau à la dernière fille touchée, avec la tolérance, et réunit les morceaux qui se suivent", () => {
    const lines = attribute(
      [
        { t: 500, text: "Qu'est-ce que vous avez aimé ?" },
        { t: 4000, text: "J'aimerais plus de matchs" },
        { t: 6000, text: "parce que c'est le fun." },
        { t: 9000, text: "Moi les rondos." },
        { t: 20000, text: "Oui !" }
      ],
      [
        { t: 0, id: EDUCATOR_ID },
        { t: 3000, id: "a" },
        // Touchée 1 s après le début de sa phrase : c'est encore elle.
        { t: 10000, id: "b" }
      ],
      names
    );
    expect(lines.map((l) => l.who)).toEqual(["Éducateur", "Léa M.", "Zoé T."]);
    expect(lines[1].text).toBe("J'aimerais plus de matchs. Parce que c'est le fun.");
    expect(lines[2].text).toBe("Moi les rondos. Oui !");
    expect(attribute([{ t: 0, text: "on a froid" }, { t: 1, text: "oui" }], [], names)[0].text).toBe("on a froid. Oui");
    expect(transcriptText(lines)).toContain("Léa M. : J'aimerais");
  });

  it("sans personne touchée : « Une fille »", () => {
    expect(attribute([{ t: 0, text: "Allo" }], [], names)[0].who).toBe(UNKNOWN_SPEAKER);
  });

  it("nettoie ce qui vient de la tablette", () => {
    expect(sanitizeSegments([{ t: 3, text: "  b " }, { t: -5, text: "a" }, { t: 1, text: "" }, "x"])).toEqual([
      { t: 0, text: "a" },
      { t: 3, text: "b" }
    ]);
    expect(sanitizeMarks([{ t: 1, id: "a" }, { t: 2, id: "inconnue" }, { t: 0, id: EDUCATOR_ID }], new Set(["a"]))).toEqual([
      { t: 0, id: EDUCATOR_ID },
      { t: 1, id: "a" }
    ]);
  });

  it("retire les noms de famille", () => {
    const people = [{ first: "Léa", last: "Martin" }];
    expect(stripLastNames("Léa Martin veut plus de matchs, Martin aussi", people)).toBe("Léa M. veut plus de matchs, M. aussi");
  });

  it("rapport simple : idées, demandes de changement avec le pourquoi", () => {
    const r = simpleReport([
      { who: "Éducateur", id: EDUCATOR_ID, text: "Qu'est-ce qu'on pourrait changer ?" },
      { who: "Léa M.", id: "a", text: "J'aimerais plus de matchs parce que c'est le fun." },
      { who: "Zoé T.", id: "b", text: "Les rondos c'était bien." }
    ]);
    expect(r.ideas).toHaveLength(2);
    expect(r.improvements).toEqual([{ what: "J'aimerais plus de matchs", why: "c'est le fun.", who: ["Léa M."] }]);
    expect(r.decisions).toEqual([{ decision: "Demande : J'aimerais plus de matchs", followUp: "Décider et le dire au groupe à la prochaine causerie" }]);
    expect(r.summary).toContain("2 filles ont parlé");
  });

  it("rapport de Claude : « qui » limité aux filles de la causerie", () => {
    const r = sanitizeReport(
      {
        summary: "Bonne causerie",
        ideas: [
          { who: "Léa", idea: "Plus de matchs" },
          { who: "Toutes", idea: "Musique au gym" },
          { who: "Sophie Tremblay", idea: "Rien" },
          { who: "Zoé T.", idea: "" }
        ],
        improvements: [{ what: "Moins d'attente", why: "On a froid", who: ["zoé t.", "Léa M."] }],
        decisions: [{ decision: "Essayer la musique", followUp: "JP apporte l'enceinte" }, { decision: "" }]
      },
      ["Léa M.", "Zoé T."]
    );
    expect(r?.ideas.map((i) => i.who)).toEqual(["Léa M.", GROUP_SPEAKER, UNKNOWN_SPEAKER]);
    expect(r?.improvements[0].who).toEqual(["Zoé T.", "Léa M."]);
    expect(r?.decisions).toHaveLength(1);
    expect(sanitizeReport(null, [])).toBeNull();
    expect(sanitizeReport({ summary: "", ideas: [] }, [])).toBeNull();
  });

  it("morceaux : chemins, manquants, identifiant", () => {
    expect(chunkPath("t1", 7)).toBe("t1/00007.part");
    expect(seqFromPath("00007.part")).toBe(7);
    expect(seqFromPath("x.webm")).toBeNull();
    expect(missingChunks(4, [0, 2, 2])).toEqual([1, 3]);
    expect(missingChunks(0, [])).toEqual([]);
    expect(validClientId("c-1234567890ab")).toBe(true);
    expect(validClientId("../x")).toBe(false);
  });
});

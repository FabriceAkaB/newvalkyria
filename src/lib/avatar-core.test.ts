import { describe, expect, it } from "vitest";

import {
  AVATAR_THEMES,
  ageAt,
  anonymize,
  avatarBrief,
  avatarMarkdown,
  baselineOf,
  changesSince,
  computeAvatar,
  coverage,
  nameSet,
  normalizeCity,
  PILLAR_THEMES,
  pushSnapshot,
  quoteFor,
  snapshotOf,
  targetOf,
  themeOf,
  type AvatarInput,
  type VoiceInput
} from "@/lib/avatar-core";
import { ICP } from "@/lib/content-machine";
import { PILLARS } from "@/lib/content-plan-90";
import { PARENT_IRRITANTS } from "@/lib/parent-irritants";

const NOW = "2026-12-18T12:00:00.000Z";
const v = (text: string, field = "changement", at = "2026-12-16T12:00:00.000Z", kind: VoiceInput["kind"] = "sondage"): VoiceInput => ({ kind, source: "Sondage du bulletin", field, text, at });

const input = (over: Partial<AvatarInput> = {}): AvatarInput => ({
  now: NOW,
  girls: [
    { dob: "2015-03-01", city: "Prévost", program: "Team Valkyria (démo)" },
    { dob: "2015-06-01", city: "Prevost", program: "Team Valkyria" },
    { dob: "2016-01-10", city: "Stjerome", program: "New Valkyria" },
    { dob: null, city: "Nonspécifié", program: null }
  ],
  voices: [
    v("Avant, Aliss se débarrassait du ballon. Maintenant elle ose en match, sa confiance a changé."),
    v("Elle manquait de confiance et n'osait pas.", "ameliorer"),
    v("Les pratiques finissent trop tard pour son âge.", "irritant", "2026-07-10T12:00:00.000Z", "sondage"),
    v("Ma fille adore ses pratiques, elle a hâte chaque semaine.", "avis", "2026-12-01T12:00:00.000Z", "avis"),
    v("Je veux annuler la pratique de jeudi, c'est trop tard le soir.", "courriel", "2026-12-17T12:00:00.000Z", "courriel")
  ],
  children: [{ kids: "2", soccer: "1" }, { kids: "2", soccer: "2" }, { kids: "5etplus", soccer: "1" }],
  channels: [{ label: "Bouche-à-oreille", inscriptions: 4, trials: 2, details: [] }, { label: "Source inconnue", inscriptions: 80, trials: 0, details: [] }],
  knownSourcePct: 9.1,
  inbox: [{ category: "argent", at: "2026-12-10T12:00:00.000Z" }, { category: "argent", at: "2026-12-11T12:00:00.000Z" }, { category: "plainte", at: "2026-01-01T12:00:00.000Z" }],
  irritants: [{ id: "tard", title: "Les pratiques finissent trop tard", parents: 7, retained: ["Finir à 20 h au plus tard le jeudi."] }],
  names: nameSet(["Aliss Tremblay", "Maman Filles"], ["les filles sont là", "des filles"]),
  ...over
});

describe("les villes et les âges", () => {
  it("réunit les orthographes d'une même ville", () => {
    expect(normalizeCity("Prevost")).toBe("Prévost");
    expect(normalizeCity("Stjerome")).toBe("Saint-Jérôme");
    expect(normalizeCity("St-Hippolyte")).toBe("Saint-Hippolyte");
    expect(normalizeCity("Ste-Marthesurlelac")).toBe("Sainte-Marthe-sur-le-Lac");
    expect(normalizeCity("Nonspécifié")).toBeNull();
    expect(normalizeCity("québec")).toBe("Québec");
  });
  it("calcule l'âge à la date du jour", () => {
    expect(ageAt("2015-12-19", "2026-12-18")).toBe(10);
    expect(ageAt("2015-12-18", "2026-12-18")).toBe(11);
    expect(ageAt(null, "2026-12-18")).toBeNull();
    expect(ageAt("1980-01-01", "2026-12-18")).toBeNull();
  });
});

describe("l'anonymat (Loi 25)", () => {
  it("retire les prénoms et noms, jamais les mots courants", () => {
    const names = nameSet(["Aliss Tremblay", "Jean-Paul Aka", "Marie Filles"], ["les filles", "des filles"]);
    expect(names.has("aliss")).toBe(true);
    expect(names.has("filles")).toBe(false);
    expect(names.has("jean")).toBe(false);
    expect(nameSet(["(à compléter — lien direct NV 16 mercredis)"]).size).toBe(0);
    expect(anonymize("Aliss adore ses pratiques avec les filles et JP", names)).toBe("ma fille adore ses pratiques avec les filles et JP");
    expect(anonymize("notre Aliss est plus confiante", names)).toBe("notre fille est plus confiante");
    expect(anonymize("le ballon d'Aliss", names)).toBe("le ballon d'ma fille");
    expect(anonymize("écrivez à papa@exemple.com ou au 450 555-1234", names)).toBe("écrivez à [courriel] ou au [numéro]");
  });
  it("coupe une longue phrase autour du mot trouvé", () => {
    const long = `${"Elle a fait beaucoup de choses cet automne avec ses amies du club et de l'école ".repeat(3)}et surtout elle a repris confiance en match.`;
    const q = quoteFor(long, themeOf("confiance")!, 120)!;
    expect(q).toContain("confiance");
    expect(Array.from(q).length).toBeLessThanOrEqual(121);
    expect(q.startsWith("…")).toBe(true);
  });
});

describe("l'avatar calculé", () => {
  it("compte les filles, les âges, les villes et les enfants, sans inventer", () => {
    const a = computeAvatar(input());
    expect(a.girls).toBe(4);
    expect(a.ages.known).toBe(3);
    expect(a.cities[0]).toEqual({ label: "Prévost", count: 2 });
    expect(a.cities.map((c) => c.label)).not.toContain("Nonspécifié");
    expect(a.programs.find((p) => p.label === "Team Valkyria")?.count).toBe(2);
    expect(a.children.kids[0]).toEqual({ label: "2", count: 2 });
    expect(a.children.kids.map((k) => k.label)).toContain("5 et plus");
    expect(a.inbox).toEqual([{ label: "Argent et paiements", count: 2 }]);
    expect(a.who).toContain("Prévost");
    expect(a.who).toContain("bouche-à-oreille");
  });
  it("range chaque voix par thème, avec sa douleur ou son désir et des mots anonymes", () => {
    const a = computeAvatar(input());
    const conf = a.themes.find((t) => t.id === "confiance")!;
    expect(conf.mentions).toBe(2);
    expect(conf.painMentions).toBe(2);
    expect(conf.desireMentions).toBe(1);
    expect(conf.recent).toBe(2);
    expect(conf.quotes.every((q) => !/Aliss/.test(q.text))).toBe(true);
    const tard = a.themes.find((t) => t.id === "tard")!;
    expect(tard.mentions).toBe(2);
    expect(tard.bySource.courriel).toBe(1);
    // Un courriel compte, mais n'est jamais cité.
    expect(tard.quotes.some((q) => /annuler/.test(q.text))).toBe(false);
    // Le frein prend la solution retenue par JP dans Problèmes des parents.
    expect(tard.irritantParents).toBe(7);
    expect(tard.reply).toBe("Finir à 20 h au plus tard le jeudi.");
    expect(a.themes.find((t) => t.id === "plaisir")!.bySource.avis).toBe(1);
  });
  it("laisse « — » quand une donnée manque", () => {
    const a = computeAvatar(input({ girls: [], children: [], channels: [], knownSourcePct: null }));
    expect(a.facts.find((f) => f.label === "Filles inscrites cette saison")!.value).toBe("—");
    expect(a.facts.find((f) => f.label === "Âge le plus fréquent")!.value).toBe("—");
    expect(a.facts.find((f) => f.label === "Enfants dans la famille")!.value).toBe("—");
  });
});

describe("ce qui a changé", () => {
  it("compare à l'instantané d'il y a au moins 7 jours", () => {
    const a = computeAvatar(input());
    const old = { day: "2026-12-08", voices: 1, girls: 2, counts: { confiance: 0, tard: 1 }, topCity: "Laval" };
    const history = pushSnapshot(pushSnapshot([old, { ...old, day: "2026-12-15" }], snapshotOf(a)), snapshotOf(a));
    expect(history.filter((h) => h.day === "2026-12-18")).toHaveLength(1);
    const base = baselineOf(history, "2026-12-18")!;
    expect(base.day).toBe("2026-12-08");
    const changes = changesSince(a, base, [{ source: "Sondage du bulletin", count: 3 }]).map((c) => c.text);
    expect(changes[0]).toContain("3 nouvelles voix");
    expect(changes.some((t) => t.includes("Prévost devient notre première ville"))).toBe(true);
    expect(changes.some((t) => t.includes("« La confiance » : +2"))).toBe(true);
  });
  it("dit que c'est le premier calcul sans historique", () => {
    expect(changesSince(computeAvatar(input()), null, [])[0].text).toContain("Premier calcul");
  });
});

describe("ce que lisent les agents et les scripts", () => {
  it("garde la fiche du 16 déc. tant qu'il y a trop peu de voix", () => {
    const b = avatarBrief(computeAvatar(input()), ICP);
    expect(b.source).toBe("fiche");
    expect(b.pains).toEqual([...ICP.pains]);
  });
  it("donne l'avatar vivant avec les mots des parents dès qu'il y a assez de voix", () => {
    const many = Array.from({ length: 12 }, (_, i) => v(`Elle manquait de confiance, elle n'osait pas (${i}).`, "changement"));
    const b = avatarBrief(computeAvatar(input({ voices: many })), ICP);
    expect(b.source).toBe("vivant");
    expect(b.pains[0]).toContain("confiance");
    expect(b.themes[0].motsDesParents.length).toBeGreaterThan(0);
    expect(b.regle).toContain("Vise :");
  });
  it("trouve ce qu'un script vise, d'abord par « Vise : »", () => {
    expect(targetOf("Vise : La confiance. Accroche sur les touches de ballon")?.id).toBe("confiance");
    expect(targetOf("Ta fille se débarrasse du ballon dès qu'on la presse ?")?.id).toBe("confiance");
    expect(targetOf("Les pratiques à Prévost : fini le trafic sur la 15")?.id).toBe("distance");
    expect(targetOf("")).toBeNull();
  });
  it("montre les douleurs fortes sans contenu prévu", () => {
    const a = computeAvatar(input());
    const c = coverage([{ title: "x", text: "Ta fille n'ose pas en match ?", kind: "Calendrier" }, { title: "y", text: "Recette de crêpes", kind: "Calendrier" }], a);
    expect(c.total).toBe(2);
    expect(c.targeted).toBe(1);
    expect(c.byTheme.find((t) => t.id === "confiance")!.content).toBe(1);
    expect(c.gaps.map((g) => g.id)).toContain("tard");
    expect(c.gaps.map((g) => g.id)).not.toContain("confiance");
  });
  it("relie chaque pilier du calendrier et chaque problème des parents à un thème qui existe", () => {
    for (const p of PILLARS) expect(PILLAR_THEMES[p.id], p.id).toBeTruthy();
    const ids = new Set(AVATAR_THEMES.map((t) => t.id));
    for (const list of Object.values(PILLAR_THEMES)) for (const id of list) expect(ids.has(id), id).toBe(true);
    const irritants = new Set(PARENT_IRRITANTS.map((i) => i.id));
    for (const t of AVATAR_THEMES) for (const id of t.irritants ?? []) expect(irritants.has(id), id).toBe(true);
  });
  it("écrit la section des chiffres vivants du récit", () => {
    const md = avatarMarkdown(computeAvatar(input()));
    expect(md).toContain("## 7. Les chiffres vivants");
    expect(md).not.toContain("Aliss");
  });
});

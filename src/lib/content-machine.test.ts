import { describe, expect, it } from "vitest";

import {
  buildDailyContacts,
  captionFor,
  contactMessage,
  CONTENT_AGENTS,
  draftScripts,
  isRegistered,
  learnFrom,
  nextGoodSlot,
  normalizeMagnet,
  pickReferences,
  publishBlockers,
  replyIntent,
  sanitizeDraft,
  suggestReply,
  torontoDay,
  torontoIso,
  type ContactCandidate,
  type LearnRow,
  type ScriptContext
} from "@/lib/content-machine";

const ctx = (over: Partial<ScriptContext> = {}): ScriptContext => ({
  day: "2026-12-11",
  hooks: [
    { hookId: "C014", text: "Pourquoi elle voulait une équipe juste de filles.", family: "histoires", funnel: "milieu" },
    { hookId: "C031", text: "Ce que les meilleures font avant de recevoir le ballon.", family: "educatif", funnel: "haut" },
    { hookId: "C036", text: "Pied faible ? Voici le truc.", family: "educatif", funnel: "haut" }
  ],
  references: [
    { username: "footie.elite", permalink: "https://instagram.com/p/a", caption: "3 drills to fix your weak foot", mediaType: "Reel", times: 6.2, metric: "views" },
    { username: "footie.elite", permalink: "https://instagram.com/p/b", caption: "Ball mastery daily", mediaType: "Reel", times: 2.4, metric: "views" }
  ],
  practice: { group: "Filles 2016-2017", theme: "Aide au porteur", exercises: ["Rondo 4c1", "3c2 : aide, puis joue devant"] },
  learnings: null,
  ...over
});

describe("scénariste", () => {
  it("prend d'abord les idées à 5 fois la normale, sinon 2 fois", () => {
    expect(pickReferences([{ times: 6 }, { times: 2.5 }, { times: 1.4 }]).picked).toEqual([{ times: 6 }]);
    expect(pickReferences([{ times: 3 }, { times: 1.4 }])).toEqual({ picked: [{ times: 3 }], target: 2 });
  });

  it("écrit 3 scripts accroche × corps × appel avec les crochets C0xx et la pratique du jour", () => {
    const s = draftScripts(ctx());
    expect(s).toHaveLength(3);
    expect(s.map((x) => x.hookId)).toEqual(["C014", "C031", "C036"]);
    expect(new Set(s.map((x) => x.cta)).size).toBe(3);
    expect(s[0].body).toContain("Rondo 4c1");
    expect(s[0].body).toContain("Aide au porteur");
    expect(s[0].angle).toContain("@footie.elite");
    expect(s[0].inspiration?.kind).toBe("reference");
    expect(s[1].inspiration?.kind).toBe("pratique");
    expect(s.every((x) => x.shots.includes("jamais les garçons"))).toBe(true);
    expect(s.every((x) => x.caption.length <= 2200 && x.caption.includes("#soccerfeminin"))).toBe(true);
  });

  it("commence par l'appel et le format qui ont gagné hier", () => {
    const s = draftScripts(ctx({ learnings: { day: "2026-12-10", sample: 4, by: "retention", bestFamily: null, bestCta: "dm", bestFormat: "titres-animes", winnerHook: null, rules: [], top: [] } }));
    expect(s[0].cta).toBe("dm");
    expect(s[0].format).toBe("titres-animes");
  });

  it("marche sans pratique, sans référence et sans crochet", () => {
    const s = draftScripts(ctx({ hooks: [], references: [], practice: null }));
    expect(s).toHaveLength(3);
    expect(s[0].hook).toMatch(/ballon/);
  });

  it("vise une douleur de l'avatar vivant et la nomme dans « angle » (« Vise : … »)", () => {
    const avatar = {
      who: "Le parent d'une fille de 10 ou 11 ans, qui habite Prévost",
      targets: [
        { id: "confiance", label: "La confiance", text: "Elle manque de confiance : elle n'ose pas", mot: "Elle se débarrasse du ballon dès qu'on la presse." },
        { id: "technique", label: "La technique et le ballon", text: "Elle touche peu le ballon", mot: null }
      ]
    };
    const s = draftScripts(ctx({ avatar }));
    expect(s.every((x) => x.angle.startsWith("Vise : "))).toBe(true);
    expect(s.every((x) => x.target)).toBe(true);
    // « Pied faible ? » parle de technique : le script prend la douleur qui va avec son crochet.
    expect(s[2].target).toBe("technique");
    expect(s[0].body).toContain("Elle se débarrasse du ballon");
    expect(s[0].angle).toContain("Prévost");
    // Sans avatar vivant : les douleurs de la fiche du 16 déc.
    expect(draftScripts(ctx()).every((x) => x.target && x.angle.startsWith("Vise : "))).toBe(true);
    // Le script de Claude garde ce qu'il dit viser.
    expect(sanitizeDraft({ angle: "Vise : Le plaisir. Idée de la veille." }, s[0]).target).toBe("plaisir");
  });

  it("nettoie un script écrit par Claude et garde le brouillon pour ce qui manque", () => {
    const base = draftScripts(ctx())[0];
    const s = sanitizeDraft({ hook: "  Nouvelle accroche  ", cta: "nimporte", hookId: "X1", body: "" }, base);
    expect(s.hook).toBe("Nouvelle accroche");
    expect(s.cta).toBe(base.cta);
    expect(s.hookId).toBe(base.hookId);
    expect(s.body).toBe(base.body);
  });

  it("la légende finit par l'appel et les mots-clics", () => {
    const c = captionFor({ hook: "Accroche", cta: "ete" });
    expect(c.startsWith("Accroche")).toBe(true);
    expect(c).toContain("Commente ÉTÉ");
  });
});

describe("publicateur", () => {
  const ready = {
    now: new Date("2026-12-14T20:00:00Z"),
    publishEnabled: true,
    metaConnected: true,
    videoPath: "x/1.mp4",
    caption: "Légende",
    publishAt: "2026-12-14T17:00:00Z",
    approvedAt: "2026-12-13T12:00:00Z",
    consentCheckedAt: "2026-12-13T12:00:00Z",
    state: "approuve"
  };

  it("publie un reel approuvé dont l'heure est arrivée", () => {
    expect(publishBlockers(ready)).toEqual([]);
  });

  it("ne publie jamais avant le 14 décembre 2026, ni sans l'interrupteur, ni sans le clic de JP", () => {
    expect(publishBlockers({ ...ready, now: new Date("2026-12-13T20:00:00Z"), publishAt: "2026-12-13T17:00:00Z" }).join(" ")).toMatch(/14 décembre/);
    expect(publishBlockers({ ...ready, publishEnabled: false }).join(" ")).toMatch(/permission/);
    expect(publishBlockers({ ...ready, approvedAt: null }).join(" ")).toMatch(/approuvé/);
    expect(publishBlockers({ ...ready, publishAt: "2026-12-15T17:00:00Z" }).join(" ")).toMatch(/pas arrivée/);
    expect(publishBlockers({ ...ready, state: "publie" }).join(" ")).toMatch(/Déjà/);
    expect(publishBlockers({ ...ready, consentCheckedAt: null }).join(" ")).toMatch(/autorisation photo/);
  });

  it("propose la prochaine bonne heure, jamais avant le 14 décembre", () => {
    const slot = nextGoodSlot(new Date("2026-12-10T15:00:00Z"));
    expect(torontoDay(slot)).toBe("2026-12-14");
    expect(slot).toBe(torontoIso("2026-12-14", 7));
    expect(nextGoodSlot(new Date("2026-12-14T12:05:00Z"), [torontoIso("2026-12-14", 12)])).toBe(torontoIso("2026-12-14", 19));
  });

  it("convertit l'heure de Montréal (hiver et été)", () => {
    expect(torontoIso("2026-12-14", 7)).toBe("2026-12-14T12:00:00.000Z");
    expect(torontoIso("2027-06-14", 7)).toBe("2027-06-14T11:00:00.000Z");
  });
});

describe("apprentissage", () => {
  const row = (over: Partial<LearnRow>): LearnRow => ({ title: "t", hook: "Accroche courte ?", family: "educatif", cta: "essai", format: "pieds-ballon", publishOn: "2026-12-15", views: 100, retention: null, ...over });

  it("n'invente rien sans données", () => {
    const l = learnFrom([], "2026-12-20");
    expect(l.sample).toBe(0);
    expect(l.rules).toEqual([]);
    expect(l.by).toBeNull();
  });

  it("juge par la rétention dès que 2 reels l'ont, et compare les groupes d'au moins 2", () => {
    const l = learnFrom(
      [
        row({ family: "educatif", cta: "dm", format: "titres-animes", retention: 60 }),
        row({ family: "educatif", cta: "dm", format: "titres-animes", retention: 50 }),
        row({ family: "preuve", cta: "essai", format: "pieds-ballon", retention: 20, hook: "Une phrase affirmative assez longue pour compter plus de neuf mots ici." }),
        row({ family: "preuve", cta: "essai", format: "pieds-ballon", retention: 30, hook: "Une autre phrase affirmative assez longue pour compter plus de neuf mots." }),
        row({ publishOn: "2026-11-01", retention: 99 })
      ],
      "2026-12-20"
    );
    expect(l.by).toBe("retention");
    expect(l.sample).toBe(4);
    expect(l.bestFamily).toBe("educatif");
    expect(l.bestCta).toBe("dm");
    expect(l.bestFormat).toBe("titres-animes");
    expect(l.rules.some((r) => r.includes("question"))).toBe(true);
    expect(l.top[0].score).toBe(60);
  });
});

describe("communauté", () => {
  it("reconnaît l'intention", () => {
    expect(replyIntent("ÉTÉ")).toBe("ete");
    expect(replyIntent("C'est combien ?")).toBe("prix");
    expect(replyIntent("Vous êtes où à Blainville ?")).toBe("horaire_lieu");
    expect(replyIntent("Wow bravo 🔥")).toBe("merci");
    expect(replyIntent("Pour mon fils aussi ?")).toBe("garcon");
    expect(replyIntent("Quelle arnaque")).toBe("negatif");
  });

  it("ne donne jamais de prix et laisse JP répondre aux commentaires délicats", () => {
    for (const k of ["commentaire", "message"] as const) {
      const r = suggestReply("prix", "maman", k)!;
      expect(r).not.toMatch(/\d+\s?\$/);
      expect(r).toMatch(/essai/i);
    }
    expect(suggestReply("negatif", "x", "commentaire")).toBeNull();
    expect(suggestReply("merci", "@julie", "commentaire")).toBe("@julie Merci 💜");
  });
});

describe("contacts du jour", () => {
  const c = (key: string, kind: ContactCandidate["kind"], email: string | null, girl = key): ContactCandidate => ({ key, kind, girl, lastName: "Test", parentName: "Julie Roy", parentEmail: email, parentPhone: null, context: "" });

  it("vérifie la joueuse par le nom ou par le courriel + prénom", () => {
    const paid = [{ firstName: "Léa", lastName: "Côté", parentEmail: "a@x.ca" }];
    expect(isRegistered({ girl: "Lea", lastName: "Cote", parentEmail: "autre@x.ca" }, paid)).toBe(true);
    expect(isRegistered({ girl: "Léa", lastName: null, parentEmail: "A@x.ca" }, paid)).toBe(true);
    expect(isRegistered({ girl: "Emma", lastName: null, parentEmail: "a@x.ca" }, paid)).toBe(false);
  });

  it("respecte les quotas, complète avec les autres, retire les familles contactées et les doublons", () => {
    const list = [
      ...Array.from({ length: 6 }, (_, i) => c(`a${i}`, "famille-actuelle", `a${i}@x.ca`)),
      c("e1", "essai", "e1@x.ca"),
      c("p1", "prospect", "p1@x.ca"),
      c("p2", "prospect", "a0@x.ca"),
      c("k1", "christine", null, "Zoé")
    ];
    const out = buildDailyContacts(list, new Set(["e1@x.ca"]), "2026-12-11");
    expect(out.filter((x) => x.kind === "famille-actuelle").length).toBeGreaterThanOrEqual(3);
    expect(out.some((x) => x.key === "e1")).toBe(false);
    expect(out.filter((x) => x.parentEmail === "a0@x.ca").length).toBeLessThanOrEqual(1);
    expect(out.length).toBeLessThanOrEqual(10);
    expect(out.find((x) => x.key === "k1")?.message).toMatch(/Christine/);
  });

  it("à une famille de l'essai : un merci seulement, jamais d'offre ni de prix", () => {
    const m = contactMessage(c("e", "essai", "e@x.ca", "Léa"));
    expect(m).toMatch(/Merci d'être venus/);
    expect(m).not.toMatch(/\$|prix|offre|rabais|inscri/i);
  });
});

describe("aimant à prospects", () => {
  it("exige un courriel valide", () => {
    expect(normalizeMagnet({ parentEmail: "pas-un-courriel" }).ok).toBe(false);
    const ok = normalizeMagnet({ parentEmail: " Julie@X.ca ", girlFirstName: " Léa ", birthYear: "2016" });
    expect(ok).toEqual({ ok: true, value: { parentEmail: "julie@x.ca", girlFirstName: "Léa", birthYear: 2016, parentName: null } });
  });
});

describe("agents", () => {
  it("chaque agent a ses heures et l'écran où le voir", () => {
    expect(CONTENT_AGENTS.map((a) => a.id)).toEqual(["scenariste", "publicateur", "apprentissage", "communaute", "contacts", "monteur", "multi-reseaux", "vigie", "veille", "gardien", "rapport", "recycleur", "pubs"]);
    expect(CONTENT_AGENTS.every((a) => a.where.startsWith("/admin/"))).toBe(true);
  });
});

describe("règle des 100", () => {
  it("les contacts du jour comptent comme messages", async () => {
    const { hundredProgress } = await import("@/lib/content-machine");
    const p = hundredProgress({ commentaire: 20, reponse: 5, message: 30 }, 10);
    expect(p.total).toBe(65);
    expect(p.byKind.message).toBe(40);
    expect(p.left).toBe(35);
    expect(hundredProgress(null, 0).pct).toBe(0);
  });
});

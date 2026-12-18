/** La machine à contenu et à premiers clients (JP, 10 déc. 2026). D'après le reel de @neofromone (Claude cherche les
 *  vidéos qui font 5 fois la normale, réécrit chaque idée pour UN client idéal précis, publie en reels d'essai montrés
 *  aux non-abonnés, apprend de leurs statistiques) et $100M Leads d'Alex Hormozi (contacts chauds chaque jour, aimant
 *  à prospects). Règles pures, testées (content-machine.test.ts). Base : content-machine-repo.ts.
 *
 *  Cinq agents, tous en mode assistant : rien ne part sans le clic de JP (ou de la gérante pour la communauté).
 *  - Scénariste (7 h) : 3 scripts accroche × corps × appel par jour, rangés dans jp_video_shoots (série « scenariste »).
 *  - Publicateur : reel d'essai Instagram (trial_params) préparé (vidéo, légende, heure), publié après l'approbation.
 *  - Apprentissage (21 h) : ce qui retient le mieux, qui nourrit le scénariste du lendemain.
 *  - Communauté : une réponse préparée pour chaque commentaire et message privé.
 *  - Contacts du jour : 10 familles à joindre avec un message prêt à copier. */

import { targetOf } from "@/lib/avatar-core";
import { CTA } from "@/lib/shooting-guide-core";
import { MAX_TRIAL_REELS_PER_DAY } from "@/lib/labo-formats";

/* ── Les dates qui ne bougent pas ─────────────────────────────────────── */

/** Rien ne se publie avant le lundi 14 déc. 2026 (JP commence à filmer cette semaine-là). */
export const NO_PUBLISH_BEFORE = "2026-12-14";
export const SCRIPT_SERIES = "scenariste";
export const SCRIPTS_PER_DAY = 3;
export const CONTACTS_PER_DAY = 10;
/** Une famille contactée ne revient pas dans la liste avant 21 jours. */
export const CONTACT_COOLDOWN_DAYS = 21;
/** Neo vise 5 fois la normale d'un compte ; on prend 2 fois si rien n'atteint 5 (comme « Ce qui cartonne »). */
export const TARGET_TIMES = 5;
export const FALLBACK_TIMES = 2;
export const CAPTION_MAX = 2200;

export const torontoDay = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const DAY_MS = 86_400_000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/* ── Le client idéal (spécifique plutôt que général) ──────────────────── */

/** Avatar complet, tiré des sondages des parents (16 déc. 2026) : docs/marketing/avatar-client.md. */
export const ICP = {
  who: "La maman d'une fille de 9 à 12 ans qui joue déjà dans un club de ville des Laurentides (FC Boréal, Revolution…) et à qui ce club ne suffit plus",
  where: "Prévost, Saint-Jérôme, Saint-Colomban, Saint-Hippolyte, Boisbriand, Saint-Eustache, Blainville, Sainte-Thérèse",
  pains: [
    "son progrès avec le club est trop lent : trop d'écart de niveau dans l'équipe, elle s'ennuie",
    "elle manque de confiance : elle se débarrasse du ballon, n'ose pas en match",
    "elle touche peu le ballon, les pratiques du club ne suffisent pas",
    "elle a besoin de défis, d'être poussée, sinon elle plafonne",
    "elle veut monter dans une équipe supérieure (AA, compétitif) sans savoir comment"
  ],
  desires: [
    "une fille confiante qui ose : elle affronte au lieu de se débarrasser du ballon, elle lève la tête",
    "voir le progrès pour vrai, avec des preuves (vidéos, bulletin, commentaires)",
    "un milieu sérieux, juste pour les filles, « structuré et sans niaisage », avec des filles de son niveau",
    "qu'elle adore ça et reprenne goût de pratiquer à la maison",
    "des coachs qui la connaissent et veulent la faire progresser"
  ],
  objections: [
    "c'est loin, le trafic sur la 15 (répondre : Prévost et Saint-Jérôme)",
    "on a déjà les pratiques du club (répondre : en plus du club, une séance par semaine possible)",
    "l'heure est tard pour son âge",
    "le groupe est gros, le niveau est mêlé (répondre : groupes par niveau, un ballon par fille)",
    "c'est un peu cher (répondre : la preuve en vidéo)"
  ],
  words: [
    "ta fille", "confiance", "elle ose", "se débarrasse du ballon", "son club ne suffit plus", "des défis",
    "un ballon dans les pieds tout le temps", "structuré et sans niaisage", "juste pour les filles", "dans les Laurentides"
  ]
} as const;

/* ── Les formats sans visage d'abord ──────────────────────────────────── */

export type FacelessFormat = "texte-ecran" | "pieds-ballon" | "titres-animes" | "voix-off";

export const FACELESS_FORMATS: { id: FacelessFormat; label: string; how: string }[] = [
  { id: "pieds-ballon", label: "Pieds et ballon seulement", how: "Plans serrés des pieds et du ballon, à hauteur du sol ; aucun visage. Texte de l'accroche à l'écran dès la 1re seconde." },
  { id: "texte-ecran", label: "Texte à l'écran sur la pratique", how: "Plan large de la pratique, de dos ou de loin (aucune fille reconnaissable sans autorisation), gros texte blanc au centre." },
  { id: "titres-animes", label: "Gros titres animés", how: "Aucun enfant à l'image : fond Nuit, gros titres en Valkyria Rune, un mot clé par écran (parfait sans autorisation)." },
  { id: "voix-off", label: "Voix off de JP", how: "La voix de JP sur des plans de pieds et de cônes ; on ne voit personne." }
];
/** Loi 25 (JP, 10 déc. 2026) : presque aucune fille n'a l'autorisation photo. Aucun visage reconnaissable d'une fille
 *  sans autorisation, jamais : le scénariste écrit sans visage, et JP coche cette phrase avant d'approuver un reel. */
export const CONSENT_RULE =
  "Aucune fille n'est reconnaissable dans la vidéo (ni visage, ni nom, ni numéro, ni voix), sauf celles qui ont l'autorisation photo.";
export const CONSENT_SHOTS = "pieds et ballon, plans larges de haut ou de dos, voix de JP, tableau, cônes, texte à l'écran";

export const formatLabel = (id: string | null | undefined) => FACELESS_FORMATS.find((f) => f.id === id)?.label ?? "Sans visage";

/* ── Les 3 appels (un seul geste chaque fois, fiche Hormozi 01) ──────── */

export type CtaId = "essai" | "ete" | "dm";
export const CTAS: { id: CtaId; text: string; caption: string }[] = [
  { id: "essai", text: `${CTA} de ta fille : lien dans la bio.`, caption: "Réserve l'essai gratuit de ta fille : lien dans la bio." },
  { id: "ete", text: "Commente ÉTÉ et je t'envoie les dates des camps d'été 2027.", caption: "Commente ÉTÉ et on t'envoie les dates des camps d'été 2027." },
  { id: "dm", text: "Écris-nous ESSAI en message privé.", caption: "Écris-nous ESSAI en message privé et on te garde une place." }
];
export const ctaOf = (id: string | null | undefined) => CTAS.find((c) => c.id === id) ?? CTAS[0];

/* ── Ce que le scénariste reçoit ─────────────────────────────────────── */

export interface ReferenceIdea {
  username: string;
  permalink: string | null;
  caption: string | null;
  mediaType: string | null;
  times: number;
  metric: "views" | "likes";
}

export interface PracticeIdea {
  group: string;
  theme: string | null;
  exercises: string[];
}

export interface HookIdea {
  hookId: string;
  text: string;
  family: string | null;
  funnel: string | null;
}

export interface Learnings {
  day: string;
  /** Nombre de reels avec des vues pris en compte. */
  sample: number;
  by: "retention" | "views" | null;
  bestFamily: string | null;
  bestCta: CtaId | null;
  bestFormat: string | null;
  winnerHook: string | null;
  /** Règles tirées des chiffres (jamais inventées : seulement quand chaque groupe a au moins 2 reels). */
  rules: string[];
  top: { title: string; hook: string | null; score: number }[];
}

/** Ce que le script vise dans l'avatar vivant (avatar-core.ts) : une douleur des parents, dans leurs mots. */
export interface AvatarTarget {
  id: string;
  label: string;
  text: string;
  mot: string | null;
}

export interface ScriptContext {
  day: string;
  hooks: HookIdea[];
  references: ReferenceIdea[];
  practice: PracticeIdea | null;
  learnings: Learnings | null;
  /** L'avatar vivant (getAvatarBrief) ; sans lui, les douleurs de la fiche du 16 déc. (ICP). */
  avatar?: { who: string; targets: AvatarTarget[] } | null;
}

export interface ScriptDraft {
  title: string;
  hook: string;
  hookId: string | null;
  /** Le corps : ce qu'on montre et dit, seconde par seconde. */
  body: string;
  cta: CtaId;
  format: FacelessFormat;
  /** Liste des plans à filmer. */
  shots: string;
  family: string | null;
  funnel: string | null;
  /** Pourquoi ce script : l'idée de départ et comment elle est réécrite pour notre client idéal. */
  angle: string;
  caption: string;
  /** Le thème de l'avatar visé (« confiance », « distance »…), écrit aussi dans `angle` (« Vise : … »). */
  target: string | null;
  inspiration: { kind: "reference" | "pratique" | "banque"; username?: string; permalink?: string | null; times?: number; theme?: string | null; exercise?: string | null } | null;
}

/** Les idées des comptes de référence : 5 fois la normale d'abord, sinon 2 fois (avec la mention). */
export function pickReferences<T extends { times: number }>(hits: T[], n = SCRIPTS_PER_DAY): { picked: T[]; target: number } {
  const strong = hits.filter((h) => h.times >= TARGET_TIMES).sort((a, b) => b.times - a.times);
  if (strong.length) return { picked: strong.slice(0, n), target: TARGET_TIMES };
  return { picked: hits.filter((h) => h.times >= FALLBACK_TIMES).sort((a, b) => b.times - a.times).slice(0, n), target: FALLBACK_TIMES };
}

const firstLine = (s: string | null | undefined, max = 90) => {
  const t = String(s ?? "").split(/\n/)[0].replace(/[#@]\S+/g, "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

const HASHTAGS = "#soccerfeminin #soccerfilles #laurentides #ballmastery #newvalkyria";

/** Légende prête : l'accroche, 2 lignes pour le client idéal, l'appel, les mots-clics. Jamais plus de 2 200 caractères. */
export function captionFor(d: Pick<ScriptDraft, "hook" | "cta"> & { line?: string | null }): string {
  const parts = [
    d.hook.trim(),
    d.line?.trim() || "Pour les parents de filles de 8 à 14 ans dans les Laurentides : une école de soccer juste pour les filles.",
    ctaOf(d.cta).caption,
    HASHTAGS
  ];
  const text = parts.filter(Boolean).join("\n\n");
  return text.length > CAPTION_MAX ? text.slice(0, CAPTION_MAX) : text;
}

const ROTATION: FacelessFormat[] = ["pieds-ballon", "texte-ecran", "titres-animes"];
const CTA_ROTATION: CtaId[] = ["essai", "ete", "dm"];

/** Les 3 scripts du jour, sans IA (la tâche programmée de l'app Claude les réécrit mieux quand le Mac est ouvert) :
 *  chaque script prend un crochet C0xx du calendrier, le thème et un exercice de la pratique du jour pour le corps,
 *  et l'idée d'un compte de référence qui a fait 5 fois sa normale comme angle. L'apprentissage d'hier choisit
 *  l'appel et le format qui marchent le mieux en premier. */
export function draftScripts(ctx: ScriptContext): ScriptDraft[] {
  const n = SCRIPTS_PER_DAY;
  const { picked } = pickReferences(ctx.references, n);
  const ctas = ctx.learnings?.bestCta ? [ctx.learnings.bestCta, ...CTA_ROTATION.filter((c) => c !== ctx.learnings!.bestCta)] : CTA_ROTATION;
  const formats = ctx.learnings?.bestFormat && ROTATION.includes(ctx.learnings.bestFormat as FacelessFormat)
    ? [ctx.learnings.bestFormat as FacelessFormat, ...ROTATION.filter((f) => f !== ctx.learnings!.bestFormat)]
    : ROTATION;
  const practice = ctx.practice;
  const who = ctx.avatar?.who ?? ICP.who;
  const targets: AvatarTarget[] = ctx.avatar?.targets?.length
    ? ctx.avatar.targets
    : ICP.pains.map((p) => ({ id: targetOf(p)?.id ?? "progres", label: targetOf(p)?.label ?? "Le progrès", text: p, mot: null }));
  const out: ScriptDraft[] = [];
  for (let i = 0; i < n; i++) {
    const hook = ctx.hooks[i] ?? null;
    const ref = picked[i] ?? null;
    const exercise = practice?.exercises.length ? practice.exercises[i % practice.exercises.length] : null;
    const theme = practice?.theme ?? null;
    const format = formats[i % formats.length];
    const cta = ctas[i % ctas.length];
    const hookText = hook?.text ?? (theme ? `Ta fille de 10 ans sait-elle faire ça ? (${theme})` : "Ta fille touche le ballon combien de fois dans un match ?");
    // La douleur visée : celle du crochet s'il en nomme une, sinon la suivante des plus nommées par les parents.
    const hookTheme = targetOf(hookText);
    const target = targets.find((t) => t.id === hookTheme?.id) ?? targets[i % targets.length];
    const painText = target.text.replace(/\s*\(« .*$/, "");
    const bodyLines = [
      `0 à 3 s : l'accroche à l'écran, « ${hookText} »`,
      exercise
        ? `3 à 15 s : l'exercice « ${exercise} »${theme ? ` (thème de la semaine : ${theme})` : ""}, filmé ${format === "titres-animes" ? "en titres animés, sans enfant" : "de près, pieds et ballon seulement"}.`
        : `3 à 15 s : le geste du jour${theme ? ` (${theme})` : ""}, pieds et ballon seulement.`,
      `15 à 25 s : pourquoi ça compte pour une fille de 8 à 14 ans (souvent, ${painText.charAt(0).toLowerCase()}${painText.slice(1)}${target.mot ? ` ; un parent l'a dit : « ${target.mot} »` : ""}) : chez nous, elle ${["commence chaque pratique par le ball mastery, ballon au pied", "est notée après chaque pratique et reçoit un bulletin", "s'entraîne l'hiver, en gymnase, avec des filles de son âge"][i % 3]}.`,
      `25 à 30 s : ${ctaOf(cta).text}`
    ];
    const vise = `Vise : ${target.label} (${painText.charAt(0).toLowerCase()}${painText.slice(1)}). `;
    const angle =
      vise +
      (ref
        ? `Idée de @${ref.username} (${ref.times >= 10 ? Math.round(ref.times) : ref.times.toFixed(1)} fois sa normale) : « ${firstLine(ref.caption) || ref.mediaType || "reel"} ». Réécrite pour ${who.charAt(0).toLowerCase()}${who.slice(1)}`
        : theme
          ? `Tirée de la pratique du jour (${practice?.group ?? "Académie"}, thème ${theme}). Pour ${who.charAt(0).toLowerCase()}${who.slice(1)}`
          : `Crochet de la banque${hook ? ` ${hook.hookId}` : ""}. Pour ${who.charAt(0).toLowerCase()}${who.slice(1)}`);
    const shots = [
      FACELESS_FORMATS.find((f) => f.id === format)!.how,
      exercise ? `Plan 1 : ${exercise}, 3 répétitions de près.` : "Plan 1 : le ballon qui roule sous la semelle, de près.",
      "Plan 2 : le même geste vu d'en haut (téléphone au-dessus).",
      "Plan 3 : cônes et ballons rangés, logo New Valkyria (fin).",
      "Règles : jamais les garçons ; un visage seulement avec l'autorisation de la famille (players.image_consent)."
    ].join("\n");
    out.push({
      title: `Reel d'essai : ${hook?.hookId ? `crochet ${hook.hookId}` : theme ?? "geste du jour"}${exercise ? ` · ${exercise}` : ""}`,
      hook: hookText,
      hookId: hook?.hookId ?? null,
      body: bodyLines.join("\n"),
      cta,
      format,
      shots,
      family: hook?.family ?? null,
      funnel: hook?.funnel ?? null,
      angle,
      target: target.id,
      caption: captionFor({ hook: hookText, cta, line: theme ? `Cette semaine à l'Académie : ${theme.replace(/[.\s]+$/, "").toLowerCase()}. Pour les parents de filles de 8 à 14 ans dans les Laurentides.` : null }),
      inspiration: ref
        ? { kind: "reference", username: ref.username, permalink: ref.permalink, times: Math.round(ref.times * 10) / 10 }
        : exercise || theme
          ? { kind: "pratique", theme, exercise }
          : { kind: "banque" }
    });
  }
  return out;
}

/** Un script écrit ailleurs (la tâche programmée de l'app Claude) : nettoyé, jamais plus long que permis. */
export function sanitizeDraft(raw: unknown, fallback: ScriptDraft): ScriptDraft {
  const r = (raw ?? {}) as Record<string, unknown>;
  const s = (v: unknown, max: number, dflt: string) => {
    const t = typeof v === "string" ? v.trim() : "";
    return (t || dflt).slice(0, max);
  };
  const cta = (CTAS.map((c) => c.id) as string[]).includes(String(r.cta)) ? (r.cta as CtaId) : fallback.cta;
  const format = (FACELESS_FORMATS.map((f) => f.id) as string[]).includes(String(r.format)) ? (r.format as FacelessFormat) : fallback.format;
  const hook = s(r.hook, 200, fallback.hook);
  const hookId = typeof r.hookId === "string" && /^C\d{3}$/.test(r.hookId) ? r.hookId : fallback.hookId;
  return {
    ...fallback,
    title: s(r.title, 160, fallback.title),
    hook,
    hookId,
    body: s(r.body, 2000, fallback.body),
    cta,
    format,
    shots: s(r.shots, 2000, fallback.shots),
    angle: s(r.angle, 600, fallback.angle),
    // Le script de Claude dit ce qu'il vise (« Vise : … ») ; sinon on le retrouve dans son texte, ou celui du brouillon.
    target: targetOf(`${String(r.angle ?? "")}\n${hook}\n${String(r.body ?? "")}`, typeof r.angle === "string" ? r.angle : null)?.id ?? fallback.target,
    caption: s(r.caption, CAPTION_MAX, captionFor({ hook, cta }))
  };
}

/* ── Le publicateur ───────────────────────────────────────────────────── */

export type PublishState = "pret" | "approuve" | "en_traitement" | "publie" | "erreur";
export const PUBLISH_STATE_LABEL: Record<PublishState, string> = {
  pret: "Prêt, en attente de ton clic",
  approuve: "Approuvé, part à l'heure prévue",
  en_traitement: "Instagram traite la vidéo",
  publie: "Publié en reel d'essai",
  erreur: "Erreur"
};

export interface PublishCheckInput {
  now: Date;
  publishEnabled: boolean;
  metaConnected: boolean;
  videoPath: string | null;
  caption: string | null;
  publishAt: string | null;
  approvedAt: string | null;
  /** JP a coché `CONSENT_RULE` en approuvant. */
  consentCheckedAt: string | null;
  state: string | null;
  /** Reel d'essai Instagram, et combien sont déjà partis aujourd'hui (2 par jour au plus, labo compris). */
  trialReel?: boolean;
  trialsToday?: number;
}

/** Ce qui empêche encore une publication (liste vide = elle peut partir). Jamais avant le 14 déc. 2026, jamais sans
 *  l'interrupteur que JP active lui-même, jamais sans son clic « Approuver ». */
export function publishBlockers(x: PublishCheckInput, opts: { ignoreTime?: boolean } = {}): string[] {
  const out: string[] = [];
  const today = torontoDay(x.now);
  if (today < NO_PUBLISH_BEFORE) out.push("Aucune publication avant le lundi 14 décembre 2026.");
  if (!x.publishEnabled) out.push("La permission de publier n'est pas activée (Agents du contenu › Réglages).");
  if (!x.metaConnected) out.push("Instagram n'est pas branché (Branchements).");
  if (!x.videoPath) out.push("La vidéo montée n'est pas déposée.");
  if (!x.caption?.trim()) out.push("La légende est vide.");
  else if (x.caption.length > CAPTION_MAX) out.push(`La légende dépasse ${CAPTION_MAX} caractères.`);
  if (!x.approvedAt) out.push("Pas encore approuvé par JP.");
  else if (!x.consentCheckedAt) out.push("L'autorisation photo n'est pas confirmée : aucune fille sans autorisation ne doit être reconnaissable.");
  if (!opts.ignoreTime) {
    if (!x.publishAt) out.push("Aucune heure de publication choisie.");
    else if (Date.parse(x.publishAt) > x.now.getTime()) out.push("L'heure de publication n'est pas arrivée.");
    else if (torontoDay(x.publishAt) < NO_PUBLISH_BEFORE) out.push("L'heure choisie tombe avant le 14 décembre 2026.");
  }
  if (x.trialReel && (x.trialsToday ?? 0) >= MAX_TRIAL_REELS_PER_DAY) out.push(`Déjà ${MAX_TRIAL_REELS_PER_DAY} reels d'essai publiés aujourd'hui : Instagram peut les bloquer au-delà. Il partira demain.`);
  if (x.state === "publie") out.push("Déjà publié.");
  return out;
}

/** Les heures qui marchent pour des parents (avant le travail, midi, soirée) : la prochaine après `from`. */
export const GOOD_HOURS = [7, 12, 19];
export function nextGoodSlot(from: Date, taken: string[] = []): string {
  let day = torontoDay(from) < NO_PUBLISH_BEFORE ? NO_PUBLISH_BEFORE : torontoDay(from);
  for (let i = 0; i < 60; i++) {
    for (const h of GOOD_HOURS) {
      const iso = torontoIso(day, h);
      if (Date.parse(iso) > from.getTime() + 30 * 60_000 && !taken.includes(iso)) return iso;
    }
    day = addDays(day, 1);
  }
  return torontoIso(day, GOOD_HOURS[0]);
}

/** Heure de Montréal → ISO (UTC), heure d'été ou d'hiver comprise. */
export function torontoIso(day: string, hour: number, minute = 0): string {
  const guess = Date.parse(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  const off = (t: number) => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t));
    const g = (k: string) => Number(parts.find((p) => p.type === k)?.value);
    const local = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
    return local - t;
  };
  return new Date(guess - off(guess)).toISOString();
}

/* ── L'apprentissage ─────────────────────────────────────────────────── */

export interface LearnRow {
  title: string;
  hook: string | null;
  family: string | null;
  cta: string | null;
  format: string | null;
  publishOn: string | null;
  views: number | null;
  retention: number | null;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const isQuestion = (h: string | null) => !!h && h.trim().endsWith("?");
const words = (h: string | null) => (h ?? "").trim().split(/\s+/).filter(Boolean).length;

/** Ce qui marche, d'après les reels publiés des `days` derniers jours qui ont des vues. Le score est la rétention si
 *  au moins 2 reels l'ont (la règle du gagnant), sinon les vues. Une règle ne s'écrit que si chaque groupe comparé a
 *  au moins 2 reels : jamais de faux chiffre. */
export function learnFrom(rows: LearnRow[], today: string, days = 14): Learnings {
  const since = addDays(today, -days);
  const data = rows.filter((r) => r.publishOn && r.publishOn >= since && r.publishOn <= today && (r.views ?? 0) > 0);
  const by: "retention" | "views" | null = !data.length ? null : data.filter((r) => r.retention !== null).length >= 2 ? "retention" : "views";
  const pool = by === "retention" ? data.filter((r) => r.retention !== null) : data;
  const score = (r: LearnRow) => (by === "retention" ? (r.retention as number) : (r.views as number));
  const unit = (v: number) => (by === "retention" ? `${Math.round(v)} % qui restent` : `${Math.round(v)} vues`);
  const rules: string[] = [];
  const groupBest = (key: (r: LearnRow) => string | null) => {
    const m = new Map<string, number[]>();
    for (const r of pool) {
      const k = key(r);
      if (k) m.set(k, [...(m.get(k) ?? []), score(r)]);
    }
    const ok = [...m.entries()].filter(([, v]) => v.length >= 2).map(([k, v]) => ({ k, avg: avg(v)!, n: v.length })).sort((a, b) => b.avg - a.avg);
    return ok;
  };
  const fam = groupBest((r) => r.family);
  const cta = groupBest((r) => r.cta);
  const fmt = groupBest((r) => r.format);
  if (fam.length >= 2) rules.push(`Famille « ${fam[0].k} » : ${unit(fam[0].avg)} en moyenne contre ${unit(fam[fam.length - 1].avg)} pour « ${fam[fam.length - 1].k} » (${fam[0].n} et ${fam[fam.length - 1].n} reels).`);
  if (fmt.length >= 2) rules.push(`Format « ${formatLabel(fmt[0].k)} » devant « ${formatLabel(fmt[fmt.length - 1].k)} » : ${unit(fmt[0].avg)} contre ${unit(fmt[fmt.length - 1].avg)}.`);
  if (cta.length >= 2) rules.push(`Appel « ${ctaOf(cta[0].k).text} » : ${unit(cta[0].avg)} en moyenne, le meilleur des appels.`);
  const q = pool.filter((r) => isQuestion(r.hook)).map(score);
  const nq = pool.filter((r) => r.hook && !isQuestion(r.hook)).map(score);
  if (q.length >= 2 && nq.length >= 2) {
    const [a, b] = [avg(q)!, avg(nq)!];
    rules.push(a >= b ? `Les crochets en question retiennent mieux : ${unit(a)} contre ${unit(b)}.` : `Les crochets affirmatifs retiennent mieux que les questions : ${unit(b)} contre ${unit(a)}.`);
  }
  const short = pool.filter((r) => r.hook && words(r.hook) <= 9).map(score);
  const long = pool.filter((r) => r.hook && words(r.hook) > 9).map(score);
  if (short.length >= 2 && long.length >= 2) {
    const [a, b] = [avg(short)!, avg(long)!];
    rules.push(a >= b ? `Les crochets courts (9 mots ou moins) gagnent : ${unit(a)} contre ${unit(b)}.` : `Les crochets plus longs gagnent : ${unit(b)} contre ${unit(a)}.`);
  }
  const top = [...pool].sort((a, b) => score(b) - score(a)).slice(0, 3).map((r) => ({ title: r.title, hook: r.hook, score: score(r) }));
  return {
    day: today,
    sample: pool.length,
    by,
    bestFamily: fam[0]?.k ?? null,
    bestCta: (cta[0]?.k as CtaId | undefined) ?? null,
    bestFormat: fmt[0]?.k ?? null,
    winnerHook: top[0]?.hook ?? null,
    rules,
    top
  };
}

/* ── La communauté : une réponse préparée par commentaire ou message ── */

export type ReplyIntent = "ete" | "essai" | "prix" | "horaire_lieu" | "age" | "garcon" | "merci" | "negatif" | "autre";

const bareText = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function replyIntent(text: string): ReplyIntent {
  const t = bareText(text);
  if (/\bete\b|camp/.test(t)) return "ete";
  if (/\bessai|essayer|inscri/.test(t)) return "essai";
  if (/prix|cout|combien|\$|tarif|cher/.test(t)) return "prix";
  if (/\bgar[cs]on|mon fils|mon gars/.test(t)) return "garcon";
  if (/\bou\b|horaire|quand|quel jour|adresse|gym|terrain|blainville|therese|prevost|terrebonne|jerome|mirabel/.test(t)) return "horaire_lieu";
  if (/\bage|ans\b|annee|201\d/.test(t)) return "age";
  if (/arnaque|nul|pas bon|decu|plainte|honte|ridicule/.test(t)) return "negatif";
  if (/merci|bravo|wow|super|belle|beau|incroyable|❤|🔥|👏|😍/.test(t)) return "merci";
  return "autre";
}

const ESSAI_LINK = "https://www.newvalkyria.com/inscription/essai?source=instagram";

/** La réponse proposée (JP ou la gérante la corrigent avant l'envoi). Jamais de prix écrit : l'essai d'abord ;
 *  un commentaire négatif n'a pas de réponse toute faite (JP répond lui-même). */
export function suggestReply(intent: ReplyIntent, author: string | null, kind: "commentaire" | "message"): string | null {
  const hi = author ? `@${author.replace(/^@/, "")} ` : "";
  const dm = kind === "message";
  switch (intent) {
    case "ete":
      return dm
        ? "Merci de ton message ! Les camps d'été 2027 ouvrent aux inscriptions en février. Quel âge a ta fille ? On te garde au courant en premier."
        : `${hi}On t'écrit en privé avec les dates des camps d'été 2027 ☀️`;
    case "essai":
      return dm
        ? `Avec plaisir ! L'essai est gratuit. Tu peux choisir ta date ici : ${ESSAI_LINK} . Quel âge a ta fille ?`
        : `${hi}L'essai est gratuit : le lien est dans la bio, ou écris-nous ESSAI en privé 🙌`;
    case "prix":
      return dm
        ? `Bonne question ! Le plus simple : viens faire l'essai gratuit, on t'explique tout sur place selon l'âge de ta fille. ${ESSAI_LINK}`
        : `${hi}On t'écrit en privé ! Et l'essai est gratuit, lien dans la bio.`;
    case "horaire_lieu":
      return dm
        ? `On s'entraîne à Sainte-Thérèse, Prévost, Terrebonne et Blainville selon le groupe. Quel âge a ta fille ? Je te dis lequel est le plus proche. ${ESSAI_LINK}`
        : `${hi}On est à Sainte-Thérèse, Prévost, Terrebonne et Blainville. On t'écrit en privé pour le plus proche de chez toi !`;
    case "age":
      return dm ? "On a des groupes pour les filles de 5 à 15 ans, par année de naissance. Elle est née en quelle année ?" : `${hi}Les groupes vont de 5 à 15 ans, par année de naissance. Écris-nous en privé !`;
    case "garcon":
      return dm ? "Merci ! Notre académie est pour les filles ; pour les garçons, écris-nous et JP te répond directement." : `${hi}Notre école est pour les filles ; écris-nous en privé et on te guide 🙏`;
    case "merci":
      return dm ? "Merci beaucoup, ça nous fait plaisir ! 💜" : `${hi}Merci 💜`;
    case "negatif":
      return null;
    default:
      return dm ? "Merci de ton message ! On te répond très vite." : `${hi}Merci pour ton commentaire 💜`;
  }
}

/* ── Les 10 contacts du jour ($100M Leads : les contacts chauds d'abord) ── */

export type ContactKind = "famille-actuelle" | "ancienne-famille" | "essai" | "prospect" | "christine";

export const CONTACT_KINDS: { id: ContactKind; label: string; quota: number; why: string }[] = [
  { id: "famille-actuelle", label: "Famille actuelle", quota: 3, why: "Elle connaît l'Académie : on lui demande d'inviter une amie de sa fille à l'essai (lien de parrainage)." },
  { id: "ancienne-famille", label: "Ancienne famille", quota: 2, why: "Elle nous a déjà fait confiance : on lui dit en premier quand les camps d'été 2027 ouvrent." },
  { id: "essai", label: "Famille de l'essai", quota: 2, why: "Seulement un merci de sa présence et une question : jamais d'offre ni de prix." },
  { id: "prospect", label: "Prospect", quota: 2, why: "Une fille à suivre ou une famille qui a demandé la routine : la prochaine étape." },
  { id: "christine", label: "Réseau de Christine", quota: 1, why: "Une famille que Christine connaît : le message part de son téléphone à elle." }
];
export const contactKindLabel = (k: ContactKind) => CONTACT_KINDS.find((c) => c.id === k)?.label ?? k;

export interface ContactCandidate {
  key: string;
  kind: ContactKind;
  girl: string;
  lastName: string | null;
  parentName: string | null;
  parentEmail: string | null;
  parentPhone: string | null;
  /** Ce qui la qualifie (« inscrite au Mardi Avancé », « essai du 2 déc. »…). */
  context: string;
  /** Pour une fiche de prospect : son id (une note s'ajoute au fil quand c'est fait). */
  prospectId?: string | null;
  inviteUrl?: string | null;
}

export interface DailyContact extends ContactCandidate {
  message: string;
  channel: "texto" | "courriel";
}

/** Prénom + nom sans accents, majuscules, espaces ni traits d'union (comme retarget-prospects). */
export const personKey = (first: string | null | undefined, last: string | null | undefined) =>
  `${first ?? ""}${last ?? ""}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
export const emailKey = (e: string | null | undefined) => String(e ?? "").trim().toLowerCase();

/** Vérifie la joueuse par son nom ET le courriel du parent contre les inscriptions payées : l'autre parent a pu
 *  l'inscrire avec un autre courriel. Vrai = déjà inscrite (pas une ancienne famille ni un prospect). */
export function isRegistered(c: { girl: string; lastName: string | null; parentEmail: string | null }, paid: { firstName: string | null; lastName: string | null; parentEmail: string | null }[]): boolean {
  const k = personKey(c.girl, c.lastName);
  const e = emailKey(c.parentEmail);
  return paid.some((p) => (k.length > 3 && personKey(p.firstName, p.lastName) === k) || (!!e && emailKey(p.parentEmail) === e && personKey(p.firstName, null) === personKey(c.girl, null)));
}

const firstNameOf = (s: string | null | undefined) => String(s ?? "").trim().split(/\s+/)[0] || "";

/** Le message prêt à copier (texto, court, au « tu » des parents du Québec ; aucun prix, aucune offre à une famille de l'essai). */
export function contactMessage(c: ContactCandidate): string {
  const p = firstNameOf(c.parentName);
  const hi = p ? `Bonjour ${p} !` : "Bonjour !";
  const g = firstNameOf(c.girl) || "ta fille";
  switch (c.kind) {
    case "famille-actuelle":
      return `${hi} C'est JP de New Valkyria. ${g} progresse vraiment bien. Est-ce qu'elle a une amie qui aimerait essayer le soccer avec elle ? L'essai est gratuit, voici le lien à lui envoyer : ${c.inviteUrl ?? "https://www.newvalkyria.com/inscription/essai"} Merci de nous faire confiance 💜`;
    case "ancienne-famille":
      return `${hi} C'est JP de New Valkyria. On pense encore à ${g} ! Les camps d'été 2027 ouvrent aux inscriptions en février et je voulais vous le dire en premier. Est-ce que ça pourrait vous intéresser ?`;
    case "essai":
      return `${hi} C'est JP de New Valkyria. Merci d'être venus à l'essai avec ${g}, c'était un plaisir de l'avoir avec nous. Comment elle a trouvé ça ?`;
    case "prospect":
      return `${hi} C'est JP de New Valkyria. ${c.context.startsWith("Routine") ? `Avez-vous eu le temps d'essayer la routine de 10 minutes avec ${g} ?` : `Je fais un petit suivi pour ${g}.`} Si elle veut voir une vraie pratique, l'essai est gratuit et on choisit la date ensemble.`;
    case "christine":
      return `${hi} C'est Christine de New Valkyria. Je pensais à ${g} : on a une école de soccer juste pour les filles, et l'essai est gratuit. Ça te tenterait que je t'envoie les détails ?`;
  }
}

/** Les 10 contacts du jour : les quotas de chaque sorte d'abord, puis on complète avec les autres ; une famille
 *  contactée dans les 21 derniers jours (journal des relances) n'y est pas ; l'ordre tourne avec le jour pour que
 *  tout le monde passe. */
export function buildDailyContacts(candidates: ContactCandidate[], recentlyContacted: Set<string>, day: string, n = CONTACTS_PER_DAY): DailyContact[] {
  const fresh = candidates.filter((c) => !recentlyContacted.has(emailKey(c.parentEmail)) && !recentlyContacted.has(`p:${personKey(c.girl, c.lastName)}`));
  const seen = new Set<string>();
  const unique = fresh.filter((c) => {
    const k = emailKey(c.parentEmail) || `p:${personKey(c.girl, c.lastName)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const seed = Number(day.replace(/-/g, "")) % 997;
  const rotate = <T,>(xs: T[]) => (xs.length ? [...xs.slice(seed % xs.length), ...xs.slice(0, seed % xs.length)] : xs);
  const byKind = new Map<ContactKind, ContactCandidate[]>();
  for (const k of CONTACT_KINDS) byKind.set(k.id, rotate(unique.filter((c) => c.kind === k.id)));
  const picked: ContactCandidate[] = [];
  for (const k of CONTACT_KINDS) picked.push(...(byKind.get(k.id) ?? []).splice(0, k.quota));
  const rest = CONTACT_KINDS.flatMap((k) => byKind.get(k.id) ?? []);
  while (picked.length < n && rest.length) picked.push(rest.shift()!);
  return picked.slice(0, n).map((c) => ({ ...c, message: contactMessage(c), channel: c.parentPhone ? "texto" : "courriel" }));
}

/* ── L'aimant à prospects : la routine de 10 minutes à la maison ─────── */

/** 10 gestes de la méthode qui se font dans un salon ou une entrée de garage, sans cônes (method_gestures). */
export const HOME_ROUTINE: { gesture: string; minutes: number; tip: string }[] = [
  { gesture: "Sole Rolls", minutes: 1, tip: "Petits pas, le ballon reste collé sous la semelle." },
  { gesture: "Forwards Backwards Soles", minutes: 1, tip: "Pousser, tirer : la tête se relève entre deux touches." },
  { gesture: "Cross Soles", minutes: 1, tip: "Vers chaque côté, sans regarder les pieds à la fin." },
  { gesture: "Triple Push Pull", minutes: 1, tip: "Lacet devant, semelle derrière : le rythme avant la vitesse." },
  { gesture: "Inside Foot Double U", minutes: 1, tip: "Le même pied fait tout le travail, puis on change." },
  { gesture: "Samba", minutes: 1, tip: "Semelle au centre, puis intérieur, extérieur : comme une danse." },
  { gesture: "Single Leg Sole Maze", minutes: 1, tip: "Avant, côté, arrière : un seul pied, puis l'autre." },
  { gesture: "Two Feet Maze", minutes: 1, tip: "Le même parcours en changeant de pied à chaque touche." },
  { gesture: "Nutmegs", minutes: 1, tip: "Tirer en arrière, pousser entre ses propres pieds." },
  { gesture: "Sole Rolls", minutes: 1, tip: "Retour au premier geste, le plus vite possible sans perdre le ballon." }
];
export const MAGNET_SLUG = "routine-maison";
export const MAGNET_TITLE = "La routine de ball mastery de 10 minutes à la maison";

export interface MagnetInput {
  parentName?: unknown;
  parentEmail?: unknown;
  girlFirstName?: unknown;
  birthYear?: unknown;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Le formulaire de l'aimant : seul le courriel du parent est exigé (et la source, vérifiée par le formulaire). */
export function normalizeMagnet(input: MagnetInput): { ok: true; value: { parentName: string | null; parentEmail: string; girlFirstName: string | null; birthYear: number | null } } | { ok: false; error: string } {
  const clean = (v: unknown, max: number) => {
    const s = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
    return s || null;
  };
  const email = clean(input.parentEmail, 200)?.toLowerCase() ?? "";
  if (!EMAIL.test(email)) return { ok: false, error: "Entrez un courriel valide pour recevoir la routine." };
  const year = Number(String(input.birthYear ?? "").trim());
  return {
    ok: true,
    value: {
      parentName: clean(input.parentName, 120),
      parentEmail: email,
      girlFirstName: clean(input.girlFirstName, 60),
      birthYear: Number.isInteger(year) && year >= 2008 && year <= 2022 ? year : null
    }
  };
}

/* ── Les agents : où les voir, quand ils tournent, comment les arrêter ── */

export type ContentAgentId = "scenariste" | "publicateur" | "apprentissage" | "communaute" | "contacts" | "monteur" | "multi-reseaux" | "vigie" | "veille" | "gardien" | "rapport" | "recycleur" | "pubs";

export interface ContentAgent {
  id: ContentAgentId;
  name: string;
  when: string;
  /** Identifiant de la tâche programmée de l'app Claude (null : tourne dans le site seulement). */
  scheduledTask: string | null;
  does: string;
  validates: string;
  where: string;
}

export const CONTENT_AGENTS: ContentAgent[] = [
  { id: "scenariste", name: "Scénariste", when: "Chaque matin à 7 h", scheduledTask: "nv-agent-scenariste", does: "Lit ce qui fait 5 fois la normale chez les comptes de référence, le thème et les exercices de la pratique du jour, et la leçon d'hier ; écrit 3 scripts accroche × corps × appel pour les parents de filles de 8 à 14 ans des Laurentides, avec les crochets C0xx du calendrier.", validates: "JP choisit ceux qu'il filme", where: "/admin/contenu/agents/scripts" },
  { id: "publicateur", name: "Publicateur", when: "Toutes les heures, après ton clic", scheduledTask: null, does: "Prépare chaque reel d'essai Instagram (vidéo montée, légende, heure) ; ne le publie qu'après « Approuver », jamais avant le 14 déc. 2026, et seulement si tu as activé la permission de publier.", validates: "JP (bouton Approuver)", where: "/admin/contenu/agents/scripts#file" },
  { id: "apprentissage", name: "Apprentissage", when: "Chaque soir à 21 h", scheduledTask: "nv-agent-apprentissage", does: "Lit les vues et la rétention des reels d'essai, en tire ce qui marche (famille, format, appel, crochet court ou question) et le donne au scénariste du lendemain.", validates: "Personne (lecture seule)", where: "/admin/contenu/agents" },
  { id: "communaute", name: "Gestionnaire de communauté", when: "Toutes les heures", scheduledTask: null, does: "Lit les commentaires et les messages privés Instagram et prépare une réponse pour chacun ; rien ne part sans un clic.", validates: "JP ou Christine", where: "/admin/contenu/agents/communaute" },
  { id: "contacts", name: "Contacts du jour", when: "Chaque matin à 7 h 30", scheduledTask: "nv-agent-contacts-du-jour", does: "Choisit 10 familles à joindre (actuelles pour une amie, anciennes pour l'été, essais pour un merci, prospects, réseau de Christine), vérifiées par le nom et le courriel, avec un message prêt à copier.", validates: "JP ou Christine envoient eux-mêmes", where: "/admin/relances/contacts" },
  // Section 16 de la stratégie (JP, 10 déc. 2026) : 7 agents de plus, en mode assistant ; rien ne part sans le clic de JP.
  { id: "monteur", name: "Monteur", when: "Quand Will dépose une vidéo brute", scheduledTask: null, does: "Met les sous-titres (la transcription si la clé est là, sinon le texte du script, corrigeable), écrit le crochet en haut les 3 premières secondes, fabrique une version par crochet (A, B, C) en vertical 1080 × 1920, prépare la légende de chaque réseau et range chaque version dans la file.", validates: "JP approuve chaque version", where: "/admin/contenu/agents/monteur" },
  { id: "multi-reseaux", name: "Publicateur multi-réseaux", when: "Toutes les heures, après ton clic", scheduledTask: null, does: "Le même clic « Approuver » publie aussi sur Facebook (Reels), YouTube (Shorts) et TikTok, avec la légende de chaque réseau ; chaque réseau a son interrupteur et sa permission de publier.", validates: "JP (le même bouton Approuver, la même case d'autorisation)", where: "/admin/contenu/agents/scripts#file" },
  { id: "vigie", name: "Vigie internationale", when: "Chaque lundi à 7 h, chaque matin à 6 h avec la veille (et « Chercher maintenant »)", scheduledTask: null, does: "Cherche aux États-Unis, en Angleterre, en Espagne, au Brésil et en France les vidéos de soccer qui font 5 fois les vues normales de leur compte (recherche YouTube officielle, comptes Instagram lus par Business Discovery) ; propose le concept réécrit pour nos parents, sans visage ; tu en ajoutes 2 par semaine au labo des formats, 3 essais chacun. On copie l'idée, jamais la vidéo, la musique ni le texte.", validates: "JP choisit les 2 concepts de la semaine", where: "/admin/contenu/agents/vigie" },
  // JP, 16 déc. 2026 : la vigie devient quotidienne, élargie aux autres sports et aux sources de tendances.
  { id: "veille", name: "Veille du matin", when: "Chaque matin à 6 h", scheduledTask: "nv-agent-veille", does: "Lit les tendances du contenu court (soccer, soccer féminin, autres sports comme la gymnastique ou le basket, sources publiques qui suivent les tendances), analyse ce qui a percé (crochet des 3 premières secondes, façon de filmer, format, son, appel) et en tire 3 idées pour nos parents, sans visage ; le Scénariste de 7 h s'en sert. Aucune publication, aucun envoi.", validates: "Personne (le Scénariste s'en sert ; JP lit)", where: "/admin/contenu/agents/vigie#veille" },
  { id: "gardien", name: "Gardien de la réserve", when: "Chaque matin (Aujourd'hui)", scheduledTask: null, does: "Compte les jours de vidéos prêtes d'avance ; sous 14 jours, alerte dans Aujourd'hui et donne la liste de ce que Will filme d'abord.", validates: "Personne (alerte)", where: "/admin/contenu/agents#reserve" },
  { id: "rapport", name: "Rapport du lundi", when: "Chaque lundi à 7 h", scheduledTask: null, does: "Abonnés contre le rythme visé, gagnant de la semaine, règle des 100, réserve et labo ; une seule décision pour la semaine, dans tes tâches.", validates: "JP lit et décide", where: "/admin/contenu/agents#rapport" },
  { id: "recycleur", name: "Recycleur", when: "Chaque lundi (dès 60 jours de publications)", scheduledTask: null, does: "Repère les 10 % meilleures vidéos publiées il y a plus de 60 jours et propose de les ressortir avec un nouveau crochet de la banque ; la nouvelle version passe par la file.", validates: "JP (Ressortir, puis Approuver)", where: "/admin/contenu/agents#recycleur" },
  { id: "pubs", name: "Pubs", when: "Dès le 1er février 2027", scheduledTask: null, does: "Propose une pub par gagnant de la semaine, suit la dépense et le coût par essai ; 20 $ par jour au départ, jusqu'à 100 $ seulement si un essai coûte moins de 30 $. Le site ne lance jamais une pub lui-même : tu approuves chaque dollar et tu la lances dans Meta.", validates: "JP approuve chaque dollar", where: "/admin/contenu/agents/pubs" }
];

/* ── La règle des 100 (Hormozi, $100M Leads ; JP 10 déc. 2026) ────────────────────────────────────────────────── */

/** 100 gestes par jour vers de vraies personnes : messages, commentaires sur leurs publications, réponses aux leurs.
 *  Les 10 contacts du jour comptent comme des messages. Jamais d'offre ni de prix aux familles de l'essai. */
export const HUNDRED_GOAL = 100;
export type HundredKind = "message" | "commentaire" | "reponse";
export const HUNDRED_KINDS: { id: HundredKind; label: string; how: string }[] = [
  { id: "message", label: "Messages", how: "Un message privé ou un texto à une famille, un club, une école, un parent rencontré." },
  { id: "commentaire", label: "Commentaires", how: "Un vrai commentaire sur la publication d'un parent, d'un club ou d'une école de la région." },
  { id: "reponse", label: "Réponses", how: "Répondre à un commentaire ou à un message reçu (Communauté), le jour même." }
];

export function hundredProgress(counts: Partial<Record<HundredKind, number>> | null | undefined, contactsDone: number): { total: number; byKind: Record<HundredKind, number>; pct: number; left: number } {
  const byKind = { message: Math.max(0, counts?.message ?? 0) + contactsDone, commentaire: Math.max(0, counts?.commentaire ?? 0), reponse: Math.max(0, counts?.reponse ?? 0) };
  const total = byKind.message + byKind.commentaire + byKind.reponse;
  return { total, byKind, pct: Math.min(100, Math.round((total / HUNDRED_GOAL) * 100)), left: Math.max(0, HUNDRED_GOAL - total) };
}

/** Bulletin de progression des joueuses (JP, 17 nov. 2026) : deux par saison, à la mi-saison et à la fin de la
 *  saison. Une évaluation globale, les présences, les 3 critères que les éducateurs notent après chaque pratique
 *  (barres de couleur 1 à 5), le bien-être et l'engagement dits par la joueuse elle-même (sondage, sur 10) et son
 *  leadership de capitaine. Règles pures, testées (bulletin-report.test.ts). */

export type BulletinPeriod = "mi-saison" | "fin-saison";

/** Dates des saisons (la mi-saison = la fin de la demi-saison). */
const SEASONS: Record<string, { start: string; mid: string; end: string; label: string }> = {
  "automne-hiver-2026": { start: "2026-09-01", mid: "2026-12-15", end: "2027-04-18", label: "Saison 2026-2027" }
};
const FALLBACK = SEASONS["automne-hiver-2026"];

export function seasonDates(seasonId: string | null | undefined) {
  return SEASONS[seasonId ?? ""] ?? FALLBACK;
}

export interface PeriodRange {
  period: BulletinPeriod;
  label: string;
  from: string;
  to: string;
  /** Bulletin pas encore à sa date : les chiffres sont provisoires. */
  provisional: boolean;
}

export function periodRange(seasonId: string | null | undefined, period: BulletinPeriod, today: string): PeriodRange {
  const s = seasonDates(seasonId);
  const to = period === "mi-saison" ? s.mid : s.end;
  return { period, label: period === "mi-saison" ? "Bulletin de mi-saison" : "Bulletin de fin de saison", from: s.start, to, provisional: today < to };
}

/** Le bulletin d'une famille (JP, 15 déc. 2026 : « les parents ne doivent pas être en mesure de cliquer sur fin de saison ») :
 *  celui de mi-saison jusqu'à la fin de la saison, celui de fin de saison seulement une fois la saison finie. */
export function familyPeriod(seasonId: string | null | undefined, today: string): BulletinPeriod {
  return today >= seasonDates(seasonId).end ? "fin-saison" : "mi-saison";
}

/** Le mot pour la famille découpé en rubriques (format du 15 déc. 2026 : paragraphe, « À travailler » 2 points,
 *  « À continuer » 3 points, « Son super pouvoir »). Sans rubrique reconnue, `work` et `keep` sont vides : le texte reste entier. */
export function parseFamilyComment(text: string): { intro: string; work: string[]; keep: string[]; superpower: string | null } {
  const lines = String(text ?? "").split("\n");
  const intro: string[] = [];
  const work: string[] = [];
  const keep: string[] = [];
  let superpower: string | null = null;
  let zone: "intro" | "work" | "keep" | "after" = "intro";
  const clean = (l: string) => l.replace(/\*\*/g, "").trim();
  for (const raw of lines) {
    const l = clean(raw);
    const bare = l.replace(/\s*:$/, "").toLowerCase();
    if (/^pour la 2e partie de la saison/i.test(l)) continue;
    if (bare === "à travailler" || bare === "a travailler") { zone = "work"; continue; }
    if (bare === "à continuer" || bare === "a continuer") { zone = "keep"; continue; }
    const sp = l.match(/^son super pouvoir\s*:\s*(.*)$/i);
    if (sp) { superpower = sp[1].trim(); zone = "after"; continue; }
    const bullet = l.match(/^[•\-–*]\s*(.+)$/);
    if (zone === "work" && bullet) { work.push(bullet[1].trim()); continue; }
    if (zone === "keep" && bullet) { keep.push(bullet[1].trim()); continue; }
    if (zone === "after" && l && superpower !== null) { superpower = `${superpower} ${l}`.trim(); continue; }
    if (zone === "intro" || !l) intro.push(raw);
    else intro.push(raw);
  }
  if (!work.length && !keep.length) return { intro: String(text ?? ""), work: [], keep: [], superpower: null };
  return { intro: intro.join("\n").replace(/\n{3,}/g, "\n\n").trim(), work, keep, superpower };
}

/** Le bulletin à montrer d'abord : celui de mi-saison jusqu'à la mi-saison, ensuite celui de fin de saison. */
export function currentPeriod(seasonId: string | null | undefined, today: string): BulletinPeriod {
  return today <= seasonDates(seasonId).mid ? "mi-saison" : "fin-saison";
}

/** L'échelle de l'évaluation rapide (1 à 5), avec ses couleurs. */
/** Échelle aux couleurs New Valkyria : du corail (à travailler) jusqu'au violet de l'académie (excellent). */
/** Échelle du bulletin (JP, 16 déc. 2026 : « ne pas mettre Excellent partout, ça fausse le tout ») : les notes de l'académie
 *  sont presque toutes entre 4 et 5, donc des seuils plus serrés et des mots de progression plutôt qu'« Excellent ».
 *  `value` (1 à 5) sert d'index aux textes de chaque volet. */
export const LEVELS = [
  { value: 1, min: 0, label: "Les bases à bâtir", color: "#d9534f" },
  { value: 2, min: 3, label: "À travailler", color: "#e8893a" },
  { value: 3, min: 3.7, label: "En progrès", color: "#c9a227" },
  { value: 4, min: 4.3, label: "Solide", color: "#8a5cd0" },
  { value: 5, min: 4.8, label: "Une force", color: "#4b1f78" }
] as const;

export function levelOf(value: number | null): (typeof LEVELS)[number] | null {
  if (value === null) return null;
  for (let i = LEVELS.length - 1; i >= 0; i--) if (value >= LEVELS[i].min) return LEVELS[i];
  return LEVELS[0];
}

export const CRITERIA = [
  { key: "Ball mastery", label: "Ball mastery", detail: "Bien contrôler le ballon avec ses deux pieds, en gardant la tête levée." },
  { key: "Prestation", label: "Dans le jeu", detail: "Ce qu'elle fait pendant le jeu : ses passes, ses duels et ses choix." },
  { key: "Attitude", label: "Attitude", detail: "Elle écoute, elle fait des efforts, elle respecte les autres et aide son équipe." }
] as const;

export const WELLBEING = [
  { key: "practice_rating", label: "Son plaisir", detail: "Combien elle a aimé les pratiques.", reverse: false },
  { key: "learning", label: "Ce qu'elle apprend", detail: "Si elle a l'impression d'apprendre des choses nouvelles.", reverse: false },
  { key: "understanding", label: "Ce qu'elle comprend", detail: "Si elle a compris ce qu'on devait faire.", reverse: false },
  { key: "confidence", label: "Sa confiance avec le ballon", detail: "Si elle se sent bien avec le ballon.", reverse: false },
  { key: "fatigue", label: "Sa fatigue", detail: "Comment elle se sent à la fin. Plus la note est basse, plus elle est en forme.", reverse: true }
] as const;
type WellKey = (typeof WELLBEING)[number]["key"];

/** Le bulletin cumule toutes les réponses données à chaque question du sondage sur la période, même une seule
 *  (apprentissage, compréhension et confiance n'ont été posées que du 9 au 19 nov. 2026) ; rien n'est effacé.
 *  Seule une question sans aucune réponse ne s'affiche pas (JP, 15 déc. 2026). */
export const WELLBEING_MIN_ANSWERS = 1;
/** « Apprentissage » sous 5 sur 10 ne s'affiche pas (JP, 15 déc. 2026 : « tout ce qui est en bas de 5, tu enlèves le critère »). */
export const LEARNING_MIN_SHOWN = 5;
export function shownWellbeing<T extends { count: number; key?: string; value?: number | null }>(rows: T[]): T[] {
  return rows.filter((w) => w.count >= WELLBEING_MIN_ANSWERS && !(w.key === "learning" && w.value != null && w.value < LEARNING_MIN_SHOWN));
}

export interface EvalRow {
  date: string;
  /** La pratique évaluée (sinon la date sert de pratique). */
  activityId?: string | null;
  coachId: string | null;
  ratings: Record<string, number>;
}
export interface AttendanceRow {
  date: string;
  status: string;
  practice_rating?: number | null;
  fatigue?: number | null;
  learning?: number | null;
  understanding?: number | null;
  confidence?: number | null;
}
export interface CaptainRow {
  date: string;
  leadership: number | null;
}

const avg = (vals: number[]) => (vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null);
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
const HERE = ["present", "late", "left_early"];

export interface BulletinSummary {
  global: number | null;
  attendance: { present: number; total: number; rate: number | null };
  criteria: { key: string; label: string; detail: string; value: number | null; count: number; before: number | null }[];
  wellbeing: { key: WellKey; label: string; detail: string; reverse: boolean; value: number | null; count: number }[];
  leadership: { times: number; value: number | null };
  coaches: number;
  practices: number;
  /** Pratiques évaluées sur la période (au moins une évaluation rapide d'un éducateur) : il en faut MIN_EVALUATED_PRACTICES. */
  evaluated: number;
}

/** Le bulletin d'une période. `before` (fin de saison) : la valeur à la mi-saison, pour montrer la progression. */
export function summarize(input: { evaluations: EvalRow[]; attendance: AttendanceRow[]; captaincies: CaptainRow[]; from: string; to: string; mid?: string | null }): BulletinSummary {
  const evals = input.evaluations.filter((e) => inRange(e.date, input.from, input.to));
  const att = input.attendance.filter((a) => inRange(a.date, input.from, input.to));
  const caps = input.captaincies.filter((c) => inRange(c.date, input.from, input.to));
  const crit = (key: string, list: EvalRow[]) => list.map((e) => Number(e.ratings?.[key])).filter((v) => v >= 1 && v <= 5);
  const criteria = CRITERIA.map((c) => {
    const vals = crit(c.key, evals);
    const before = input.mid ? avg(crit(c.key, evals.filter((e) => e.date <= input.mid!))) : null;
    return { key: c.key, label: c.label, detail: c.detail, value: avg(vals), count: vals.length, before: input.mid && evals.some((e) => e.date > input.mid!) ? before : null };
  });
  const present = att.filter((a) => HERE.includes(a.status)).length;
  const wellbeing = WELLBEING.map((w) => {
    const vals = att.map((a) => a[w.key]).filter((v): v is number => typeof v === "number" && v >= 1 && v <= 10);
    return { key: w.key, label: w.label, detail: w.detail, reverse: w.reverse, value: avg(vals), count: vals.length };
  });
  const leads = caps.map((c) => c.leadership).filter((v): v is number => typeof v === "number");
  const scored = criteria.map((c) => c.value).filter((v): v is number => v !== null);
  return {
    global: avg(scored),
    attendance: { present, total: att.length, rate: att.length ? Math.round((present / att.length) * 100) : null },
    criteria,
    wellbeing,
    leadership: { times: caps.length, value: avg(leads) },
    coaches: new Set(evals.map((e) => e.coachId).filter(Boolean)).size,
    practices: new Set(evals.map((e) => e.date)).size,
    evaluated: evaluatedPractices(input.evaluations, input.from, input.to)
  };
}

/* ── Bulletin remis ou pas encore, et mot des éducateurs pour la famille (JP, 17 nov. 2026) ── */

/* ── Au moins 4 pratiques évaluées (JP, 26 nov. 2026) ── */

/** « Pour le bulletin, il faut au minimum 4 pratiques évaluées pour que ça fonctionne. » */
export const MIN_EVALUATED_PRACTICES = 4;

const hasRating = (e: EvalRow) => Object.values(e.ratings ?? {}).some((v) => Number(v) >= 1 && Number(v) <= 5);

/** Les pratiques de la période où au moins un éducateur l'a évaluée (évaluation rapide : au moins un critère noté). */
export function evaluatedPractices(evaluations: EvalRow[], from: string, to: string): number {
  return new Set(evaluations.filter((e) => inRange(e.date, from, to) && hasRating(e)).map((e) => e.activityId || e.date)).size;
}

/** Le bulletin peut-il être produit ? Sinon : « Pas encore assez de pratiques évaluées : X sur 4 ». */
/** Règle du 15 déc. 2026 (JP) : « tout ce qui nous a rejoint depuis moins de 6 pratiques, on n'a pas de bulletin pour
 *  eux ». Avec les présences connues, un bulletin se produit dès 6 pratiques présentes et au moins une pratique évaluée. */
export const MIN_PRESENT_PRACTICES = 6;

/** Arrivée tardive (JP, 15 déc. 2026) : une joueuse qui a commencé à l'Académie moins de 1 mois et 2 semaines avant la fin
 *  de la période n'a pas de bulletin maintenant ; le sien sera disponible en février. Sa famille remplit quand même le
 *  sondage de satisfaction, puis lit quand son bulletin sera prêt. */
export const LATE_JOIN_DAYS = 45;
export const LATE_BULLETIN_WHEN = "en février";

/** A-t-elle commencé moins de 45 jours avant la fin de la période ? `start` = sa première pratique (AAAA-MM-JJ). */
export function isLateJoiner(start: string | null, periodTo: string): boolean {
  if (!start) return false;
  const end = Date.parse(`${periodTo}T12:00:00Z`);
  const begin = Date.parse(`${start.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(end) && Number.isFinite(begin) && end - begin < LATE_JOIN_DAYS * 86400000;
}

/** Le message à la famille d'une joueuse arrivée tard : quand son bulletin sera prêt, et pourquoi. */
export function lateBulletinMessage(firstName: string): string {
  const name = firstName.trim() || "votre fille";
  return `Le bulletin de ${name} sera disponible ${LATE_BULLETIN_WHEN}. ${name} nous a rejoints il y a peu, et nous voulons assez de pratiques pour bien décrire sa progression. Merci pour votre patience.`;
}

/** Bulletins ajoutés à la main par JP (JP, 15 déc. 2026 : « mets-les moi aussi dans bulletin, je vais les évaluer ») :
 *  réglage `app_settings` « bulletins_ajoutes », liste JSON de clés `<inscription>:<période>` (même format que les
 *  bulletins confirmés). Une fille ajoutée a son bulletin, même sans assez de pratiques évaluées ni de présences. */
export const ADDED_BULLETINS_KEY = "bulletins_ajoutes";

/** Programmes sans bulletin (JP, 16 déc. 2026 : « pour les 2013-2012, il n'y a pas de bulletin ») : PV = Privilège Valkyria. */
export const NO_BULLETIN_PROGRAMS = ["PV"];
export const hasNoBulletin = (programId: string | null | undefined) => NO_BULLETIN_PROGRAMS.includes(String(programId ?? ""));
export const NO_BULLETIN_READINESS = { ready: false, count: 0, min: MIN_PRESENT_PRACTICES, message: "Pas de bulletin pour ce programme", none: true } as const;

export function bulletinReadiness(evaluated: number, present?: number, late = false, added = false): { ready: boolean; count: number; min: number; message: string | null; late?: boolean; none?: boolean } {
  if (added) return { ready: true, count: present ?? evaluated, min: MIN_PRESENT_PRACTICES, message: null };
  if (late) return { ready: false, count: present ?? evaluated, min: MIN_PRESENT_PRACTICES, message: `Arrivée récente : pas de bulletin cette fois, le sien sera disponible ${LATE_BULLETIN_WHEN}`, late: true };
  if (typeof present === "number") {
    const ready = present >= MIN_PRESENT_PRACTICES && evaluated >= 1;
    const message = ready
      ? null
      : present < MIN_PRESENT_PRACTICES
        ? `Pas de bulletin cette fois : ${present} pratique${present > 1 ? "s" : ""} sur ${MIN_PRESENT_PRACTICES} (arrivée récente)`
        : "Aucune pratique évaluée pour l'instant";
    return { ready, count: present, min: MIN_PRESENT_PRACTICES, message };
  }
  const ready = evaluated >= MIN_EVALUATED_PRACTICES;
  return { ready, count: evaluated, min: MIN_EVALUATED_PRACTICES, message: ready ? null : `Pas encore assez de pratiques évaluées : ${evaluated} sur ${MIN_EVALUATED_PRACTICES}` };
}

/** Le bulletin est remis à la famille à la date de fin de sa période (mi-saison, fin de saison), et seulement s'il a au
 *  moins 4 pratiques évaluées ; avant, la famille le voit flou avec « Bientôt disponible ». L'équipe le voit toujours. */
export function isReleased(range: PeriodRange, audience: "equipe" | "parent", ready = true): boolean {
  return audience === "equipe" || (!range.provisional && ready);
}

/** Bulletins retenus par JP (JP, 15 déc. 2026 : « bloque les bulletins, dis-moi quand tu les rends disponibles ») :
 *  réglage `app_settings` « bulletins_retenus », liste JSON des périodes gardées fermées aux familles même après leur date
 *  (ex. ["mi-saison"]). Retirer la période de la liste = le bulletin est remis (derrière le sondage, comme prévu). */
export const HELD_BULLETINS_KEY = "bulletins_retenus";
export function parseHeldBulletins(value: unknown): BulletinPeriod[] {
  let v: unknown = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return Array.isArray(v) ? (v.filter((x) => x === "mi-saison" || x === "fin-saison") as BulletinPeriod[]) : [];
}

/** Bulletins confirmés un par un par JP (JP, 15 déc. 2026 : « je dois les confirmer individuellement et pouvoir y
 *  rajouter les derniers détails ») : réglage « bulletins_confirmes », liste JSON de `registrationId:période`. Un
 *  bulletin retenu mais confirmé est remis à sa famille (derrière le sondage de 2 minutes). */
export const CONFIRMED_BULLETINS_KEY = "bulletins_confirmes";
export const bulletinKey = (registrationId: string, period: BulletinPeriod) => `${registrationId}:${period}`;
export function parseConfirmedBulletins(value: unknown): Set<string> {
  let v: unknown = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return new Set();
    }
  }
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /:(mi-saison|fin-saison)$/.test(x)) : []);
}
/** Retenu pour la famille : la période est retenue par JP et ce bulletin-là n'est pas encore confirmé. */
export function isHeldForFamily(held: BulletinPeriod[], confirmed: Set<string>, registrationId: string, period: BulletinPeriod): boolean {
  return held.includes(period) && !confirmed.has(bulletinKey(registrationId, period));
}

export const FAMILY_COMMENT_MIN = 40;
export const FAMILY_COMMENT_MAX = 1200;

/** Un mot pour la famille : assez long pour être utile, jamais une note interne copiée. Renvoie le problème, ou null. */
export function checkFamilyComment(text: string, firstName: string): string | null {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length < FAMILY_COMMENT_MIN) return `Écris au moins ${FAMILY_COMMENT_MIN} caractères : une force de ${firstName}, puis un point à travailler et comment.`;
  if (t.length > FAMILY_COMMENT_MAX) return `${FAMILY_COMMENT_MAX} caractères au plus : garde l'essentiel.`;
  return null;
}

/** « Où en est-elle ? » (JP, 15 déc. 2026 : « un parent qui lit notre bulletin doit clairement comprendre où sa fille se
 *  situe d'un point de vue physique, technique, psychologique ») : 4 volets, chacun avec son niveau, une phrase concrète
 *  et les faits sur lesquels on se base. Évaluations rapides des pratiques + fiches de match + sondage de la borne. */
export type ProfileKey = "technique" | "jeu" | "physique" | "mental";
export interface ProfileDomain {
  key: ProfileKey;
  title: string;
  question: string;
  value: number | null;
  meaning: string | null;
  facts: string[];
  /** Note donnée d'office (physique sans fiche de match) : pas de comparaison à son âge. */
  estimated?: boolean;
  /** Fin de saison : la valeur du portrait de départ (bulletin de mi-saison), pour montrer la progression. */
  before?: number | null;
}

/** Portrait de départ gardé au bulletin de mi-saison (JP, 16 déc. 2026 : « on veut offrir une progression, il faudra voir
 *  une différence entre le bulletin 1 et le 2 ») : app_settings « bulletin_portraits_depart ». */
export const STARTING_PORTRAITS_KEY = "bulletin_portraits_depart";
export interface StartingPortrait {
  global: number | null;
  volets: Partial<Record<ProfileKey, number | null>>;
  criteres: Record<string, number | null>;
}
export function parseStartingPortraits(raw: unknown): Record<string, StartingPortrait> {
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    return (v && typeof v === "object" && (v as any).girls && typeof (v as any).girls === "object" ? (v as any).girls : {}) as Record<string, StartingPortrait>;
  } catch {
    return {};
  }
}
/** Pose l'« avant » du portrait de départ sur les volets et les critères du bulletin de fin de saison. */
export function withStartingPortrait<T extends { profile: ProfileDomain[]; criteria: BulletinSummary["criteria"] }>(cur: T, start: StartingPortrait | null | undefined): T {
  if (!start) return cur;
  return {
    ...cur,
    profile: cur.profile.map((d) => {
      const b = start.volets?.[d.key];
      return typeof b === "number" && !d.estimated ? { ...d, before: b } : d;
    }),
    criteria: cur.criteria.map((c) => {
      const b = start.criteres?.[c.key];
      return typeof b === "number" ? { ...c, before: b } : c;
    })
  };
}
export interface MatchCriteriaRow {
  date: string;
  criteria: Record<string, number>;
}

const DOMAINS: { key: ProfileKey; title: string; question: string; practice: string | null; match: Record<string, string>; levels: [string, string, string, string, string] }[] = [
  {
    key: "technique",
    title: "Technique",
    question: "Le ballon dans ses pieds : l'arrêter, faire des passes et dribbler, avec ses deux pieds.",
    practice: "Ball mastery",
    match: { controle: "contrôle", passe: "passes", dribble: "dribble" },
    levels: [
      "Le ballon lui échappe encore souvent : on travaille le contrôle de base, des deux pieds, à chaque pratique.",
      "Elle garde le ballon quand elle a le temps, mais le perd dès qu'il y a de la pression ou de la vitesse.",
      "Elle contrôle et passe correctement. La prochaine marche : le faire tête levée et avec son pied le plus faible.",
      "Elle est à l'aise avec le ballon des deux pieds et ose dribbler. On vise maintenant la vitesse d'exécution.",
      "Le ballon est son ami : contrôle propre, dribble sous pression, des deux pieds. Elle sert d'exemple aux autres."
    ]
  },
  {
    key: "jeu",
    title: "Compréhension du jeu",
    question: "Savoir où aller, quoi faire avec le ballon, et faire ce qu'on pratique.",
    practice: "Prestation",
    match: { decision: "décisions", poste: "rôle au poste", demarquage: "démarquage", placement: "placement", transition: "repli et pressing", lecture: "lecture du jeu" },
    levels: [
      "Elle suit encore le ballon sans savoir où se placer : on l'aide avec des repères simples à chaque exercice.",
      "Elle comprend les consignes mais a de la difficulté à les appliquer en situation de jeu.",
      "Elle applique les thèmes travaillés dans les exercices ; en jeu, ses choix arrivent encore parfois en retard.",
      "Elle se place bien et fait souvent le bon choix (passer, conduire, tirer). On travaille la prise d'information avant de recevoir.",
      "Elle lit le jeu avant les autres : elle anticipe, se démarque et fait jouer son équipe."
    ]
  },
  {
    key: "physique",
    title: "Physique",
    question: "Courir vite, courir longtemps, et aller chercher le ballon contre une adversaire.",
    practice: null,
    match: { vitesse: "vitesse", endurance: "endurance", duels: "duels" },
    levels: [
      "Elle manque encore d'énergie dans l'effort : on la pousse à rester active jusqu'à la fin des exercices.",
      "Elle a de bons moments, mais son intensité baisse vite et elle hésite dans les duels.",
      "Elle tient l'effort et va au contact ; la vitesse et l'explosivité restent à développer.",
      "Rapide et engagée, elle garde son intensité presque tout le match.",
      "Un vrai moteur : vitesse, endurance et duels gagnés du début à la fin."
    ]
  },
  {
    key: "mental",
    title: "Mental et attitude",
    question: "Écouter, faire des efforts, croire en elle, se relever après une erreur et aider son équipe.",
    practice: "Attitude",
    match: { communication: "communication", attitude: "attitude" },
    levels: [
      "Elle a du mal à rester concentrée ou à accepter l'erreur : on l'accompagne avec patience et des objectifs simples.",
      "Bonne volonté, mais l'écoute et la concentration varient d'une pratique à l'autre.",
      "Elle écoute, fait les efforts demandés et respecte ses coéquipières. On veut la voir prendre plus de place.",
      "Attitude exemplaire : à l'écoute, elle se relève vite après une erreur et encourage les autres.",
      "Une leader positive : elle donne l'exemple, parle sur le terrain et tire le groupe vers le haut."
    ]
  }
];

const n1 = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

export function profileDomains(input: {
  summary: BulletinSummary;
  matches: MatchCriteriaRow[];
  theme?: { asked: number; correct: number };
  /** Parents : jamais le nombre de réponses ou d'évaluations (JP, 15 déc. 2026 : « ça ne le regarde pas »). */
  hideCounts?: boolean;
}): ProfileDomain[] {
  const { summary } = input;
  const plural = (n: number, w: string) => (input.hideCounts ? "" : ` (${n} ${w}${n > 1 ? "s" : ""})`);
  return DOMAINS.map((d) => {
    const facts: string[] = [];
    let estimated = false;
    let sum = 0;
    let weight = 0;
    if (d.practice) {
      const c = summary.criteria.find((x) => x.key === d.practice);
      if (c && c.value !== null && c.count) {
        sum += c.value * c.count;
        weight += c.count;
        facts.push(`Note des éducatrices en pratique : ${n1(c.value)} sur 5${plural(c.count, "évaluation")}`);
      }
    }
    const keys = Object.keys(d.match);
    const rated = input.matches.filter((m) => keys.some((k) => typeof m.criteria?.[k] === "number"));
    if (rated.length) {
      const parts: string[] = [];
      for (const k of keys) {
        const vals = rated.map((m) => m.criteria[k]).filter((v): v is number => typeof v === "number" && v >= 1 && v <= 5);
        if (!vals.length) continue;
        const a = vals.reduce((x, y) => x + y, 0) / vals.length;
        sum += a * vals.length;
        weight += vals.length;
        parts.push(`${d.match[k]} ${n1(a)}`);
      }
      if (parts.length) facts.push(`En match${plural(rated.length, "fiche")} : ${parts.join(" · ")} sur 5`);
    }
    // Physique sans fiche de match : 4 sur 5 (Bien) d'office, sans parler de fatigue, pas représentative des matchs (JP, 15 déc. 2026).
    if (d.key === "physique" && !weight) {
      sum += 4;
      weight += 1;
      facts.push("Sa vitesse et son endurance seront notées en match d'ici la fin de la saison.");
      estimated = true;
    }
    // Plus de « A reconnu le thème X fois sur Y au sondage » (JP, 15 déc. 2026) : le détail du sondage ne regarde pas les parents.
    if (d.key === "mental") {
      const fun = summary.wellbeing.find((w) => w.key === "practice_rating");
      if (fun && fun.value !== null) facts.push(`Plaisir qu'elle dit avoir aux pratiques : ${n1(fun.value)} sur 10${plural(fun.count, "réponse")}`);
      const conf = summary.wellbeing.find((w) => w.key === "confidence");
      if (conf && conf.value !== null) facts.push(`Confiance avec le ballon : ${n1(conf.value)} sur 10${plural(conf.count, "réponse")}`);
      if (summary.leadership.times) facts.push(`Capitaine ${summary.leadership.times} fois${summary.leadership.value !== null ? `, leadership ${n1(summary.leadership.value)} sur 5` : ""}`);
    }
    const value = weight ? Math.round((sum / weight) * 10) / 10 : null;
    const lvl = levelOf(value);
    const meaning = lvl ? d.levels[lvl.value - 1] : null;
    if (value === null) facts.push(d.key === "physique" ? "Pas encore évalué en match : ce volet sera observé d'ici la fin de la saison." : "Pas encore assez d'observations.");
    return { key: d.key, title: d.title, question: d.question, value, meaning, facts, estimated };
  });
}

/** Notes ajustées par JP dans un bulletin (JP, 15 déc. 2026 : « Mégane n'est pas encore à l'aise des deux pieds, descends
 *  la technique à 3,6 ») : app_settings « bulletin_ajustements », { "<inscription>:<période>": { "Ball mastery": 3.6 } }.
 *  La moyenne du critère est remplacée, l'évaluation globale et les 4 volets suivent ; les évaluations restent intactes. */
export const BULLETIN_ADJUSTMENTS_KEY = "bulletin_ajustements";
export function parseAdjustments(value: unknown): Record<string, Record<string, number>> {
  let v = value;
  if (typeof v === "string") {
    try { v = JSON.parse(v); } catch { return {}; }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, Record<string, number>> = {};
  for (const [k, crit] of Object.entries(v as Record<string, unknown>)) {
    if (!crit || typeof crit !== "object") continue;
    const ok: Record<string, number> = {};
    for (const [c, n] of Object.entries(crit as Record<string, unknown>)) if (typeof n === "number" && n >= 1 && n <= 5) ok[c] = n;
    if (Object.keys(ok).length) out[k] = ok;
  }
  return out;
}
export function applyAdjustments(summary: BulletinSummary, adj: Record<string, number> | undefined): BulletinSummary {
  if (!adj || !Object.keys(adj).length) return summary;
  // Une note donnée par JP à une fille jamais évaluée compte aussi dans ses volets (technique, jeu, mental) : count ≥ 1.
  const criteria = summary.criteria.map((c) => (typeof adj[c.key] === "number" ? { ...c, value: adj[c.key], count: c.count || 1 } : c));
  return { ...summary, criteria, global: avg(criteria.map((c) => c.value).filter((v): v is number => v !== null)) };
}

/* ── File des bulletins à confirmer (JP, 15 déc. 2026 : « un bouton pour passer à la prochaine joueuse, avec une
 *    courbe de progression, sans celles qui n'ont pas de bulletin à remettre ») ── */

export interface QueueGirl {
  id: string;
  name: string;
  confirmed: boolean;
}

/** Où en est JP : confirmés sur le total, la suivante pas encore confirmée (après celle-ci, en boucle) et la précédente. */
export function queueNav(list: QueueGirl[], currentId: string): { total: number; done: number; left: number; position: number | null; next: QueueGirl | null; prev: QueueGirl | null } {
  const total = list.length;
  const done = list.filter((g) => g.confirmed).length;
  const i = list.findIndex((g) => g.id === currentId);
  const after = i >= 0 ? [...list.slice(i + 1), ...list.slice(0, i)] : list;
  const next = after.find((g) => !g.confirmed && g.id !== currentId) ?? null;
  const prev = i > 0 ? list[i - 1] : i === 0 && total > 1 ? list[total - 1] : null;
  return { total, done, left: total - done, position: i >= 0 ? i + 1 : null, next, prev };
}

/** Match entre deux de nos équipes (adversaire « New Valkyria … ») : jamais dans le bulletin (JP, 15 déc. 2026). */
export function isInterTeamMatch(opponent: string | null | undefined): boolean {
  return /valkyria/i.test(String(opponent ?? ""));
}

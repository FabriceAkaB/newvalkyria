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
export const LEVELS = [
  { value: 1, label: "À travailler", color: "#d9534f" },
  { value: 2, label: "Fragile", color: "#e8893a" },
  { value: 3, label: "Correct", color: "#c9a227" },
  { value: 4, label: "Bien", color: "#8a5cd0" },
  { value: 5, label: "Excellent", color: "#4b1f78" }
] as const;

export function levelOf(value: number | null): (typeof LEVELS)[number] | null {
  if (value === null) return null;
  return LEVELS[Math.min(4, Math.max(0, Math.round(value) - 1))];
}

export const CRITERIA = [
  { key: "Ball mastery", label: "Ball mastery", detail: "Maîtrise du ballon des 2 pieds, tête levée" },
  { key: "Prestation", label: "Prestation", detail: "Ce qu'elle réalise en jeu : passes, duels, décisions" },
  { key: "Attitude", label: "Attitude", detail: "Écoute, effort, respect et esprit d'équipe" }
] as const;

export const WELLBEING = [
  { key: "practice_rating", label: "Plaisir général", detail: "Le plaisir qu'elle dit avoir eu aux pratiques", reverse: false },
  { key: "learning", label: "Apprentissage", detail: "A-t-elle appris quelque chose de nouveau ?", reverse: false },
  { key: "understanding", label: "Compréhension", detail: "A-t-elle compris ce qu'on devait faire ?", reverse: false },
  { key: "confidence", label: "Confiance avec le ballon", detail: "Comment elle se sent avec le ballon", reverse: false },
  { key: "fatigue", label: "Fatigue", detail: "Sa fatigue à la fin des pratiques (plus bas = plus en forme)", reverse: true }
] as const;
type WellKey = (typeof WELLBEING)[number]["key"];

/** Le bulletin cumule toutes les réponses données à chaque question du sondage sur la période, même une seule
 *  (apprentissage, compréhension et confiance n'ont été posées que du 9 au 19 nov. 2026) ; rien n'est effacé.
 *  Seule une question sans aucune réponse ne s'affiche pas (JP, 15 déc. 2026). */
export const WELLBEING_MIN_ANSWERS = 1;
export function shownWellbeing<T extends { count: number }>(rows: T[]): T[] {
  return rows.filter((w) => w.count >= WELLBEING_MIN_ANSWERS);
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

export function bulletinReadiness(evaluated: number, present?: number): { ready: boolean; count: number; min: number; message: string | null } {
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

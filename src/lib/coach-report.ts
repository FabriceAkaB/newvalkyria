import { plannedMissingLabel, plannedRequired } from "@/lib/planned-exercises";

/** Rapport de l'éducateur après chaque activité (Mandalart P1.2.08, P1.4.09, P1.5.06, P8.3.04) :
 *  règles pures, partagées entre le portail entraîneur, la paie et « Aujourd'hui ».
 *  - Évaluation rapide d'une joueuse : 3 échelles de 1 à 5 + une observation d'au moins 25 mots (30 caractères avant le 19 nov. 2026).
 *  - Contrôle de qualité : note trop courte, qui se répète, copiée d'une autre fille ou d'une séance précédente = refusée.
 *  - Les heures d'une activité ne comptent pour la paie que si la présence de l'éducateur est confirmée
 *    et le rapport complet (présences de toutes les joueuses + évaluation de chaque fille présente). */

export const QUICK_CRITERIA = ["Ball mastery", "Prestation", "Attitude"] as const;
export type QuickCriterion = (typeof QUICK_CRITERIA)[number];

export const QUICK_SCALE: { value: number; label: string }[] = [
  { value: 1, label: "À travailler" },
  { value: 2, label: "Fragile" },
  { value: 3, label: "Correct" },
  { value: 4, label: "Bien" },
  { value: 5, label: "Excellent" }
];

export const NOTE_MIN_CHARS = 30;

/** Paie et rapport à partir du 19 nov. 2026 (JP, 18 nov. 2026) :
 *  - les heures de terrain sont payées dès que la présence de l'éducateur est confirmée (MonClubSportif fait foi) ;
 *  - les coachs (« Entraîneur principal ») gagnent en plus 1 heure de rapport par pratique, payée seulement quand le
 *    rapport est fini ; sinon ils sont payés pour leurs heures de terrain seulement. L'assistant n'a pas d'heure de rapport.
 *  Le rapport fini :
 *  1. présences de toutes les joueuses ;
 *  2. évaluation de chaque fille présente : 3 notes de 1 à 5, chaque geste du ball mastery de 1 à 10 et une
 *     observation d'au moins NOTE_MIN_WORDS mots (son état aujourd'hui, comment elle progresse, un exemple vu) ;
 *     ball mastery à « Non » dans « Exercices prévus : faits ? » (ball-mastery-skip.ts) : pas de gestes, le rapport est complet sans eux ;
 *  3. sondage du jour : plaisir et fatigue de chaque fille présente ;
 *  4. retour du coach : 2 choses qui ont bien marché et 2 choses à améliorer ;
 *  5. à partir du 26 nov. 2026 : « Exercices prévus : faits ? », Oui ou Non pour chaque bloc du plan (planned-exercises.ts),
 *     une réponse partagée par les éducateurs de la pratique ; les pratiques d'avant n'en ont pas besoin. */
export const REPORT_RULE_V2_START = "2026-11-19";

/** Paie du 27 nov. 2026 (période du 8 au 21 nov.) : les pratiques du 8 au 18 nov. comptent comme si les rapports
 *  étaient faits (heure de rapport donnée aux coachs, rien de retenu pour le rapport) ; la vraie règle part du 19. */
export const REPORT_GRACE_FROM = "2026-11-08";

/** Une petite observation complète tient en 3 phrases courtes : son état du jour (≈ 8 mots), comment elle progresse
 *  (≈ 8 mots) et un exemple vu à la pratique (≈ 10 mots). D'où 25 mots au minimum. */
export const NOTE_MIN_WORDS = 25;

/** Retour sur la pratique : 2 points dans « bien marché » et 2 dans « à améliorer », d'au moins 4 mots chacun. */
export const DEBRIEF_MIN_POINTS = 2;
export const DEBRIEF_POINT_MIN_WORDS = 4;

/** L'heure de rapport : 1 h au taux de l'éducateur, pour les coachs seulement, UNE par jour de pratique même s'il y
 *  a deux pratiques ce jour-là, payée au complet (JP, 18 nov. 2026). Toutes les pratiques de filles de l'Académie. */
export const REPORT_HOUR = 1;
export const REPORT_HOUR_ROLES = ["Entraîneur principal"];
export const hasReportHour = (role: string | null | undefined) => REPORT_HOUR_ROLES.includes(String(role ?? ""));

/** Nombre de mots d'un texte (un mot = une suite de lettres ou de chiffres ; « l'équipe » compte pour 2). */
export const countWords = (s: string | null | undefined) => (String(s ?? "").match(/[\p{L}\p{N}]+/gu) ?? []).length;

const strictRule = (activityDate?: string | null) => Boolean(activityDate && activityDate.slice(0, 10) >= REPORT_RULE_V2_START);

/** Les points d'une liste écrite par l'éducateur (une ligne par point, puces et numéros enlevés), assez longs. */
export function debriefPoints(text: string | null | undefined): string[] {
  return String(text ?? "")
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
    .filter((l) => countWords(l) >= DEBRIEF_POINT_MIN_WORDS);
}

export function isDebriefComplete(d: { wentWell?: string | null; toImprove?: string | null } | null | undefined): boolean {
  return Boolean(d) && debriefPoints(d!.wentWell).length >= DEBRIEF_MIN_POINTS && debriefPoints(d!.toImprove).length >= DEBRIEF_MIN_POINTS;
}

/** La règle « rapport complet avant que les heures comptent » s'applique aux activités à partir de cette date ;
 *  les activités plus anciennes gardent l'ancienne règle (présence = heures payées). */
export const REPORT_RULE_START = "2026-11-02";

/** Types d'activité où l'éducateur remplit un rapport sur les joueuses (les matchs ont leur propre panneau). */
export const REPORT_REQUIRED_TYPES = ["Pratique", "Camp"];

/** Statuts de présence où la joueuse a participé : elle doit être évaluée et donner sa note de fin. */
export const PARTICIPATED = ["present", "late", "left_early"];

/* ── Notes ─────────────────────────────────────────────────────────── */

export const cleanNote = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, " ").trim();

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Mots significatifs d'une note (sans les prénoms donnés, sans les mots de 1 ou 2 lettres). */
function words(note: string, names: string[] = []): string[] {
  const skip = new Set(names.flatMap((n) => normalize(n).split(" ")).filter(Boolean));
  return normalize(note)
    .split(" ")
    .filter((w) => w.length > 2 && !skip.has(w));
}

/** Ressemblance entre deux notes, de 0 à 1 (coefficient de Dice sur les mots, prénoms retirés). */
export function noteSimilarity(a: string, b: string, names: string[] = []): number {
  const wa = words(a, names);
  const wb = words(b, names);
  if (!wa.length || !wb.length) return normalize(a) === normalize(b) ? 1 : 0;
  const counts = new Map<string, number>();
  for (const w of wa) counts.set(w, (counts.get(w) ?? 0) + 1);
  let common = 0;
  for (const w of wb) {
    const n = counts.get(w) ?? 0;
    if (n > 0) {
      common += 1;
      counts.set(w, n - 1);
    }
  }
  return (2 * common) / (wa.length + wb.length);
}

export const SAME_ACTIVITY_LIMIT = 0.8;
export const PREVIOUS_SESSION_LIMIT = 0.9;

export interface NoteToCompare {
  playerName: string;
  note: string;
  /** Date de l'activité (AAAA-MM-JJ), pour les notes des séances précédentes. */
  date?: string;
}

export interface NoteCheck {
  ok: boolean;
  code?: "trop-court" | "repetitif" | "autre-joueuse" | "seance-precedente";
  message?: string;
}

/** Élision devant une voyelle : « celle d'Alexia », « qu'Alexia ». */
const startsWithVowel = (name: string) => /^[aeiouyhàâéèêëîïôûü]/i.test(name.trim());
const de = (name: string) => (startsWithVowel(name) ? `d'${name}` : `de ${name}`);
const que = (name: string) => (startsWithVowel(name) ? `qu'${name}` : `que ${name}`);

const dateFr = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long" });

/** Vérifie une note avant de l'enregistrer. Les messages s'adressent à l'éducateur, en mots simples. */
export function checkNote(input: {
  note: string;
  playerFirstName: string;
  /** Notes déjà écrites pour les autres filles de la même activité. */
  sameActivity: NoteToCompare[];
  /** Notes écrites par le même éducateur dans les séances précédentes (toutes joueuses). */
  previous: NoteToCompare[];
}): NoteCheck {
  const note = cleanNote(input.note);
  const first = input.playerFirstName.trim() || "la joueuse";
  const w = words(note);
  const distinct = new Set(w).size;
  // Une note qui se répète est refusée comme telle, même courte (« bien bien bien… », « aaaaaa »).
  if (/(.)\1{5,}/i.test(note.replace(/\s/g, "")) || (w.length >= 6 && distinct / w.length < 0.5)) {
    return { ok: false, code: "repetitif", message: `Cette note se répète. Décris en tes mots ce que ${first} a vécu aujourd'hui.` };
  }
  const count = countWords(note);
  if (count < NOTE_MIN_WORDS) {
    const left = NOTE_MIN_WORDS - count;
    return {
      ok: false,
      code: "trop-court",
      message: `Encore ${left} mot${left > 1 ? "s" : ""} (minimum ${NOTE_MIN_WORDS}) : écris comment ${first} était aujourd'hui, comment elle progresse et un exemple que tu as vu.`
    };
  }
  if (distinct < 4) {
    return { ok: false, code: "repetitif", message: `Cette note se répète. Décris en tes mots ce que ${first} a vécu aujourd'hui.` };
  }

  const names = (other: string) => [input.playerFirstName, other];
  for (const other of input.sameActivity) {
    if (noteSimilarity(note, other.note, names(other.playerName)) >= SAME_ACTIVITY_LIMIT) {
      return {
        ok: false,
        code: "autre-joueuse",
        message: `Cette note ressemble trop à celle ${de(other.playerName)}. Chaque fille a sa propre note : qu'est-ce ${que(first)} a fait de différent ?`
      };
    }
  }
  for (const old of input.previous) {
    if (noteSimilarity(note, old.note, names(old.playerName)) >= PREVIOUS_SESSION_LIMIT) {
      return {
        ok: false,
        code: "seance-precedente",
        message: `Tu as déjà écrit cette note${old.date ? ` le ${dateFr(old.date)}` : ""} (pour ${old.playerName}). Écris ce que tu as vu aujourd'hui.`
      };
    }
  }
  return { ok: true };
}

/** Une évaluation rapide est complète quand les 3 échelles sont notées et l'observation est assez longue :
 *  au moins 25 mots pour les pratiques à partir du 19 nov. 2026 (`activityDate`), 30 caractères avant. */
export function isQuickEvaluationComplete(ev: { ratings?: Record<string, number> | null; comment?: string | null } | null | undefined, activityDate?: string | null): boolean {
  if (!ev) return false;
  const r = ev.ratings ?? {};
  const long = strictRule(activityDate) ? countWords(ev.comment) >= NOTE_MIN_WORDS : cleanNote(ev.comment).length >= NOTE_MIN_CHARS;
  return QUICK_CRITERIA.every((c) => Number(r[c]) >= 1 && Number(r[c]) <= 5) && long;
}

/** Ce qui manque encore pour qu'une évaluation s'enregistre, nommé un par un (JP, 1er déc. 2026 : une éducatrice avait
 *  30 mots sur 25 et lisait seulement « À compléter », sans savoir qu'il manquait une note plus haut dans la page). */
export function missingForEvaluation(
  d: { ratings?: Record<string, number> | null; scores?: Record<string, number> | null; note?: string | null },
  gestures: string[] = []
): { ratings: QuickCriterion[]; gestures: string[]; words: number; labels: string[] } {
  const has = (v: unknown, max: number) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= max;
  const ratings = QUICK_CRITERIA.filter((c) => !has(d.ratings?.[c], 5));
  const missing = gestures.filter((g) => !has(d.scores?.[g], 10));
  const words = Math.max(0, NOTE_MIN_WORDS - countWords(d.note));
  return { ratings, gestures: missing, words, labels: [...ratings, ...missing, ...(words ? [`${words} mot${words > 1 ? "s" : ""}`] : [])] };
}

/* ── Rapport d'une activité ─────────────────────────────────────────── */

export interface ReportPlayer {
  registrationId: string;
  name: string;
}

export interface ReportAttendance {
  registration_id: string;
  status: string;
  practice_rating?: number | null;
  fatigue?: number | null;
}

export interface ReportEvaluation {
  registration_id: string;
  ratings?: Record<string, number> | null;
  comment?: string | null;
}

export interface ReportStatus {
  /** Un rapport sur les joueuses est demandé pour cette activité. */
  required: boolean;
  expected: number;
  participated: number;
  attendanceMissing: string[];
  evaluationsMissing: string[];
  feedbackMissing: string[];
  /** Présences + évaluations complètes, et depuis le 19 nov. 2026 le sondage du jour aussi (ce qui compte pour la paie). */
  complete: boolean;
  /** La règle du 19 nov. 2026 s'applique : il faut aussi le retour de chaque éducateur (2 + 2). */
  strict: boolean;
  /** Éducateurs dont le retour est complet (2 choses qui ont bien marché, 2 à améliorer). */
  debriefDone: string[];
  /** Exercices prévus sans réponse Oui / Non (compte dans `complete` à partir du 26 nov. 2026, planned-exercises.ts). */
  plannedMissing?: number;
}

/** Programmes de garçons : pas de rapport ni d'heure de rapport (le rapport est pour les programmes de filles). */
export const isBoysActivity = (a: { title?: string | null; category?: string | null }) => /gar[cç]on/i.test(`${a.title ?? ""} ${a.category ?? ""}`);

export function reportRequired(activity: { activity_type: string; organization?: string | null; title?: string | null; category?: string | null; report_waived_at?: string | null }, rosterSize: number): boolean {
  // `report_waived_at` : JP a décidé qu'aucun rapport n'est possible pour cette pratique (ex. 7 et 9 déc. 2026).
  return REPORT_REQUIRED_TYPES.includes(activity.activity_type) && !activity.organization && !isBoysActivity(activity) && !activity.report_waived_at && rosterSize > 0;
}

export function computeReport(input: {
  activity: { activity_type: string; organization?: string | null; activity_date?: string | null; title?: string | null; category?: string | null; report_waived_at?: string | null };
  roster: ReportPlayer[];
  attendance: ReportAttendance[];
  evaluations: ReportEvaluation[];
  debriefs?: { coachId: string; wentWell: string | null; toImprove: string | null }[];
  /** « Exercices prévus : faits ? » : blocs du plan et blocs répondus (Oui ou Non). */
  planned?: { total: number; answered: number };
  /** « Sondage pas complété » accepté par JP : le rapport n'attend pas les réponses des filles. */
  surveySkipped?: boolean;
}): ReportStatus {
  const required = reportRequired(input.activity, input.roster.length);
  const strict = strictRule(input.activity.activity_date ? String(input.activity.activity_date) : null);
  const att = new Map(input.attendance.map((a) => [a.registration_id, a]));
  const evaluated = new Set(input.evaluations.filter((e) => isQuickEvaluationComplete(e, strict ? REPORT_RULE_V2_START : null)).map((e) => e.registration_id));
  const attendanceMissing: string[] = [];
  const evaluationsMissing: string[] = [];
  const feedbackMissing: string[] = [];
  let participated = 0;
  for (const p of input.roster) {
    const a = att.get(p.registrationId);
    if (!a) {
      attendanceMissing.push(p.name);
      continue;
    }
    if (!PARTICIPATED.includes(a.status)) continue;
    participated += 1;
    if (!evaluated.has(p.registrationId)) evaluationsMissing.push(p.name);
    if (!input.surveySkipped && (a.practice_rating == null || a.fatigue == null)) feedbackMissing.push(p.name);
  }
  const plannedMissing = input.planned && plannedRequired(input.activity.activity_date ? String(input.activity.activity_date) : null, input.planned.total) ? Math.max(0, input.planned.total - input.planned.answered) : 0;
  return {
    required,
    expected: input.roster.length,
    participated,
    attendanceMissing,
    evaluationsMissing,
    feedbackMissing,
    complete: !required || (attendanceMissing.length === 0 && evaluationsMissing.length === 0 && (!strict || feedbackMissing.length === 0) && plannedMissing === 0),
    strict,
    debriefDone: (input.debriefs ?? []).filter(isDebriefComplete).map((d) => d.coachId),
    plannedMissing
  };
}

/* ── Paie : les heures comptent-elles ? ─────────────────────────────── */

export type PayHold = "presence" | "rapport";

export const PAY_HOLD_LABEL: Record<PayHold, string> = {
  presence: "Présence pas confirmée dans MonClubSportif",
  rapport: "Rapport pas fini (présences, évaluations, sondage du jour, exercices prévus ou retour 2 + 2)"
};

/** Raison pour laquelle les heures de terrain d'une assignation ne comptent pas encore, ou null si elles comptent.
 *  Jusqu'au 18 nov. 2026 : présence confirmée et rapport complet. À partir du 19 nov. : la présence seulement
 *  (le rapport donne l'heure de rapport des coachs, voir `reportHour`). */
export function payHold(input: {
  activityDate: string;
  status: string;
  confirmed: boolean;
  report: (Pick<ReportStatus, "required" | "complete"> & Partial<Pick<ReportStatus, "strict" | "debriefDone">>) | null;
  coachId?: string;
}): PayHold | null {
  if (input.activityDate < REPORT_RULE_START || input.status !== "present") return null;
  if (!input.confirmed) return "presence";
  if (input.activityDate >= REPORT_GRACE_FROM) return null;
  if (input.report && input.report.required && !input.report.complete) return "rapport";
  return null;
}

/** L'heure de rapport d'un coach pour une pratique : due (il y a droit) et gagnée (rapport fini et son retour 2 + 2 ;
 *  du 8 au 18 nov. 2026, gagnée d'office). Une seule par jour : voir `dailyReportHours`. */
/** Date de péremption du rapport (JP, 18 déc. 2026) : pour les pratiques à partir du 18 déc., un rapport pas fini
 *  dans les 72 h qui suivent la fin de la pratique fait disparaître l'heure de rapport du jour (elle ne reste pas
 *  « retenue »). Le rapport fini compte à l'heure de `coach_assignments.report_confirmed_at`. JP peut toujours
 *  l'accorder à la main (`report_hour_granted_at`). */
export const REPORT_EXPIRY_FROM = "2026-12-18";
export const REPORT_EXPIRY_HOURS = 72;

/** Limite pour finir le rapport d'une pratique (ms), ou null si la règle ne s'applique pas (pratique d'avant). */
export function reportDeadlineMs(activityDate: string, endTime: string | null | undefined): number | null {
  if (activityDate < REPORT_EXPIRY_FROM || !endTime) return null;
  return activityEndMs(activityDate, String(endTime).slice(0, 5)) + REPORT_EXPIRY_HOURS * 3_600_000;
}

/** La limite en mots, heure de Montréal (« lundi 21 déc., 21 h 05 »). */
export function deadlineLabel(ms: number): string {
  const d = new Date(ms);
  const day = d.toLocaleDateString("fr-CA", { timeZone: "America/Toronto", weekday: "long", day: "numeric", month: "short" });
  const [h, m] = d.toLocaleTimeString("en-GB", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit" }).split(":");
  return `${day}, ${parseInt(h, 10)} h ${m}`;
}

export function reportHour(input: {
  activityDate: string;
  status: string;
  role: string | null | undefined;
  coachId: string;
  report: (Pick<ReportStatus, "required" | "complete"> & Partial<Pick<ReportStatus, "strict" | "debriefDone">>) | null;
  /** Fin de la pratique (« 19:25 ») et moment où le rapport a été fini : pour la date de péremption. */
  endTime?: string | null;
  confirmedAt?: string | null;
  nowMs?: number;
}): { due: boolean; earned: boolean; expired?: boolean; deadlineMs?: number | null } {
  const due = input.activityDate >= REPORT_GRACE_FROM && input.status === "present" && hasReportHour(input.role) && Boolean(input.report?.required);
  if (!due) return { due: false, earned: false };
  if (input.activityDate < REPORT_RULE_V2_START) return { due: true, earned: true };
  const earned = Boolean(input.report?.complete) && (input.report?.debriefDone ?? []).includes(input.coachId);
  const deadlineMs = reportDeadlineMs(input.activityDate, input.endTime);
  if (deadlineMs != null) {
    const doneAt = input.confirmedAt ? Date.parse(input.confirmedAt) : null;
    const doneInTime = doneAt != null && doneAt <= deadlineMs;
    const now = input.nowMs ?? Date.now();
    if (now > deadlineMs && !doneInTime) return { due: false, earned: false, expired: true, deadlineMs };
  }
  return deadlineMs != null ? { due: true, earned, deadlineMs } : { due: true, earned };
}

/** Une heure de rapport par coach et par jour : portée par sa dernière pratique de la journée, gagnée quand le rapport
 *  de chaque pratique de ce jour-là est fini. Les autres pratiques du jour n'ont pas d'heure de rapport. */
export function dailyReportHours<T extends { key: string; coachId: string; date: string; start: string; due: boolean; earned: boolean; expired?: boolean; deadlineMs?: number | null }>(items: T[]): Map<string, { due: boolean; earned: boolean; expired?: boolean; deadlineMs?: number | null }> {
  const out = new Map<string, { due: boolean; earned: boolean; expired?: boolean; deadlineMs?: number | null }>();
  const days = new Map<string, T[]>();
  for (const it of items) {
    out.set(it.key, { due: false, earned: false });
    if (!it.due && !it.expired) continue;
    const k = `${it.coachId}|${it.date}`;
    days.set(k, [...(days.get(k) ?? []), it]);
  }
  for (const list of days.values()) {
    const last = [...list].sort((a, b) => a.start.localeCompare(b.start)).at(-1)!;
    // Un rapport du jour périmé = l'heure de rapport du jour disparaît (JP, 18 déc. 2026).
    if (list.some((x) => x.expired)) {
      out.set(last.key, { due: false, earned: false, expired: true });
      continue;
    }
    const deadlines = list.map((x) => x.deadlineMs).filter((x): x is number => typeof x === "number");
    const earned = list.every((x) => x.earned);
    out.set(last.key, deadlines.length ? { due: true, earned, deadlineMs: Math.min(...deadlines) } : { due: true, earned });
  }
  return out;
}

/** Ce qui manque au rapport d'un éducateur, en mots simples (portail, Ma paie, admin). */
/** « stella ROY » → « Stella R. » */
const shortName = (full: string) => {
  const parts = String(full).trim().split(/\s+/);
  const first = (parts[0] ?? "").toLowerCase().replace(/(^|-)\p{L}/gu, (c) => c.toUpperCase());
  const last = parts.length > 1 ? `${parts[parts.length - 1].charAt(0).toUpperCase()}.` : "";
  return [first, last].filter(Boolean).join(" ");
};

export function reportMissing(report: ReportStatus | null | undefined, coachId?: string): string[] {
  if (!report?.required) return [];
  const out: string[] = [];
  const n = (k: number, one: string, many: string) => `${k} ${k > 1 ? many : one}`;
  if (report.attendanceMissing.length) out.push(n(report.attendanceMissing.length, "présence à marquer", "présences à marquer"));
  // Nommer les filles (JP, 28 nov. 2026 : Maéva ne voyait pas laquelle manquait) : prénom + initiale, 4 au plus.
  if (report.evaluationsMissing.length) {
    const who = report.evaluationsMissing.length <= 4 ? ` (${report.evaluationsMissing.map(shortName).join(", ")})` : "";
    out.push(`${n(report.evaluationsMissing.length, "évaluation à faire", "évaluations à faire")}${who}`);
  }
  if (report.strict && report.feedbackMissing.length) out.push(n(report.feedbackMissing.length, "fille sans sondage du jour", "filles sans sondage du jour"));
  const planned = plannedMissingLabel(report.plannedMissing ?? 0);
  if (planned) out.push(planned);
  if (report.strict && coachId && !report.debriefDone.includes(coachId)) out.push("ton retour : 2 choses qui ont bien marché et 2 à améliorer");
  return out;
}

/** Une date et une heure de Montréal (« 2026-11-09 », « 19:25 ») en millisecondes : début ou fin d'une activité,
 *  pour la relance à 24 h et l'étape ouverte par défaut dans le portail. */
export function activityEndMs(date: string, endTime: string): number {
  const [h, m] = endTime.split(":").map((n) => parseInt(n, 10));
  // Décalage de Montréal ce jour-là : midi UTC donne 07 h l'hiver (UTC-5), 08 h l'été (UTC-4).
  const base = Date.parse(`${date}T00:00:00Z`);
  const offsetH = new Date(`${date}T12:00:00Z`).toLocaleString("en-US", { timeZone: "America/Toronto", hour: "2-digit", hour12: false }) === "07" ? 5 : 4;
  return base + ((h + offsetH) * 60 + (m || 0)) * 60000;
}

/** Résumé d'une semaine de routines de fin (note de la pratique et fatigue, sur 10). */
export interface FeedbackWeek {
  weekStart: string;
  count: number;
  rating: number | null;
  fatigue: number | null;
}

const mondayOf = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 86400000).toISOString().slice(0, 10);
};

export function feedbackByWeek(rows: { date: string; practice_rating: number | null; fatigue: number | null }[]): FeedbackWeek[] {
  const weeks = new Map<string, { n: number; r: number; rn: number; f: number; fn: number }>();
  for (const row of rows) {
    if (row.practice_rating == null && row.fatigue == null) continue;
    const k = mondayOf(row.date);
    const w = weeks.get(k) ?? { n: 0, r: 0, rn: 0, f: 0, fn: 0 };
    w.n += 1;
    if (row.practice_rating != null) {
      w.r += row.practice_rating;
      w.rn += 1;
    }
    if (row.fatigue != null) {
      w.f += row.fatigue;
      w.fn += 1;
    }
    weeks.set(k, w);
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return [...weeks.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([weekStart, w]) => ({ weekStart, count: w.n, rating: w.rn ? round(w.r / w.rn) : null, fatigue: w.fn ? round(w.f / w.fn) : null }));
}

export const montrealTimeMs = activityEndMs;

/** Étape du portail ouverte par défaut selon l'heure : avant, pendant ou après l'activité. */
export function defaultStepFor(date: string, startTime: string, endTime: string, now: number = Date.now()): "avant" | "pendant" | "apres" {
  if (now < activityEndMs(date, startTime) - 15 * 60000) return "avant";
  if (now <= activityEndMs(date, endTime) - 10 * 60000) return "pendant";
  return "apres";
}

/** L'activité a-t-elle commencé ? (heure de Montréal) */
export const hasStarted = (date: string, startTime: string, now: number = Date.now()) => activityEndMs(date, startTime) <= now;

/* ── Espace coaching : joueuses à surveiller ────────────────────────── */

export interface WatchInput {
  /** Évaluations rapides, de la plus ancienne à la plus récente. */
  evaluations: { date: string; ratings: Record<string, number> | null }[];
  /** Routine de fin, de la plus ancienne à la plus récente. */
  feedback: { date: string; practice_rating: number | null; fatigue: number | null }[];
}

/** Pourquoi suivre une joueuse de près (dernières pratiques) : attitude ou prestation basses, fatigue élevée,
 *  pratique mal notée par elle-même, ou une échelle en baisse nette. Liste vide = rien à signaler. */
export function watchReasons({ evaluations, feedback }: WatchInput): string[] {
  const reasons: string[] = [];
  const recent = evaluations.slice(-3);
  const avg = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);
  const avgOf = (list: typeof evaluations, c: string) => avg(list.map((e) => Number(e.ratings?.[c])).filter((v) => v >= 1 && v <= 5));
  for (const c of ["Attitude", "Prestation"]) {
    const a = avgOf(recent, c);
    if (recent.length >= 2 && a !== null && a <= 2) reasons.push(`${c} basse aux dernières pratiques (${a.toLocaleString("fr-CA", { maximumFractionDigits: 1 })}/5)`);
  }
  if (evaluations.length >= 6) {
    for (const c of QUICK_CRITERIA) {
      const before = avgOf(evaluations.slice(-6, -3), c);
      const now = avgOf(recent, c);
      if (before !== null && now !== null && before - now >= 1) reasons.push(`${c} en baisse (${before.toFixed(1)} → ${now.toFixed(1)})`.replace(/\./g, ","));
    }
  }
  const lastFb = feedback.filter((f) => f.practice_rating != null || f.fatigue != null).slice(-2);
  if (lastFb.length && lastFb.every((f) => (f.fatigue ?? 0) >= 8)) reasons.push(`Très fatiguée (${lastFb.map((f) => f.fatigue).join(", ")}/10)`);
  if (lastFb.length && lastFb.every((f) => f.practice_rating != null && f.practice_rating <= 5)) reasons.push(`N'aime pas les pratiques en ce moment (${lastFb.map((f) => f.practice_rating).join(", ")}/10)`);
  return reasons;
}

/** Vérification du soir (JP, 24 déc. 2026 : « à la fin de chaque journée, relire MonClubSportif et s'assurer que les
 *  gens étaient bien là et que les rapports sont remplis à temps »). Le robot lit déjà les présences à 22 h et 23 h ;
 *  juste après, ce contrôle dit qui était là, quels rapports manquent, et lesquels approchent de leur limite.
 *
 *  Les délais comptent à partir de la fin de la pratique : 3 jours pour finir (`REPORT_EXPIRY_HOURS`), puis en retard,
 *  et fermé après 5 jours. « Fermé » compte pour le bonus ; il ne retire jamais une heure de terrain. Règles pures, testées. */

import type { PayrollRow } from "@/lib/coach-payroll-data";
import { payDateForLine } from "@/lib/pay-periods";
import { activityEndMs, deadlineLabel, hasReportHour, REPORT_EXPIRY_FROM, REPORT_EXPIRY_HOURS, REPORT_RULE_START } from "@/lib/coach-report";

const HOUR = 3_600_000;
export const REPORT_DAYS = REPORT_EXPIRY_HOURS / 24;
/** Après 5 jours, un rapport ne se rattrape plus (JP : « ils sont off »). */
export const REPORT_CLOSED_DAYS = 5;
/** « Bientôt » : la limite tombe avant le prochain soir et demi. */
export const SOON_HOURS = 36;

export type ReportState = "a-temps" | "a-faire" | "bientot" | "en-retard" | "fait-en-retard" | "ferme" | "accepte" | "sans-date";
export const REPORT_STATE_LABEL: Record<ReportState, string> = {
  "a-temps": "Remis à temps",
  "a-faire": "À faire",
  bientot: "À finir bientôt",
  "en-retard": "En retard",
  "fait-en-retard": "Remis en retard",
  ferme: "Fermé",
  accepte: "Accepté par toi",
  "sans-date": "Fini, date inconnue"
};
/** Ce qui compte comme un retard pour le bonus. */
export const LATE_STATES: ReportState[] = ["en-retard", "fait-en-retard", "ferme"];
export const isLateReport = (s: ReportState) => LATE_STATES.includes(s);

export function reportState(i: { endMs: number; doneAtMs: number | null; complete: boolean; excused?: boolean; nowMs: number }): ReportState {
  const deadline = i.endMs + REPORT_DAYS * 24 * HOUR;
  const closes = i.endMs + REPORT_CLOSED_DAYS * 24 * HOUR;
  if (i.excused) return "accepte";
  // Fini une fois = remis à cette date, même si une fille ajoutée après dans MonClubSportif rouvre le rapport.
  if (i.doneAtMs !== null) return i.doneAtMs <= deadline ? "a-temps" : i.doneAtMs <= closes ? "fait-en-retard" : "ferme";
  // Complet sans date gardée : jamais compté contre l'éducateur.
  if (i.complete) return i.nowMs <= deadline ? "a-temps" : "sans-date";
  if (i.nowMs > closes) return "ferme";
  if (i.nowMs > deadline) return "en-retard";
  return deadline - i.nowMs <= SOON_HOURS * HOUR ? "bientot" : "a-faire";
}

export interface ReportItem {
  assignmentId: string;
  activityId: string;
  coachId: string;
  name: string;
  date: string;
  start: string;
  label: string;
  state: ReportState;
  deadline: string;
  deadlineMs: number;
  missing: string[];
  doneAt: string | null;
}

const dayOf = (r: Pick<PayrollRow, "activityDate">) => String(r.activityDate).slice(0, 10);
const ended = (r: PayrollRow, nowMs: number) => activityEndMs(dayOf(r), r.activityEnd) <= nowMs;

/** Un rapport par pratique et par coach, depuis que le délai de 3 jours existe (18 déc. 2026). JP n'est jamais compté. */
export function reportItems(rows: PayrollRow[], o: { nowMs: number; from?: string; to?: string; skipCoachId?: string | null }): ReportItem[] {
  const from = o.from && o.from > REPORT_EXPIRY_FROM ? o.from : REPORT_EXPIRY_FROM;
  return rows
    .filter((r) => r.attendance === "present" && r.confirmed && r.reportMissing && !r.practiceCancelled && r.coachId !== o.skipCoachId && hasReportHour(r.role) && dayOf(r) >= from && (!o.to || dayOf(r) <= o.to) && ended(r, o.nowMs))
    .map((r) => {
      const endMs = activityEndMs(dayOf(r), r.activityEnd);
      const deadlineMs = endMs + REPORT_DAYS * 24 * HOUR;
      return {
        assignmentId: r.assignmentId,
        activityId: r.activityId,
        coachId: r.coachId,
        name: r.coachName,
        date: dayOf(r),
        start: r.activityStart,
        label: r.activityLabel,
        state: reportState({ endMs, doneAtMs: r.reportConfirmedAt ? Date.parse(r.reportConfirmedAt) : null, complete: r.missingDetail.length === 0, excused: r.reportExcused, nowMs: o.nowMs }),
        deadline: deadlineLabel(deadlineMs),
        deadlineMs,
        missing: r.missingDetail,
        doneAt: r.reportConfirmedAt ?? null
      };
    })
    .sort((a, b) => a.deadlineMs - b.deadlineMs || a.name.localeCompare(b.name, "fr"));
}

export interface CoachPunctuality {
  coachId: string;
  name: string;
  onTime: number;
  late: number;
  open: number;
}
/** Assiduité de chaque coach : à temps, en retard, encore à faire. */
export function punctuality(items: ReportItem[]): CoachPunctuality[] {
  const by = new Map<string, CoachPunctuality>();
  for (const i of items) {
    const c = by.get(i.coachId) ?? { coachId: i.coachId, name: i.name, onTime: 0, late: 0, open: 0 };
    if (isLateReport(i.state)) c.late++;
    else if (i.state === "a-faire" || i.state === "bientot") c.open++;
    else c.onTime++;
    by.set(i.coachId, c);
  }
  return [...by.values()].sort((a, b) => b.late - a.late || a.name.localeCompare(b.name, "fr"));
}

export interface FinishedReport {
  assignmentId: string;
  activityId: string;
  name: string;
  date: string;
  start: string;
  label: string;
  state: ReportState;
  doneAt: string;
  /** La paie où l'heure de rapport de cette journée entre ; null = pas gagnée (retard, ou un autre rapport du jour à finir). */
  payDate: string | null;
}
/** Les rapports finis et la paie qu'ils touchent (JP, 24 déc. 2026 : « check la date où ils ont été approuvés, et mets-les
 *  dans la paie concernée ») : c'est le dernier rapport fini de la journée qui décide. Le plus récent d'abord. */
export function finishedReports(items: ReportItem[], today: string): FinishedReport[] {
  return items
    .filter((i): i is ReportItem & { doneAt: string } => i.doneAt !== null)
    .map((i) => {
      const day = items.filter((x) => x.coachId === i.coachId && x.date === i.date);
      const last = day.map((x) => x.doneAt).filter((x): x is string => x !== null).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1)!;
      const earned = day.every((x) => x.state === "a-temps" || x.state === "accepte");
      return { assignmentId: i.assignmentId, activityId: i.activityId, name: i.name, date: i.date, start: i.start, label: i.label, state: i.state, doneAt: i.doneAt, payDate: earned ? payDateForLine({ date: i.date, state: "compte", earnedAt: last }, today) : null };
    })
    .sort((a, b) => Date.parse(b.doneAt) - Date.parse(a.doneAt));
}

export interface PresenceItem {
  assignmentId: string;
  activityId: string;
  name: string;
  date: string;
  start: string;
  label: string;
}
/** Présences d'éducateurs que MonClubSportif n'a pas confirmées : ni payées, ni comptées. */
export function presenceItems(rows: PayrollRow[], o: { nowMs: number; from: string; skipCoachId?: string | null }): PresenceItem[] {
  return rows
    .filter((r) => r.attendance === "present" && !r.confirmed && !r.practiceCancelled && r.coachId !== o.skipCoachId && dayOf(r) >= (o.from > REPORT_RULE_START ? o.from : REPORT_RULE_START) && ended(r, o.nowMs))
    .map((r) => ({ assignmentId: r.assignmentId, activityId: r.activityId, name: r.coachName, date: dayOf(r), start: r.activityStart, label: r.activityLabel }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

export interface DayActivity {
  activityId: string | null;
  start: string;
  label: string;
  /** Éducateurs confirmés présents. */
  confirmed: string[];
  waiting: string[];
  absent: string[];
}
/** Les activités de la journée et qui y était. */
export function dayActivities(practices: { activityId: string | null; date: string; start: string; end: string | null; group: string }[], rows: PayrollRow[], day: string, nowMs: number): DayActivity[] {
  return practices
    .filter((p) => p.date === day && activityEndMs(day, p.end ?? p.start) <= nowMs)
    .map((p) => {
      const mine = p.activityId ? rows.filter((r) => r.activityId === p.activityId && !r.practiceCancelled) : [];
      const names = (f: (r: PayrollRow) => boolean) => mine.filter(f).map((r) => r.coachName);
      return { activityId: p.activityId, start: p.start, label: p.group, confirmed: names((r) => r.attendance === "present" && r.confirmed), waiting: names((r) => r.attendance === "present" && !r.confirmed), absent: names((r) => r.attendance === "absent") };
    });
}

/* ── Le relevé gardé chaque soir ─────────────────────────────── */

export interface EveningRecord {
  day: string;
  at: string;
  /** Lecture de MonClubSportif : null = réussie, sinon pourquoi elle a échoué. */
  mcsProblem: string | null;
  activities: number;
  /** Activités terminées sans aucun éducateur confirmé. */
  noCoach: number;
  unconfirmed: number;
  reportsSoon: number;
  reportsLate: number;
  reportsClosed: number;
  /** La première paie que l'argent mis de côté ne couvre pas ; null = couverte ou montant pas noté. */
  shortOn: string | null;
}
export interface EveningState {
  remind: boolean;
  records: EveningRecord[];
  /** Rapports déjà rappelés (assignations) : un seul rappel par rapport. */
  reminded: string[];
}
const KEEP = 60;

export function normalizeEvening(raw: unknown): EveningState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const n = (x: unknown) => Math.max(0, Math.round(Number(x) || 0));
  return {
    remind: r.remind === true,
    reminded: Array.isArray(r.reminded) ? r.reminded.filter((x: unknown) => typeof x === "string").slice(-400) : [],
    records: (Array.isArray(r.records) ? r.records : [])
      .filter((x: any) => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.day)))
      .map((x: any) => ({ day: x.day, at: String(x.at ?? ""), mcsProblem: x.mcsProblem ? String(x.mcsProblem).slice(0, 300) : null, activities: n(x.activities), noCoach: n(x.noCoach), unconfirmed: n(x.unconfirmed), reportsSoon: n(x.reportsSoon), reportsLate: n(x.reportsLate), reportsClosed: n(x.reportsClosed), shortOn: x.shortOn ? String(x.shortOn) : null }))
      .slice(-KEEP)
  };
}
/** Un relevé par jour : celui de 23 h remplace celui de 22 h. */
export const addRecord = (s: EveningState, r: EveningRecord): EveningState => ({ ...s, records: [...s.records.filter((x) => x.day !== r.day), r].sort((a, b) => a.day.localeCompare(b.day)).slice(-KEEP) });

/** Le relevé du soir manque-t-il ? À partir de 8 h, celui de la veille doit exister. Rien n'est réclamé avant le premier. */
export function missingRecord(s: EveningState, today: string, hour: number): boolean {
  if (!s.records.length || hour < 8) return false;
  const eve = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return s.records.at(-1)!.day < eve;
}

/* ── Le rappel aux éducateurs (éteint tant que JP ne l'allume pas) ── */

export const toRemind = (items: ReportItem[], reminded: string[]) => items.filter((i) => i.state === "bientot" && !reminded.includes(i.assignmentId));

export function reminderEmail(firstName: string, items: ReportItem[], siteUrl: string): { subject: string; html: string; text: string } {
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const many = items.length > 1;
  const subject = many ? `${items.length} rapports à finir bientôt` : `Ton rapport de ${day(items[0].date)} est à finir avant ${items[0].deadline}`;
  const intro = many ? "Ces rapports arrivent à leur limite :" : "Ce rapport arrive à sa limite :";
  const line = (i: ReportItem) => `${day(i.date)}, ${i.start.replace(":", " h ")} · ${i.label} : à finir avant ${i.deadline}. Il manque : ${i.missing.join(", ")}`;
  const link = (i: ReportItem) => `${siteUrl}/entraineur/activites/${i.activityId}`;
  // Aucun nom de fille dans un courriel : seulement ce qui reste à faire.
  const safe = items.map((i) => ({ ...i, missing: i.missing.map((m) => m.replace(/\s*\([^)]*\)/g, "")) }));
  return {
    subject,
    text: [`Bonjour ${firstName},`, intro, ...safe.map((i) => `- ${line(i)}\n  ${link(i)}`), "L'équipe New Valkyria"].join("\n\n"),
    html: `<div style="font-family:-apple-system,Arial,sans-serif;font-size:15px;line-height:1.55;color:#161419;max-width:600px"><p>Bonjour ${esc(firstName)},</p><p>${intro}</p><ul style="padding-left:18px">${safe.map((i) => `<li style="margin-bottom:8px"><a href="${link(i)}" style="color:#5b3fd1;font-weight:bold">${esc(line(i))}</a></li>`).join("")}</ul><p>L'équipe New Valkyria</p></div>`
  };
}

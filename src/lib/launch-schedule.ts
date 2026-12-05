/** Horaire des projets du calculateur de lancement et calendrier de l'année (JP, 4 déc. 2026).
 *
 *  Chaque scénario peut avoir un horaire : du début à la fin, les jours cochés, de telle heure à telle heure, à tel lieu,
 *  sauf des dates sans séance. On en tire :
 *  - les séances (dates) et le nombre d'heures, pour remplir « Séances » et « Durée » du calcul d'un geste ;
 *  - les conflits : deux activités le même jour aux heures qui se chevauchent (même lieu = terrain pris deux fois ;
 *    autre lieu = l'équipe ou JP ne peut pas être aux deux) ;
 *  - les réservations à faire : par lieu, chaque plage (jour + heures) avec ses dates, pour réserver les terrains d'avance ;
 *  - les heures de terrain par semaine, pour le graphique.
 *  Ce fichier est pur (aucun accès à la base) : la page, le calculateur et les tests l'utilisent tels quels. */

import { normalizeInputs, projectIsLive, type LaunchInputs } from "@/lib/launch-calculator";

export const DAY_SHORT = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
export const DAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const DAY_PLURAL = ["lundis", "mardis", "mercredis", "jeudis", "vendredis", "samedis", "dimanches"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const MONTH_NAMES = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Au plus 2 ans de séances quotidiennes : au-delà, l'horaire est sûrement mal saisi (fin en 2072…). */
export const MAX_SCHEDULE_DATES = 730;

// ── Dates et heures ─────────────────────────────────────────────

/** Jour de la semaine (1 = lundi … 7 = dimanche) d'une date AAAA-MM-JJ. */
export function weekdayOf(iso: string): number {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Lundi de la semaine d'une date. */
export function mondayOf(iso: string): string {
  return addDaysIso(iso, 1 - weekdayOf(iso));
}

/** « 18:30 » → 1110 minutes ; null si l'heure est absente ou illisible. */
export function minutesOf(t: string | null | undefined): number | null {
  const m = typeof t === "string" ? t.match(/^(\d{1,2}):(\d{2})/) : null;
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}

/** « 18:30 » → « 18 h 30 », « 18:00 » → « 18 h ». */
export function timeLabel(t: string | null | undefined): string {
  const m = minutesOf(t);
  if (m === null) return "";
  const h = Math.floor(m / 60);
  const min = m % 60;
  return min ? `${h} h ${String(min).padStart(2, "0")}` : `${h} h`;
}

/** « 6 janv. 2027 » (« 1er » pour le premier du mois) ; sans l'année si `year` est faux. */
export function dayLabel(iso: string, year = true): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MONTHS[m - 1]}${year ? ` ${y}` : ""}`;
}

/** 1,5 → « 1 h 30 », 2 → « 2 h ». */
export function hoursLabelOf(h: number): string {
  const total = Math.round(h * 60);
  const whole = Math.floor(total / 60);
  const min = total % 60;
  return min ? `${whole} h ${String(min).padStart(2, "0")}` : `${whole} h`;
}

/** Durée entre deux heures, en heures ; null si l'une manque ou si la fin n'est pas après le début. */
export function durationHours(start: string | null, end: string | null): number | null {
  const a = minutesOf(start);
  const b = minutesOf(end);
  return a !== null && b !== null && b > a ? (b - a) / 60 : null;
}

/** « lundis et mercredis », « du lundi au vendredi », « samedis ». */
export function daysLabel(days: number[]): string {
  const d = [...new Set(days)].filter((x) => x >= 1 && x <= 7).sort((a, b) => a - b);
  if (!d.length) return "";
  if (d.length >= 3 && d.every((x, i) => i === 0 || x === d[i - 1] + 1)) return `du ${DAY_NAMES[d[0] - 1]} au ${DAY_NAMES[d[d.length - 1] - 1]}`;
  const names = d.map((x) => DAY_PLURAL[x - 1]);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

// ── Horaire d'un scénario ───────────────────────────────────────

export interface ScheduleInfo {
  /** true quand l'horaire place au moins une séance (début, fin, au moins un jour, aucune erreur). */
  complete: boolean;
  /** Rien n'est saisi (aucune date de fin, aucun jour, aucune heure, aucun lieu) : pas d'horaire du tout. */
  empty: boolean;
  dates: string[];
  /** Coupé à MAX_SCHEDULE_DATES séances. */
  truncated: boolean;
  /** Dates sans séance qui tombaient vraiment sur un jour de l'horaire. */
  skipped: number;
  hoursPerSession: number | null;
  totalHours: number;
  /** Semaines (du lundi au dimanche) qui ont au moins une séance. */
  weeks: number;
  /** Ce qui empêche de placer les séances, en mots simples. */
  issues: string[];
  /** « Lundis et mercredis, 18 h à 19 h 30, du 6 janv. au 31 mars 2027 · 24 séances » ; vide sans horaire. */
  label: string;
}

/** Les séances d'un horaire et ce qui manque pour le compléter. */
export function scheduleInfo(raw: Partial<LaunchInputs>): ScheduleInfo {
  const i = normalizeInputs(raw);
  const empty = !i.endDate && !i.days.length && !i.startTime && !i.endTime && !i.location && !i.skipDates.length;
  const issues: string[] = [];
  if (!empty) {
    if (!i.startDate) issues.push("Il manque la date de début.");
    if (!i.endDate) issues.push("Il manque la date de fin.");
    if (i.startDate && i.endDate && i.endDate < i.startDate) issues.push("La date de fin est avant la date de début.");
    if (!i.days.length) issues.push("Cochez au moins un jour.");
    // Sans les heures, aucun conflit ne peut se vérifier : l'horaire n'est pas complet.
    if (!i.startTime) issues.push("Il manque l'heure de début.");
    if (!i.endTime) issues.push("Il manque l'heure de fin.");
    if (i.startTime && i.endTime && durationHours(i.startTime, i.endTime) === null) issues.push("L'heure de fin doit être après l'heure de début.");
  }
  const dates: string[] = [];
  let skipped = 0;
  let truncated = false;
  if (i.startDate && i.endDate && i.endDate >= i.startDate && i.days.length) {
    const days = new Set(i.days);
    const skip = new Set(i.skipDates);
    for (let d = i.startDate; d <= i.endDate; d = addDaysIso(d, 1)) {
      if (!days.has(weekdayOf(d))) continue;
      if (skip.has(d)) {
        skipped++;
        continue;
      }
      if (dates.length >= MAX_SCHEDULE_DATES) {
        truncated = true;
        break;
      }
      dates.push(d);
    }
    if (!dates.length && !issues.length) issues.push("Aucune séance : aucun jour coché ne tombe entre le début et la fin.");
  }
  const hoursPerSession = durationHours(i.startTime, i.endTime);
  const weeks = new Set(dates.map(mondayOf)).size;
  const complete = !empty && issues.length === 0 && dates.length > 0;
  const parts: string[] = [];
  if (i.days.length) parts.push(capitalize(daysLabel(i.days)));
  if (i.startTime && i.endTime && hoursPerSession !== null) parts.push(`${timeLabel(i.startTime)} à ${timeLabel(i.endTime)}`);
  if (i.startDate && i.endDate && i.endDate >= i.startDate) parts.push(`du ${dayLabel(i.startDate, i.startDate.slice(0, 4) !== i.endDate.slice(0, 4))} au ${dayLabel(i.endDate)}`);
  const label = parts.length ? `${parts.join(", ")}${dates.length ? ` · ${dates.length} séance${dates.length > 1 ? "s" : ""}` : ""}` : "";
  return {
    complete,
    empty,
    dates,
    truncated,
    skipped,
    hoursPerSession,
    totalHours: hoursPerSession === null ? 0 : Math.round(hoursPerSession * dates.length * 100) / 100,
    weeks,
    issues,
    label
  };
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Ce que l'horaire donne pour le calcul, quand ça diffère de ce qui est saisi : programme = séances et durée ;
 *  camp = semaines, jours par semaine et heures par jour. null quand tout concorde déjà ou que l'horaire est incomplet. */
export function scheduleSuggestion(raw: Partial<LaunchInputs>): Partial<LaunchInputs> | null {
  const i = normalizeInputs(raw);
  const info = scheduleInfo(i);
  if (!info.complete) return null;
  const patch: Partial<LaunchInputs> = {};
  if (i.format === "camp") {
    if (info.weeks !== i.weeks) patch.weeks = info.weeks;
    const perWeek = Math.round((info.dates.length / Math.max(1, info.weeks)) * 100) / 100;
    if (Math.abs(perWeek - i.daysPerWeek) > 0.01) patch.daysPerWeek = perWeek;
  } else if (info.dates.length !== i.sessions) {
    patch.sessions = info.dates.length;
  }
  // Comparer la valeur arrondie qui sera reprise : 1 h 20 = 1,33 (sinon la proposition revient sans fin).
  if (info.hoursPerSession !== null) {
    const h = Math.round(info.hoursPerSession * 100) / 100;
    if (Math.abs(h - i.hoursPerSession) > 0.001) patch.hoursPerSession = h;
  }
  return Object.keys(patch).length ? patch : null;
}

// ── Calendrier : activités occupées ─────────────────────────────

export type BusySource = "projet" | "academie" | "jp";

/** Une activité au calendrier : séance d'un projet, activité déjà prévue à l'académie, ou activité de JP hors académie. */
export interface BusyItem {
  id: string;
  /** Le projet (id du scénario), « academie » ou « jp ». */
  groupId: string;
  date: string;
  start: string | null;
  end: string | null;
  title: string;
  location: string | null;
  source: BusySource;
}

export interface ScenarioLike {
  id: string;
  name: string;
  inputs: Partial<LaunchInputs>;
}

/** Les séances d'un scénario comme activités du calendrier (aucune si l'horaire est incomplet). */
export function scenarioItems(s: ScenarioLike): BusyItem[] {
  const i = normalizeInputs(s.inputs);
  const info = scheduleInfo(i);
  // Un projet reporté, laissé tomber ou une autre version ne prend pas de place dans l'horaire.
  if (!info.complete || !projectIsLive(i)) return [];
  return info.dates.map((date) => ({
    id: `${s.id}:${date}`,
    groupId: s.id,
    date,
    start: i.startTime,
    end: i.endTime,
    title: s.name,
    location: i.location || null,
    source: "projet" as const
  }));
}

/** Lieu comparable : sans accents, majuscules ni ponctuation (« Sainte-Thérèse » = « sainte therese »). */
export function placeKey(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Le nom du lieu, sans l'adresse ni le terrain : « Centre multisports de Rosemère – 354, montée Lesage (Terrain 3) »
 *  → « centre multisports de rosemere ». */
export function venueKey(s: string | null | undefined): string {
  return placeKey(String(s ?? "").split(/[,–—(]| - /)[0]);
}

/** Même lieu : même nom de lieu, ou l'un contient l'autre en mots entiers (« Sainte-Thérèse » et « Sainte-Thérèse
 *  gymnase ») ; « École Saint-Gabriel, Sainte-Thérèse » n'est pas « Sainte-Thérèse » ; jamais quand un lieu manque. */
export function samePlace(a: string | null, b: string | null): boolean {
  const x = venueKey(a);
  const y = venueKey(b);
  if (!x || !y) return false;
  return x === y || ` ${y} `.includes(` ${x} `) || ` ${x} `.includes(` ${y} `);
}

export interface Conflict {
  date: string;
  a: BusyItem;
  b: BusyItem;
  /** true = même lieu à la même heure (le terrain serait pris deux fois) ; false = deux lieux à la même heure. */
  sameLocation: boolean;
  /** Minutes qui se chevauchent. */
  overlap: number;
}

/** Deux activités le même jour dont les heures se chevauchent, dont au moins une séance de projet (les conflits entre
 *  activités déjà prévues à l'académie ne sont pas ceux du calculateur). `onlyGroup` : seulement ceux de ce projet. */
export function findConflicts(items: BusyItem[], opts: { onlyGroup?: string } = {}): Conflict[] {
  const byDate = new Map<string, BusyItem[]>();
  for (const it of items) {
    if (minutesOf(it.start) === null || minutesOf(it.end) === null) continue;
    const list = byDate.get(it.date) ?? [];
    list.push(it);
    byDate.set(it.date, list);
  }
  const out: Conflict[] = [];
  for (const [date, list] of byDate) {
    for (let x = 0; x < list.length; x++) {
      for (let y = x + 1; y < list.length; y++) {
        const a = list[x];
        const b = list[y];
        if (a.groupId === b.groupId) continue;
        if (a.source !== "projet" && b.source !== "projet") continue;
        if (opts.onlyGroup && a.groupId !== opts.onlyGroup && b.groupId !== opts.onlyGroup) continue;
        const overlap = Math.min(minutesOf(a.end)!, minutesOf(b.end)!) - Math.max(minutesOf(a.start)!, minutesOf(b.start)!);
        if (overlap <= 0) continue;
        // Le projet en premier, pour lire « Camp de jour · contre … ».
        const [p, q] = a.source === "projet" ? [a, b] : [b, a];
        out.push({ date, a: p, b: q, sameLocation: samePlace(a.location, b.location), overlap });
      }
    }
  }
  return out.sort((u, v) => u.date.localeCompare(v.date) || String(u.a.start).localeCompare(String(v.a.start)) || Number(v.sameLocation) - Number(u.sameLocation));
}

/** Les conflits regroupés : même paire de projets ou d'activités, même genre (même lieu ou non), toutes leurs dates. */
export interface ConflictGroup {
  key: string;
  a: { groupId: string; title: string; source: BusySource; start: string | null; end: string | null; location: string | null };
  b: { groupId: string; title: string; source: BusySource; start: string | null; end: string | null; location: string | null };
  sameLocation: boolean;
  dates: string[];
}

export function groupConflicts(conflicts: Conflict[]): ConflictGroup[] {
  const map = new Map<string, ConflictGroup>();
  for (const c of conflicts) {
    // Même activité = même titre, mêmes heures et même lieu : deux pratiques d'un groupe à des heures ou des lieux
    // différents restent deux lignes, chacune avec ses vraies heures.
    const key = `${c.a.groupId}|${c.b.groupId}|${c.b.title}|${c.b.start}|${c.b.end}|${venueKey(c.b.location)}|${c.sameLocation ? 1 : 0}`;
    const g = map.get(key);
    if (g) {
      if (!g.dates.includes(c.date)) g.dates.push(c.date);
      continue;
    }
    const side = (it: BusyItem) => ({ groupId: it.groupId, title: it.title, source: it.source, start: it.start, end: it.end, location: it.location });
    map.set(key, { key, a: side(c.a), b: side(c.b), sameLocation: c.sameLocation, dates: [c.date] });
  }
  return [...map.values()].sort((u, v) => Number(v.sameLocation) - Number(u.sameLocation) || u.dates[0].localeCompare(v.dates[0]));
}

// ── Réservations de terrain ─────────────────────────────────────

export interface Booking {
  /** Lieu tel que saisi (le premier rencontré) ; « Lieu à choisir » quand il manque. */
  location: string;
  hasLocation: boolean;
  weekday: number;
  start: string;
  end: string;
  from: string;
  to: string;
  dates: string[];
  hours: number;
  /** Projets qui utilisent cette plage. */
  programs: string[];
  /** Le projet (scénario) de cette ligne : une ligne par projet. */
  groupId: string;
}

export const NO_PLACE = "Lieu à choisir";

/** Les plages à réserver : par lieu, chaque jour de la semaine et heure, avec la première et la dernière date. Seulement
 *  les séances de projets (l'académie a déjà ses terrains). */
export function fieldBookings(items: BusyItem[]): Booking[] {
  const map = new Map<string, Booking>();
  for (const it of items) {
    if (it.source !== "projet") continue;
    const h = durationHours(it.start, it.end);
    if (h === null || !it.start || !it.end) continue;
    // Une ligne par projet : deux projets à la même plage à des périodes différentes ne font pas une réservation
    // qui couvrirait les mois entre les deux.
    const key = `${placeKey(it.location) || "?"}|${it.groupId}|${weekdayOf(it.date)}|${it.start}|${it.end}`;
    const b = map.get(key);
    if (b) {
      if (!b.dates.includes(it.date)) {
        b.dates.push(it.date);
        b.hours += h;
      }
      if (!b.programs.includes(it.title)) b.programs.push(it.title);
      if (it.date < b.from) b.from = it.date;
      if (it.date > b.to) b.to = it.date;
      continue;
    }
    map.set(key, {
      location: it.location || NO_PLACE,
      hasLocation: !!it.location,
      weekday: weekdayOf(it.date),
      start: it.start,
      end: it.end,
      from: it.date,
      to: it.date,
      dates: [it.date],
      hours: h,
      programs: [it.title],
      groupId: it.groupId
    });
  }
  return [...map.values()]
    .map((b) => ({ ...b, dates: [...b.dates].sort(), hours: Math.round(b.hours * 100) / 100 }))
    .sort((u, v) => Number(v.hasLocation) - Number(u.hasLocation) || placeKey(u.location).localeCompare(placeKey(v.location)) || u.weekday - v.weekday || u.start.localeCompare(v.start));
}

// ── Heures par semaine (graphique) ──────────────────────────────

export interface WeekHours {
  /** Lundi de la semaine. */
  week: string;
  /** Heures par projet (ou « academie », « jp »). */
  byGroup: Record<string, number>;
  total: number;
}

/** Heures d'activité par semaine entre deux dates (toutes les semaines, même vides, pour un axe régulier). */
export function weeklyHours(items: BusyItem[], from: string, to: string, groups?: Set<string>): WeekHours[] {
  const weeks: WeekHours[] = [];
  const index = new Map<string, WeekHours>();
  for (let w = mondayOf(from); w <= to; w = addDaysIso(w, 7)) {
    const row = { week: w, byGroup: {}, total: 0 };
    weeks.push(row);
    index.set(w, row);
  }
  // Semaines entières : la première et la dernière barre comptent toute leur semaine, pas seulement les jours de la période.
  const first = mondayOf(from);
  const last = addDaysIso(mondayOf(to), 6);
  for (const it of items) {
    if (it.date < first || it.date > last) continue;
    if (groups && !groups.has(it.groupId)) continue;
    const h = durationHours(it.start, it.end);
    if (h === null) continue;
    const row = index.get(mondayOf(it.date));
    if (!row) continue;
    row.byGroup[it.groupId] = Math.round(((row.byGroup[it.groupId] ?? 0) + h) * 100) / 100;
    row.total = Math.round((row.total + h) * 100) / 100;
  }
  return weeks;
}

// ── Grille des mois ─────────────────────────────────────────────

/** Les mois (AAAA-MM) de `from` à `to`, au plus `max`. */
export function monthsBetween(from: string, to: string, max = 18): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const end = to.slice(0, 7);
  while (out.length < max) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > end) break;
    out.push(key);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** Les semaines d'un mois (AAAA-MM), du lundi au dimanche ; null = case hors du mois. */
export function monthWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const weeks: (string | null)[][] = [];
  let row: (string | null)[] = Array.from({ length: weekdayOf(first) - 1 }, () => null);
  for (let d = first; d.slice(0, 7) === month; d = addDaysIso(d, 1)) {
    row.push(d);
    if (row.length === 7) {
      weeks.push(row);
      row = [];
    }
  }
  if (row.length) weeks.push([...row, ...Array.from({ length: 7 - row.length }, () => null)]);
  return weeks;
}

/** « décembre 2026 » pour « 2026-12 ». */
export function monthLabel(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** La période à montrer : du mois en cours jusqu'à la dernière séance d'un projet, 12 mois au moins, 18 au plus. */
export function calendarWindow(items: BusyItem[], today: string): { from: string; to: string } {
  const from = `${today.slice(0, 7)}-01`;
  const last = items.filter((i) => i.source === "projet").reduce((m, i) => (i.date > m ? i.date : m), "");
  const min = addMonths(from, 12);
  const max = addMonths(from, 18);
  const endMonth = last && last >= min ? (last >= max ? max : addMonths(`${last.slice(0, 7)}-01`, 1)) : min;
  return { from, to: addDaysIso(endMonth, -1) };
}

function addMonths(firstOfMonth: string, n: number): string {
  let y = Number(firstOfMonth.slice(0, 4));
  let m = Number(firstOfMonth.slice(5, 7)) + n;
  while (m > 12) {
    m -= 12;
    y++;
  }
  return `${y}-${String(m).padStart(2, "0")}-01`;
}


// ── Couleurs des projets ────────────────────────────────────────

/** Nombre de couleurs de projets (--adm-prog-1 à --adm-prog-8) ; au-delà, les projets partagent « Autres projets ». */
export const PROJECT_COLORS = 8;

/** Une couleur par projet qui a un horaire, dans l'ordre de création : la couleur suit le projet, jamais son rang
 *  dans un filtre. 1 à 8 ; 0 = « Autres projets » (9e et suivants). */
export function projectColors(projects: { id: string; createdAt: string; scheduled: boolean }[]): Map<string, number> {
  const out = new Map<string, number>();
  const ordered = projects.filter((p) => p.scheduled).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  ordered.forEach((p, idx) => out.set(p.id, idx < PROJECT_COLORS ? idx + 1 : 0));
  return out;
}

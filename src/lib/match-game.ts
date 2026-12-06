/** Gestion du match et temps de jeu sur la borne (JP, 29 nov. 2026, inspiré de Subtime sans le copier) : terrain vu de
 *  haut, joueuses placées selon la formation, banc en bas, chrono du match et de la période, score, pause, période
 *  suivante, temps de jeu sous chaque joueuse. Glisser une joueuse du banc sur une joueuse du terrain prépare un
 *  changement (confirmé ensuite, plusieurs à la fois) ; entre deux postes, c'est un échange immédiat.
 *  Tout se compte en temps de match (le chrono s'arrête à la pause) : temps joué, temps à chaque poste, depuis combien
 *  de temps elle est à son poste, temps sur le banc. « Fin du match » donne le sommaire.
 *  Règles pures, testées (match-game.test.ts) ; base : match_details.game / game_summary (match-game-repo.ts). */

export const GAME_FORMATS = [5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Formations par format (joueuses sur le terrain, gardienne comprise) : lignes de champ, de la défense à l'attaque. */
export const FORMATIONS: Record<number, string[]> = {
  5: ["2-2", "1-2-1", "2-1-1", "3-1"],
  6: ["2-2-1", "2-1-2", "3-1-1", "1-3-1", "3-2"],
  7: ["2-3-1", "3-2-1", "2-1-2-1", "3-1-2", "1-3-2", "2-2-2"],
  8: ["3-3-1", "2-3-2", "3-2-2", "1-2-3-1", "2-4-1", "3-1-2-1"],
  9: ["3-2-3", "3-3-2", "4-3-1", "2-3-2-1", "3-4-1", "3-1-3-1"],
  10: ["3-4-2", "4-3-2", "3-3-3", "4-4-1", "3-2-3-1"],
  11: ["4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "4-1-4-1", "3-4-3", "5-3-2"],
  12: ["4-4-3", "4-3-4", "4-2-3-2", "5-3-3", "3-5-3"]
};

export const defaultFormation = (format: number) => (FORMATIONS[format] ?? FORMATIONS[7])[0];

export function formationFits(format: number, formation: string): boolean {
  const lines = formation.split("-").map(Number);
  return lines.every((n) => Number.isInteger(n) && n >= 1 && n <= 6) && lines.reduce((s, n) => s + n, 0) === format - 1;
}

export const POSTE_NAMES: Record<string, string> = {
  GB: "Gardienne",
  DG: "Défenseure gauche",
  DC: "Défenseure centrale",
  DD: "Défenseure droite",
  MDC: "Milieu défensive",
  MG: "Milieu gauche",
  MC: "Milieu centre",
  MD: "Milieu droite",
  MOC: "Milieu offensive",
  AiG: "Ailière gauche",
  AT: "Attaquante",
  AiD: "Ailière droite"
};

/** Le code de la fiche d'évaluation (match-evaluation.ts) qui correspond au poste joué. */
export const EVAL_CODE: Record<string, string> = { GB: "GB", DG: "AG", DC: "DC", DD: "AD", MDC: "MDC", MG: "MC", MC: "MC", MD: "MC", MOC: "MOC", AiG: "AiG", AT: "AT", AiD: "AiD" };

export interface Slot {
  /** Identifiant stable dans la formation : « gb », « l0-1 » (ligne 0, 2e place). */
  id: string;
  code: string;
  /** Position sur le terrain en % (x de gauche à droite, y du haut = but adverse au bas = notre but). */
  x: number;
  y: number;
}

/** Noms des postes d'une ligne selon sa place (défense, milieu, attaque) et son nombre de joueuses. */
function lineCodes(kind: "def" | "mid" | "mid-low" | "mid-high" | "att", n: number): string[] {
  const sides = (left: string, centre: string, right: string) =>
    n === 1 ? [centre] : n === 2 ? [left, right] : [left, ...Array.from({ length: n - 2 }, () => centre), right];
  if (kind === "def") return sides("DG", "DC", "DD");
  if (kind === "att") return n === 1 ? ["AT"] : n === 2 ? ["AT", "AT"] : sides("AiG", "AT", "AiD");
  if (kind === "mid-low") return n === 1 ? ["MDC"] : Array.from({ length: n }, () => "MDC");
  if (kind === "mid-high") return n === 1 ? ["MOC"] : sides("MG", "MOC", "MD");
  return sides("MG", "MC", "MD");
}

/** Les postes d'une formation : la gardienne en bas, puis chaque ligne de la défense à l'attaque. */
export function formationSlots(formation: string): Slot[] {
  const lines = formation.split("-").map(Number).filter((n) => n > 0);
  const out: Slot[] = [{ id: "gb", code: "GB", x: 50, y: 90 }];
  const top = 14;
  const bottom = 68;
  lines.forEach((n, li) => {
    const kind: Parameters<typeof lineCodes>[0] =
      li === 0 ? "def" : li === lines.length - 1 ? "att" : lines.length === 3 ? "mid" : li === 1 ? "mid-low" : li === lines.length - 2 ? "mid-high" : "mid";
    const codes = lineCodes(lines.length === 1 ? "def" : kind, n);
    const y = lines.length === 1 ? 50 : bottom - ((bottom - top) * li) / (lines.length - 1);
    const spread = n === 1 ? 0 : Math.min(80, 27 * (n - 1));
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 50 : 50 - spread / 2 + (spread * i) / (n - 1);
      out.push({ id: `l${li}-${i}`, code: codes[i], x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
  });
  return out;
}

export interface GameSettings {
  format: number;
  formation: string;
  periods: number;
  periodMinutes: number;
}

export interface Stint {
  playerId: string;
  slotId: string;
  code: string;
  /** Temps de match (ms) de l'entrée à ce poste et de la sortie (null : elle y est encore). */
  from: number;
  to: number | null;
}

export type GameEventKind = "debut" | "changement" | "echange" | "formation" | "pause" | "reprise" | "periode" | "but-nous" | "but-eux" | "sortie" | "entree" | "fin";

export interface GameEvent {
  /** Temps de match (ms). */
  t: number;
  period: number;
  kind: GameEventKind;
  inId?: string | null;
  outId?: string | null;
  code?: string | null;
  note?: string | null;
}

export interface PendingSub {
  slotId: string;
  inId: string;
}

export interface GameState {
  version: 1;
  /** Identifiant de la partie, créé sur l'appareil (envois idempotents : la même partie se remplace, jamais en double). */
  id?: string;
  settings: GameSettings;
  /** Les joueuses du match (présentes), dans l'ordre du banc. */
  roster: string[];
  /** Qui est à chaque poste en ce moment. */
  slots: Record<string, string | null>;
  pending: PendingSub[];
  period: number;
  /** Temps de match écoulé (ms) au dernier départ ou arrêt du chrono. */
  clockMs: number;
  /** Heure (Date.now) du dernier départ du chrono ; null : chrono arrêté. */
  runningSince: number | null;
  /** Temps de match au début de chaque période (index 0 = période 1). */
  periodStarts: number[];
  started: boolean;
  finished: boolean;
  score: { us: number; them: number };
  stints: Stint[];
  events: GameEvent[];
  /** Moment de la dernière modification (ms) : la plus récente gagne entre l'appareil et le serveur. */
  rev: number;
  /** Match à l'interne (JP, 6 déc. 2026) : deux équipes de nos filles, A contre B (null : match contre un adversaire). */
  internal?: InternalTeams | null;
  /** Notes prises pendant le match, sur une joueuse ou générales, avec le temps de match. */
  notes?: GameNote[];
}

export interface InternalTeams {
  a: string[];
  b: string[];
  labels: [string, string];
  /** Garder les équipes de MonClubSportif telles quelles (match entre deux de nos équipes). */
  keepMcs: boolean;
}

export interface GameNote {
  id: string;
  /** Temps de match (ms) et période au moment de la note. */
  t: number;
  period: number;
  /** null : note générale. */
  playerId: string | null;
  text: string;
  at: number;
}

export function newGame(settings: GameSettings, roster: string[], now: number, id?: string): GameState {
  const formation = formationFits(settings.format, settings.formation) ? settings.formation : defaultFormation(settings.format);
  const slots: Record<string, string | null> = {};
  formationSlots(formation).forEach((s, i) => (slots[s.id] = roster[i] ?? null));
  return {
    version: 1,
    id: id ?? `p-${now.toString(36)}`,
    settings: { ...settings, formation },
    roster: [...roster],
    slots,
    pending: [],
    period: 1,
    clockMs: 0,
    runningSince: null,
    periodStarts: [0],
    started: false,
    finished: false,
    score: { us: 0, them: 0 },
    stints: [],
    events: [],
    rev: now
  };
}

/** Temps de match écoulé (ms), chrono arrêté à la pause. */
export const clockAt = (s: GameState, now: number) => s.clockMs + (s.runningSince != null ? Math.max(0, now - s.runningSince) : 0);
export const periodClockAt = (s: GameState, now: number) => clockAt(s, now) - (s.periodStarts[s.period - 1] ?? 0);

const codeOf = (s: GameState, slotId: string) => formationSlots(s.settings.formation).find((x) => x.id === slotId)?.code ?? "?";
const onField = (s: GameState) => new Set(Object.values(s.slots).filter((x): x is string => !!x));
export const benchOf = (s: GameState) => s.roster.filter((id) => !onField(s).has(id));

function closeStint(stints: Stint[], playerId: string, t: number): Stint[] {
  return stints.map((x) => (x.playerId === playerId && x.to === null ? { ...x, to: t } : x));
}
function openStint(s: GameState, stints: Stint[], playerId: string, slotId: string, t: number): Stint[] {
  return [...stints, { playerId, slotId, code: codeOf(s, slotId), from: t, to: null }];
}

/** Départ du chrono (le premier ouvre le temps de jeu des partantes). */
export function startClock(s: GameState, now: number): GameState {
  if (s.finished || s.runningSince != null) return s;
  const t = clockAt(s, now);
  let stints = s.stints;
  const events = [...s.events];
  if (!s.started) {
    for (const [slotId, id] of Object.entries(s.slots)) if (id) stints = openStint(s, stints, id, slotId, t);
    events.push({ t, period: s.period, kind: "debut" });
  } else events.push({ t, period: s.period, kind: "reprise" });
  return { ...s, started: true, runningSince: now, stints, events, rev: now };
}

export function pauseClock(s: GameState, now: number): GameState {
  if (s.runningSince == null) return s;
  const t = clockAt(s, now);
  return { ...s, clockMs: t, runningSince: null, events: [...s.events, { t, period: s.period, kind: "pause" }], rev: now };
}

/** Période suivante : le chrono s'arrête, la nouvelle période commence au même temps de match. */
export function nextPeriod(s: GameState, now: number): GameState {
  if (s.finished) return s;
  const paused = pauseClock(s, now);
  const t = paused.clockMs;
  return { ...paused, period: s.period + 1, periodStarts: [...s.periodStarts.slice(0, s.period), t], events: [...paused.events, { t, period: s.period + 1, kind: "periode" }], rev: now };
}

/** Avant le coup d'envoi : placer, enlever ou échanger se fait tout de suite, sans compter de temps. */
export function placeBeforeStart(s: GameState, slotId: string, playerId: string | null, now: number): GameState {
  if (s.started || !(slotId in s.slots)) return s;
  const slots = { ...s.slots };
  const from = playerId ? Object.keys(slots).find((k) => slots[k] === playerId) : undefined;
  if (from) slots[from] = slots[slotId];
  slots[slotId] = playerId;
  return { ...s, slots, rev: now };
}

/** Prépare un changement (banc → poste) ; remplace celui déjà préparé sur ce poste ou avec cette joueuse. */
export function prepareSub(s: GameState, slotId: string, inId: string, now: number): GameState {
  if (!(slotId in s.slots) || onField(s).has(inId) || !s.roster.includes(inId)) return s;
  if (!s.started) return placeBeforeStart(s, slotId, inId, now);
  const pending = [...s.pending.filter((p) => p.slotId !== slotId && p.inId !== inId), { slotId, inId }];
  return { ...s, pending, rev: now };
}

export const cancelPending = (s: GameState, now: number, slotId?: string): GameState => ({ ...s, pending: slotId ? s.pending.filter((p) => p.slotId !== slotId) : [], rev: now });

/** Confirme les changements préparés, tous au même temps de match. */
export function confirmSubs(s: GameState, now: number): GameState {
  if (!s.pending.length) return s;
  const t = clockAt(s, now);
  let stints = s.stints;
  const slots = { ...s.slots };
  const events = [...s.events];
  for (const p of s.pending) {
    if (Object.values(slots).includes(p.inId)) continue;
    const out = slots[p.slotId];
    if (out) stints = closeStint(stints, out, t);
    slots[p.slotId] = p.inId;
    if (s.started && !s.finished) stints = openStint(s, stints, p.inId, p.slotId, t);
    events.push({ t, period: s.period, kind: "changement", inId: p.inId, outId: out ?? null, code: codeOf(s, p.slotId) });
  }
  return { ...s, slots, stints, events, pending: [], rev: now };
}

/** Échange de deux postes sur le terrain (ou déplacement vers un poste vide). */
export function swapSlots(s: GameState, a: string, b: string, now: number): GameState {
  if (a === b || !(a in s.slots) || !(b in s.slots)) return s;
  if (!s.started) {
    const slots = { ...s.slots, [a]: s.slots[b], [b]: s.slots[a] };
    return { ...s, slots, rev: now };
  }
  const t = clockAt(s, now);
  const pa = s.slots[a];
  const pb = s.slots[b];
  let stints = s.stints;
  if (pa) stints = closeStint(stints, pa, t);
  if (pb) stints = closeStint(stints, pb, t);
  if (pa) stints = openStint(s, stints, pa, b, t);
  if (pb) stints = openStint(s, stints, pb, a, t);
  const slots = { ...s.slots, [a]: pb, [b]: pa };
  return { ...s, slots, stints, pending: s.pending.filter((p) => p.slotId !== a && p.slotId !== b), events: [...s.events, { t, period: s.period, kind: "echange", inId: pa, outId: pb, code: `${codeOf(s, a)} ↔ ${codeOf(s, b)}` }], rev: now };
}

/** Sortir une joueuse sans la remplacer (blessure) : le poste reste vide. */
export function benchPlayer(s: GameState, slotId: string, now: number): GameState {
  const id = s.slots[slotId];
  if (!id) return s;
  const t = clockAt(s, now);
  return {
    ...s,
    slots: { ...s.slots, [slotId]: null },
    stints: s.started ? closeStint(s.stints, id, t) : s.stints,
    events: s.started ? [...s.events, { t, period: s.period, kind: "sortie", outId: id, code: codeOf(s, slotId) }] : s.events,
    rev: now
  };
}

/** Change le format ou la formation, même en cours de match : les joueuses gardent leur ordre (la gardienne reste
 *  gardienne), celles en trop vont au banc ; le temps au nouveau poste commence maintenant. */
export function changeFormation(s: GameState, format: number, formation: string, now: number): GameState {
  if (!formationFits(format, formation)) return s;
  const t = clockAt(s, now);
  const oldSlots = formationSlots(s.settings.formation);
  const ordered = oldSlots.map((x) => s.slots[x.id] ?? null);
  const next: GameState = { ...s, settings: { ...s.settings, format, formation } };
  const newSlots = formationSlots(formation);
  const filled = ordered.filter((x): x is string => !!x);
  const slots: Record<string, string | null> = {};
  // La gardienne d'abord, puis les autres dans l'ordre des lignes.
  const gk = ordered[0];
  const rest = filled.filter((x) => x !== gk);
  newSlots.forEach((x, i) => (slots[x.id] = i === 0 ? gk ?? null : rest[i - 1] ?? null));
  let stints = s.stints;
  if (s.started) {
    for (const id of filled) stints = closeStint(stints, id, t);
    for (const [slotId, id] of Object.entries(slots)) if (id) stints = openStint(next, stints, id, slotId, t);
  }
  return { ...next, slots, stints, pending: [], events: s.started ? [...s.events, { t, period: s.period, kind: "formation", note: `${format} joueuses · ${formation}` }] : s.events, rev: now };
}

export function changeTiming(s: GameState, periods: number, periodMinutes: number, now: number): GameState {
  if (!Number.isInteger(periods) || periods < 1 || periods > 6 || !Number.isFinite(periodMinutes) || periodMinutes < 1 || periodMinutes > 60) return s;
  return { ...s, settings: { ...s.settings, periods, periodMinutes }, rev: now };
}

/** Ajoute une joueuse arrivée en retard (ou l'enlève si elle n'a pas joué). */
export function setInRoster(s: GameState, playerId: string, present: boolean, now: number): GameState {
  if (present) return s.roster.includes(playerId) ? s : { ...s, roster: [...s.roster, playerId], rev: now };
  if (onField(s).has(playerId) || s.stints.some((x) => x.playerId === playerId)) return s;
  return { ...s, roster: s.roster.filter((x) => x !== playerId), pending: s.pending.filter((p) => p.inId !== playerId), rev: now };
}

export function goal(s: GameState, side: "us" | "them", delta: 1 | -1, now: number): GameState {
  const v = Math.max(0, s.score[side] + delta);
  if (v === s.score[side]) return s;
  const t = clockAt(s, now);
  return { ...s, score: { ...s.score, [side]: v }, events: delta > 0 ? [...s.events, { t, period: s.period, kind: side === "us" ? "but-nous" : "but-eux" }] : s.events, rev: now };
}

export function endGame(s: GameState, now: number): GameState {
  if (s.finished) return s;
  const paused = pauseClock(s, now);
  const t = paused.clockMs;
  let stints = paused.stints;
  for (const id of onField(paused)) stints = closeStint(stints, id, t);
  return { ...paused, finished: true, pending: [], stints, events: [...paused.events, { t, period: s.period, kind: "fin" }], rev: now };
}

/** Rouvre un match fini par erreur : le chrono reste arrêté, les joueuses du terrain reprennent leur temps au prochain départ. */
export function reopenGame(s: GameState, now: number): GameState {
  if (!s.finished) return s;
  const t = s.clockMs;
  let stints = s.stints;
  for (const [slotId, id] of Object.entries(s.slots)) if (id) stints = openStint(s, stints, id, slotId, t);
  return { ...s, finished: false, stints, events: s.events.filter((e, i) => !(e.kind === "fin" && i === s.events.length - 1)), rev: now };
}

/* ── Temps de chacune ── */

export interface PlayerTime {
  playerId: string;
  /** Temps joué (ms de match). */
  played: number;
  bench: number;
  /** Poste actuel et depuis combien de temps elle y est (null : au banc). */
  currentCode: string | null;
  sinceMs: number | null;
  byPosition: { code: string; ms: number }[];
  entries: number;
}

export function playerTimes(s: GameState, now: number): PlayerTime[] {
  const t = clockAt(s, now);
  return s.roster.map((playerId) => {
    const mine = s.stints.filter((x) => x.playerId === playerId);
    const per = new Map<string, number>();
    let played = 0;
    for (const x of mine) {
      const ms = Math.max(0, (x.to ?? t) - x.from);
      played += ms;
      per.set(x.code, (per.get(x.code) ?? 0) + ms);
    }
    const open = mine.find((x) => x.to === null) ?? null;
    // Une entrée = un passage du banc au terrain (un échange de poste n'en est pas une).
    const entries = mine.filter((x, i) => i === 0 || mine[i - 1].to !== x.from).length;
    return {
      playerId,
      played,
      bench: s.started ? Math.max(0, t - played) : 0,
      currentCode: open ? open.code : null,
      sinceMs: open ? Math.max(0, t - open.from) : null,
      byPosition: [...per.entries()].map(([code, ms]) => ({ code, ms })).sort((a, b) => b.ms - a.ms),
      entries
    };
  });
}

/** Le temps « égal » visé : temps de terrain disponible partagé entre toutes les joueuses du match. */
export function fairShare(s: GameState, now: number): number {
  const fieldSlots = formationSlots(s.settings.formation).length;
  return s.roster.length ? Math.round((clockAt(s, now) * Math.min(fieldSlots, s.roster.length)) / s.roster.length) : 0;
}

export const mmss = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
export const minutesOf = (ms: number) => Math.round(ms / 6000) / 10;

/* ── Sommaire de fin de match ── */

export interface GameSummary {
  finishedAt: string | null;
  durationMs: number;
  periods: number;
  format: number;
  formation: string;
  score: { us: number; them: number };
  players: { playerId: string; name: string; played: number; bench: number; entries: number; byPosition: { code: string; ms: number }[] }[];
  /** Les changements dans l'ordre (période, temps de match, qui entre, qui sort, poste). */
  changes: { t: number; period: number; kind: GameEventKind; inName: string | null; outName: string | null; code: string | null; note: string | null }[];
  /** Match à l'interne : les deux équipes (noms) ; le pointage se lit A (us) contre B (them). */
  internal?: { labels: [string, string]; a: { playerId: string; name: string }[]; b: { playerId: string; name: string }[] } | null;
  /** Les notes prises pendant le match, dans l'ordre. */
  notes?: { t: number; period: number; playerId: string | null; name: string | null; text: string }[];
}

export function summarizeGame(s: GameState, names: Record<string, string>, now: number): GameSummary {
  const times = playerTimes(s, now);
  const name = (id: string | null | undefined) => (id ? names[id] ?? "Joueuse" : null);
  return {
    finishedAt: s.finished ? new Date(s.rev).toISOString() : null,
    durationMs: clockAt(s, now),
    periods: s.period,
    format: s.settings.format,
    formation: s.settings.formation,
    score: s.score,
    players: times
      .map((x) => ({ playerId: x.playerId, name: names[x.playerId] ?? "Joueuse", played: x.played, bench: x.bench, entries: x.entries, byPosition: x.byPosition }))
      .sort((a, b) => b.played - a.played || a.name.localeCompare(b.name, "fr")),
    changes: s.events
      .filter((e) => ["changement", "echange", "formation", "sortie", "but-nous", "but-eux", "periode"].includes(e.kind))
      .map((e) => ({ t: e.t, period: e.period, kind: e.kind, inName: name(e.inId), outName: name(e.outId), code: e.code ?? null, note: e.note ?? null })),
    ...(s.internal
      ? {
          internal: {
            labels: s.internal.labels,
            a: s.internal.a.map((id) => ({ playerId: id, name: names[id] ?? "Joueuse" })),
            b: s.internal.b.map((id) => ({ playerId: id, name: names[id] ?? "Joueuse" }))
          }
        }
      : {}),
    ...((s.notes ?? []).length ? { notes: [...(s.notes ?? [])].sort((x, y) => x.at - y.at).map((n) => ({ t: n.t, period: n.period, playerId: n.playerId, name: name(n.playerId), text: n.text })) } : {})
  };
}

/** Segments en minutes pour l'ancienne table `match_playtime_segments` (une ligne par passage sur le terrain). */
export function minuteSegments(s: GameState): { playerId: string; minuteIn: number; minuteOut: number }[] {
  const out: { playerId: string; minuteIn: number; minuteOut: number }[] = [];
  const end = s.clockMs;
  const open = new Map<string, { seg: { playerId: string; minuteIn: number; minuteOut: number }; toMs: number }>();
  for (const x of [...s.stints].sort((a, b) => a.from - b.from)) {
    const toMs = x.to ?? end;
    const prev = open.get(x.playerId);
    // Un échange de poste continue le même passage sur le terrain.
    if (prev && prev.toMs === x.from) {
      prev.seg.minuteOut = Math.max(prev.seg.minuteIn, Math.round(toMs / 60000));
      prev.toMs = toMs;
      continue;
    }
    const minuteIn = Math.floor(x.from / 60000);
    const seg = { playerId: x.playerId, minuteIn, minuteOut: Math.max(minuteIn, Math.round(toMs / 60000)) };
    out.push(seg);
    open.set(x.playerId, { seg, toMs });
  }
  return out;
}

/* ── Match à l'interne (JP, 6 déc. 2026) : nos filles en deux équipes, A contre B ── */

/** Un match « à l'interne » se propose quand l'adversaire est une de nos équipes (« New Valkyria … ») ou pas encore
 *  connu (« À déterminer », « Adversaire ») ; JP peut toujours changer ce choix dans les réglages. */
export function suggestsInternal(opponent: string | null | undefined): boolean {
  const o = String(opponent ?? "").trim();
  return !o || /new\s*valkyria|valkyria|à déterminer|a determiner|adversaire|équipe extérieure/i.test(o);
}

/** Répartit les joueuses en deux équipes : celles de MonClubSportif telles quelles (`teamOf`), sinon des forces
 *  équilibrées (`split`, ex. makeGroups avec la moyenne des évaluations). Une fille sans équipe MCS va dans la plus petite. */
export function formInternalTeams(
  roster: string[],
  opts: { keepMcs: boolean; teamOf?: Record<string, string>; split: (ids: string[]) => string[][]; labels?: [string, string] }
): InternalTeams {
  if (opts.keepMcs && opts.teamOf) {
    const names = [...new Set(roster.map((id) => opts.teamOf![id]).filter((x): x is string => !!x))].sort((x, y) => x.localeCompare(y, "fr"));
    if (names.length >= 2) {
      const [na, nb] = names;
      const a = roster.filter((id) => opts.teamOf![id] === na);
      const b = roster.filter((id) => opts.teamOf![id] === nb);
      for (const id of roster) if (!a.includes(id) && !b.includes(id)) (a.length <= b.length ? a : b).push(id);
      return { a, b, labels: [na, nb], keepMcs: true };
    }
  }
  const groups = opts.split([...roster]);
  return { a: groups[0] ?? [], b: groups.slice(1).flat(), labels: opts.labels ?? ["Équipe A", "Équipe B"], keepMcs: false };
}

/** Commence un match à l'interne : personne sur le terrain dessiné (pas de temps de jeu par poste), les deux équipes. */
export function newInternalGame(settings: GameSettings, roster: string[], teams: InternalTeams, now: number, id?: string): GameState {
  const g = newGame(settings, roster, now, id);
  const slots = Object.fromEntries(Object.keys(g.slots).map((k) => [k, null]));
  return { ...g, slots, internal: cleanTeams(teams, roster), notes: [] };
}

function cleanTeams(t: InternalTeams, roster: string[]): InternalTeams {
  const a = [...new Set(t.a.filter((id) => roster.includes(id)))];
  const b = [...new Set(t.b.filter((id) => roster.includes(id) && !a.includes(id)))];
  for (const id of roster) if (!a.includes(id) && !b.includes(id)) (a.length <= b.length ? a : b).push(id);
  return { a, b, labels: t.labels, keepMcs: t.keepMcs };
}

/** Remplace les deux équipes (nouveau tirage, ou équipes MCS). */
export function setInternalTeams(s: GameState, teams: InternalTeams | null, now: number): GameState {
  return { ...s, internal: teams ? cleanTeams(teams, s.roster) : null, rev: now };
}

/** Passe une joueuse dans l'autre équipe (glisser d'un côté à l'autre). */
export function moveToTeam(s: GameState, playerId: string, side: "a" | "b", now: number): GameState {
  if (!s.internal || !s.roster.includes(playerId) || s.internal[side].includes(playerId)) return s;
  const other = side === "a" ? "b" : "a";
  return { ...s, internal: { ...s.internal, [side]: [...s.internal[side], playerId], [other]: s.internal[other].filter((x) => x !== playerId), keepMcs: false }, rev: now };
}

/** Présente ou absente pendant un match à l'interne : une absente sort des équipes, une présente revient dans la plus petite. */
export function setPresentInternal(s: GameState, playerId: string, present: boolean, now: number): GameState {
  const base = present ? (s.roster.includes(playerId) ? s : { ...s, roster: [...s.roster, playerId] }) : { ...s, roster: s.roster.filter((x) => x !== playerId) };
  if (base === s) return s;
  return { ...base, internal: base.internal ? cleanTeams({ ...base.internal, a: base.internal.a.filter((x) => base.roster.includes(x)), b: base.internal.b.filter((x) => base.roster.includes(x)) }, base.roster) : base.internal, rev: now };
}

export const NOTE_MAX = 1000;

/** Ajoute une note (joueuse ou générale) au temps de match actuel. */
export function addNote(s: GameState, input: { id: string; playerId: string | null; text: string; t?: number; period?: number }, now: number): GameState {
  const text = input.text.trim().slice(0, NOTE_MAX);
  if (!text || (s.notes ?? []).some((n) => n.id === input.id)) return s;
  // Le temps de match du moment où la note a été ouverte (on écrit ou dicte pendant que le jeu continue).
  const note: GameNote = { id: input.id, t: input.t ?? clockAt(s, now), period: input.period ?? s.period, playerId: input.playerId, text, at: now };
  return { ...s, notes: [...(s.notes ?? []), note], rev: now };
}

export function removeNote(s: GameState, id: string, now: number): GameState {
  if (!(s.notes ?? []).some((n) => n.id === id)) return s;
  return { ...s, notes: (s.notes ?? []).filter((n) => n.id !== id), rev: now };
}

/* ── Lecture prudente (appareil ou serveur) ── */

export function parseGameState(raw: unknown, known?: Set<string>): GameState | null {
  const v = (typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw) as Partial<GameState> | null;
  if (!v || typeof v !== "object" || v.version !== 1 || !v.settings || typeof v.rev !== "number") return null;
  const st = v.settings as GameSettings;
  if (!GAME_FORMATS.includes(st.format as (typeof GAME_FORMATS)[number]) || !formationFits(st.format, String(st.formation))) return null;
  const ok = (id: unknown): id is string => typeof id === "string" && (!known || known.has(id));
  const roster = (Array.isArray(v.roster) ? v.roster : []).filter(ok).slice(0, 60);
  const slotIds = new Set(formationSlots(st.formation).map((x) => x.id));
  const slots: Record<string, string | null> = {};
  for (const id of slotIds) {
    const p = (v.slots as Record<string, unknown> | undefined)?.[id];
    slots[id] = ok(p) && roster.includes(p) ? p : null;
  }
  const num = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : d);
  const stints = (Array.isArray(v.stints) ? v.stints : [])
    .filter((x: any) => x && ok(x.playerId) && typeof x.slotId === "string" && typeof x.code === "string" && typeof x.from === "number")
    .slice(0, 2000)
    .map((x: any) => ({ playerId: x.playerId, slotId: x.slotId, code: String(x.code).slice(0, 6), from: num(x.from), to: x.to == null ? null : num(x.to) }));
  const kinds: GameEventKind[] = ["debut", "changement", "echange", "formation", "pause", "reprise", "periode", "but-nous", "but-eux", "sortie", "entree", "fin"];
  const events = (Array.isArray(v.events) ? v.events : [])
    .filter((e: any) => e && kinds.includes(e.kind) && typeof e.t === "number")
    .slice(0, 3000)
    .map((e: any) => ({ t: num(e.t), period: Math.max(1, Math.floor(num(e.period, 1))), kind: e.kind, inId: ok(e.inId) ? e.inId : null, outId: ok(e.outId) ? e.outId : null, code: typeof e.code === "string" ? e.code.slice(0, 20) : null, note: typeof e.note === "string" ? e.note.slice(0, 80) : null }));
  const pending = (Array.isArray(v.pending) ? v.pending : []).filter((p: any) => p && slotIds.has(p.slotId) && ok(p.inId) && roster.includes(p.inId));
  const it = v.internal as Partial<InternalTeams> | null | undefined;
  const ids = (x: unknown) => (Array.isArray(x) ? x.filter(ok).filter((id) => roster.includes(id)) : []);
  const label = (x: unknown, d: string) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 60) : d);
  const internal: InternalTeams | null =
    it && typeof it === "object" ? cleanTeams({ a: ids(it.a), b: ids(it.b), labels: [label(it.labels?.[0], "Équipe A"), label(it.labels?.[1], "Équipe B")], keepMcs: !!it.keepMcs }, roster) : null;
  const notes = (Array.isArray(v.notes) ? v.notes : [])
    .filter((n: any) => n && typeof n.id === "string" && typeof n.text === "string" && n.text.trim() && (n.playerId == null || ok(n.playerId)))
    .slice(0, 500)
    .map((n: any) => ({ id: String(n.id).slice(0, 64), t: num(n.t), period: Math.max(1, Math.floor(num(n.period, 1))), playerId: n.playerId == null ? null : n.playerId, text: String(n.text).trim().slice(0, NOTE_MAX), at: num(n.at) }));
  return {
    version: 1,
    id: typeof v.id === "string" ? v.id.slice(0, 64) : undefined,
    settings: { format: st.format, formation: st.formation, periods: Math.min(6, Math.max(1, Math.floor(num(st.periods, 2)))), periodMinutes: Math.min(60, Math.max(1, num(st.periodMinutes, 25))) },
    roster,
    slots,
    pending,
    period: Math.max(1, Math.floor(num(v.period, 1))),
    clockMs: num(v.clockMs),
    runningSince: v.runningSince == null ? null : num(v.runningSince),
    periodStarts: (Array.isArray(v.periodStarts) ? v.periodStarts : [0]).map((x) => num(x)),
    started: !!v.started,
    finished: !!v.finished,
    score: { us: Math.floor(num(v.score?.us)), them: Math.floor(num(v.score?.them)) },
    stints,
    events,
    rev: v.rev,
    ...(internal ? { internal } : {}),
    ...(notes.length ? { notes } : {})
  };
}

export const gameStorageKey = (activityId: string) => `nv-match-game-${activityId}`;

/** Entre l'appareil et le serveur, la partie modifiée le plus récemment gagne. */
export function newerGame(a: GameState | null, b: GameState | null): GameState | null {
  if (!a) return b;
  if (!b) return a;
  return b.rev > a.rev ? b : a;
}

/* ── Les matchs au bulletin et au dossier de la joueuse (JP, 29 nov. 2026) ── */

export interface BulletinMatch {
  activityId: string;
  date: string;
  opponent: string | null;
  opponentLogo?: string | null;
  /** Minutes jouées (sommaire de la gestion du match), null si le temps de jeu n'a pas été noté. */
  minutes: number | null;
  /** Postes joués, du plus long au plus court (noms complets). */
  positions: string[];
  /** Moyenne des notes sur 10 des éducateurs pour ce match. */
  scoreOn10: number | null;
  coaches: { coach: string; score: number | null; strengths: string | null; toImprove: string | null; comment: string | null }[];
  /** Notes prises sur elle pendant le match (dossier de la joueuse seulement, jamais le bulletin des familles). */
  notes?: { t: number; period: number; text: string }[];
}

/** Les matchs d'une joueuse dans une période : temps de jeu du sommaire et fiches des éducateurs, du plus récent au plus ancien. */
export function bulletinMatches(
  playerId: string,
  input: {
    matches: { activityId: string; date: string; opponent: string | null; opponentLogo?: string | null; summary: GameSummary | null }[];
    evaluations: { activityId: string; coach: string; score: number | null; strengths: string | null; toImprove: string | null; comment: string | null }[];
    from: string;
    to: string;
    /** Ajoute les notes du match sur elle (dossier interne seulement). */
    withNotes?: boolean;
  }
): BulletinMatch[] {
  return input.matches
    .filter((m) => m.date >= input.from && m.date <= input.to)
    .map((m) => {
      const line = m.summary?.players.find((p) => p.playerId === playerId) ?? null;
      const coaches = input.evaluations.filter((e) => e.activityId === m.activityId);
      const scores = coaches.map((c) => c.score).filter((x): x is number => typeof x === "number");
      return {
        activityId: m.activityId,
        date: m.date,
        opponent: m.opponent,
        ...(m.opponentLogo ? { opponentLogo: m.opponentLogo } : {}),
        minutes: line ? Math.round(line.played / 60000) : null,
        positions: line ? line.byPosition.map((x) => POSTE_NAMES[x.code] ?? x.code) : [],
        scoreOn10: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
        coaches,
        ...(input.withNotes ? { notes: (m.summary?.notes ?? []).filter((n) => n.playerId === playerId).map((n) => ({ t: n.t, period: n.period, text: n.text })) } : {})
      };
    })
    .filter((m) => (m.minutes ?? 0) > 0 || m.coaches.length > 0 || (m.notes?.length ?? 0) > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}

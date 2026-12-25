/** Les tournois qu'on organise (JP, 24 déc. 2026 : un par mois dès février). Catégories, équipes, poules, horaire par
 *  terrain, scores, classements, finales, bénévoles et argent. Fichier PUR, testé : rien ici ne lit la base. */

export interface Category {
  id: string;
  name: string;
  /** Années de naissance, « 2016-2017 ». */
  years: string;
  /** Joueuses par équipe sur le terrain. */
  size: number;
  finish: Finish;
}
export const FINISHES = [
  { id: "demi", label: "Demi-finales, finale et 3e place" },
  { id: "finale", label: "Finale seulement" },
  { id: "aucune", label: "Classement seulement" }
] as const;
export type Finish = (typeof FINISHES)[number]["id"];

export const TEAM_STATUS = [
  { id: "potentielle", label: "À inviter" },
  { id: "invitee", label: "Invitée" },
  { id: "inscrite", label: "Inscrite, pas payée" },
  { id: "payee", label: "Payée" },
  { id: "refus", label: "Ne vient pas" }
] as const;
export type TeamStatus = (typeof TEAM_STATUS)[number]["id"];
export interface Player {
  number: string;
  name: string;
}
export interface Team {
  id: string;
  categoryId: string;
  name: string;
  club: string;
  contactName: string;
  email: string;
  phone: string;
  status: TeamStatus;
  paidCents: number;
  paidOn: string | null;
  players: Player[];
  note: string;
}
export const ROLES = ["Table et pointage", "Accueil", "Premiers soins", "Terrain et ballons", "Photos", "Cantine"] as const;
export interface Volunteer {
  id: string;
  name: string;
  phone: string;
  role: string;
  from: string;
  to: string;
  /** Terrain, pour la table ; vide = partout. */
  field: string;
  confirmed: boolean;
}
/** Qui joue : une équipe, ou une place qu'on connaîtra plus tard. */
export type Side = { team: string } | { pool: string; rank: number } | { winner: number } | { second: number } | { winOf: string } | { loseOf: string };
export type Phase = "poule" | "demi" | "bronze" | "finale" | "place";
export interface Match {
  id: string;
  categoryId: string;
  phase: Phase;
  pool: string | null;
  a: Side;
  b: Side;
  /** Minutes depuis minuit. */
  start: number;
  field: number;
  /** « Match pour la 5e place ». */
  label: string;
}
export interface Cost {
  id: string;
  label: string;
  cents: number;
}
export interface Tournament {
  name: string;
  date: string;
  place: string;
  start: string;
  end: string;
  /** Pause de tout le monde ; vide = aucune. */
  pauseFrom: string;
  pauseTo: string;
  fields: string[];
  matchMin: number;
  changeMin: number;
  /** Matchs garantis à chaque équipe. */
  guaranteed: number;
  priceCents: number;
  rules: string;
  categories: Category[];
  teams: Team[];
  volunteers: Volunteer[];
  costs: Cost[];
  matches: Match[];
  /** Les équipes et réglages pour lesquels l'horaire a été fait : changé depuis = à refaire. */
  scheduledFor: string;
  /** La page de suivi des parents : fermée tant que JP ne l'ouvre pas. */
  open: boolean;
}
export interface Score {
  matchId: string;
  a: number;
  b: number;
  /** Tirs au but, seulement si égalité en finale. */
  pa: number | null;
  pb: number | null;
  done: boolean;
}

/* ── Lire ce qui arrive ────────────────────────────────── */

export const toMin = (t: string): number | null => (/^([01]?\d|2[0-3]):[0-5]\d$/.test(t) ? Number(t.split(":")[0]) * 60 + Number(t.split(":")[1]) : null);
export const hour = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
const txt = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const int = (v: unknown, lo: number, hi: number, or: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : or);
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : []);
const time = (v: unknown, or: string) => (toMin(txt(v, 5)) === null ? or : txt(v, 5).padStart(5, "0"));
const oneOf = <T extends string>(v: unknown, list: readonly { id: T }[], or: T): T => list.find((x) => x.id === v)?.id ?? or;

export function normalizeTournament(raw: unknown): Tournament {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const categories = arr(r.categories).slice(0, 12).map((c) => ({ id: txt(c.id, 40), name: txt(c.name, 60), years: txt(c.years, 20), size: int(c.size, 1, 11, 7), finish: oneOf(c.finish, FINISHES, "demi") })).filter((c) => c.id);
  const ids = new Set(categories.map((c) => c.id));
  const teams = arr(r.teams).slice(0, 200).map((t): Team => ({
    id: txt(t.id, 40), categoryId: txt(t.categoryId, 40), name: txt(t.name, 80), club: txt(t.club, 120), contactName: txt(t.contactName, 120), email: txt(t.email, 160), phone: txt(t.phone, 40),
    status: oneOf(t.status, TEAM_STATUS, "inscrite"), paidCents: int(t.paidCents, 0, 1_000_000, 0), paidOn: /^\d{4}-\d\d-\d\d$/.test(txt(t.paidOn, 10)) ? txt(t.paidOn, 10) : null,
    players: arr(t.players).slice(0, 30).map((p) => ({ number: txt(p.number, 3), name: txt(p.name, 80) })).filter((p) => p.name), note: txt(t.note, 500)
  })).filter((t) => t.id && ids.has(t.categoryId));
  const fields = (Array.isArray(r.fields) ? r.fields : []).map((f) => txt(f, 40)).filter(Boolean).slice(0, 12);
  return {
    name: txt(r.name, 120), date: /^\d{4}-\d\d-\d\d$/.test(txt(r.date, 10)) ? txt(r.date, 10) : "", place: txt(r.place, 160), start: time(r.start, "09:00"), end: time(r.end, "17:00"),
    pauseFrom: toMin(txt(r.pauseFrom, 5)) === null ? "" : time(r.pauseFrom, ""), pauseTo: toMin(txt(r.pauseTo, 5)) === null ? "" : time(r.pauseTo, ""),
    fields: fields.length ? fields : ["Terrain 1"], matchMin: int(r.matchMin, 4, 90, 20), changeMin: int(r.changeMin, 0, 30, 5), guaranteed: int(r.guaranteed, 1, 6, 3), priceCents: int(r.priceCents, 0, 1_000_000, 0),
    rules: txt(r.rules, 3000), categories, teams,
    volunteers: arr(r.volunteers).slice(0, 100).map((v) => ({ id: txt(v.id, 40), name: txt(v.name, 80), phone: txt(v.phone, 40), role: txt(v.role, 40), from: time(v.from, "09:00"), to: time(v.to, "12:00"), field: txt(v.field, 40), confirmed: v.confirmed === true })).filter((v) => v.id),
    costs: arr(r.costs).slice(0, 40).map((c) => ({ id: txt(c.id, 40), label: txt(c.label, 80), cents: int(c.cents, 0, 10_000_000, 0) })).filter((c) => c.id),
    matches: arr(r.matches).slice(0, 600).filter((m) => ids.has(txt(m.categoryId, 40))).map((m) => ({ id: txt(m.id, 60), categoryId: txt(m.categoryId, 40), phase: (["poule", "demi", "bronze", "finale", "place"] as Phase[]).find((p) => p === m.phase) ?? "poule", pool: m.pool ? txt(m.pool, 2) : null, a: side(m.a), b: side(m.b), start: int(m.start, 0, 1439, 540), field: int(m.field, 0, 11, 0), label: txt(m.label, 60) })),
    scheduledFor: txt(r.scheduledFor, 6000), open: r.open === true
  };
}
function side(v: unknown): Side {
  const s = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (s.pool) return { pool: txt(s.pool, 2), rank: int(s.rank, 1, 8, 1) };
  if (s.winner) return { winner: int(s.winner, 1, 8, 1) };
  if (s.second) return { second: int(s.second, 1, 8, 1) };
  if (s.winOf) return { winOf: txt(s.winOf, 60) };
  if (s.loseOf) return { loseOf: txt(s.loseOf, 60) };
  return { team: txt(s.team, 40) };
}
/** « 7 Léa Roy », « Léa Roy, 7 » ou « Léa Roy » : une joueuse par ligne, collée d'un fichier. */
export function parseRoster(text: string): Player[] {
  return text.split(/\n+/).map((l) => l.replace(/[\t;,]+/g, " ").trim()).filter(Boolean).slice(0, 30).map((l) => {
    const m = l.match(/^#?(\d{1,3})\s+(.+)$/) ?? l.match(/^(.+?)\s+#?(\d{1,3})$/);
    return !m ? { number: "", name: l.slice(0, 80) } : /^\d/.test(m[1]) ? { number: m[1], name: m[2].slice(0, 80) } : { number: m[2], name: m[1].slice(0, 80) };
  });
}

/** Les équipes qui jouent vraiment. */
export const playing = (t: Tournament, categoryId?: string) => t.teams.filter((x) => (x.status === "inscrite" || x.status === "payee") && (!categoryId || x.categoryId === categoryId));

/* ── Les poules et la fin ──────────────────────────────── */

const LETTERS = "ABCDEFGH";
export const MAX_PER_CATEGORY = 20;
/** Poules de 4 ou 5 dès que possible : 3 ou 4 matchs, jamais une équipe qui attend toute la journée. */
export function poolSizes(n: number): number[] {
  if (n < 2) return [];
  if (n <= 5) return [n];
  if (n === 6) return [3, 3];
  if (n === 7) return [4, 3];
  if (n === 11) return [4, 4, 3];
  const count = Math.floor(n / 4);
  return Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));
}
/** Chacune contre chacune, tour par tour : au plus un match par équipe dans un tour. */
export function roundRobin<T>(teams: T[]): [T, T][][] {
  const list: (T | null)[] = teams.length % 2 ? [...teams, null] : [...teams];
  const rounds: [T, T][][] = [];
  for (let r = 0; r < list.length - 1; r++) {
    const games: [T, T][] = [];
    for (let i = 0; i < list.length / 2; i++) {
      const [x, y] = [list[i], list[list.length - 1 - i]];
      if (x !== null && y !== null) games.push(r % 2 ? [y, x] : [x, y]);
    }
    rounds.push(games);
    list.splice(1, 0, list.pop()!);
  }
  return rounds;
}
export interface Draft extends Omit<Match, "start" | "field"> {
  round: number;
}
/** Tous les matchs d'une catégorie, sans les heures. */
export function buildMatches(cat: Category, teamIds: string[], guaranteed: number): { matches: Draft[]; pools: { id: string; teams: string[] }[] } {
  const ids = teamIds.slice(0, MAX_PER_CATEGORY);
  const sizes = poolSizes(ids.length);
  // En serpentin : les équipes d'un même club, ajoutées à la suite, tombent dans des poules différentes.
  const pools = sizes.map((_, i) => ({ id: LETTERS[i], teams: [] as string[] }));
  let k = 0;
  for (const id of ids) {
    while (pools[k % pools.length].teams.length >= sizes[k % pools.length]) k++;
    pools[k % pools.length].teams.push(id);
    k++;
  }
  // Deux petites poules : chaque équipe finit par un match contre celle de l'autre poule qui a le même rang.
  const crossed = pools.length === 2 && ids.length <= 7 && cat.finish !== "aucune";
  const matches: Draft[] = [];
  let last = 0;
  for (const p of pools) {
    const rounds = roundRobin(p.teams);
    const need = guaranteed - (crossed ? 1 : 0);
    const legs = Math.max(1, Math.min(6, Math.ceil(need / Math.max(1, p.teams.length - 1))));
    for (let leg = 0; leg < legs; leg++)
      rounds.forEach((games, r) => {
        // Le dernier tour de rappel s'arrête quand tout le monde a ses matchs garantis (poule de 2 ou de 4).
        if (leg > 0 && p.teams.length % 2 === 0 && leg * rounds.length + r >= need) return;
        const round = leg * rounds.length + r;
        last = Math.max(last, round);
        games.forEach(([a, b], i) => matches.push({ id: `${cat.id}-${p.id}${round + 1}${LETTERS[i]}`, categoryId: cat.id, phase: "poule", pool: p.id, a: { team: leg % 2 ? b : a }, b: { team: leg % 2 ? a : b }, round, label: pools.length > 1 ? `Poule ${p.id}` : "Poule" }));
      });
  }
  const add = (key: string, phase: Phase, a: Side, b: Side, label: string, round: number) => matches.push({ id: `${cat.id}-${key}`, categoryId: cat.id, phase, pool: null, a, b, round, label });
  const [R1, R2] = [last + 1, last + 2];
  if (crossed) {
    for (let rank = Math.min(...sizes); rank >= 2; rank--) add(`P${rank}`, rank === 2 ? "bronze" : "place", { pool: "A", rank }, { pool: "B", rank }, `${2 * rank - 1}e place`, R1);
    add("F", "finale", { pool: "A", rank: 1 }, { pool: "B", rank: 1 }, "Finale", R1);
  } else if (cat.finish === "demi" && ids.length >= 4) {
    const s: [Side, Side, Side, Side] =
      pools.length === 1 ? [{ pool: "A", rank: 1 }, { pool: "A", rank: 4 }, { pool: "A", rank: 2 }, { pool: "A", rank: 3 }]
      : pools.length === 2 ? [{ pool: "A", rank: 1 }, { pool: "B", rank: 2 }, { pool: "B", rank: 1 }, { pool: "A", rank: 2 }]
      : pools.length === 3 ? [{ winner: 1 }, { second: 1 }, { winner: 2 }, { winner: 3 }]
      : [{ winner: 1 }, { winner: 4 }, { winner: 2 }, { winner: 3 }];
    add("D1", "demi", s[0], s[1], "Demi-finale", R1);
    add("D2", "demi", s[2], s[3], "Demi-finale", R1);
    add("B", "bronze", { loseOf: `${cat.id}-D1` }, { loseOf: `${cat.id}-D2` }, "3e place", R2);
    add("F", "finale", { winOf: `${cat.id}-D1` }, { winOf: `${cat.id}-D2` }, "Finale", R2);
  } else if (cat.finish !== "aucune" && ids.length >= 3) {
    add("F", "finale", ...((pools.length === 1 ? [{ pool: "A", rank: 1 }, { pool: "A", rank: 2 }] : pools.length === 2 ? [{ pool: "A", rank: 1 }, { pool: "B", rank: 1 }] : [{ winner: 1 }, { winner: 2 }]) as [Side, Side]), "Finale", R1);
  }
  return { matches, pools };
}

/* ── L'horaire ─────────────────────────────────────────── */

export interface Plan {
  matches: Match[];
  /** Heure de fin du dernier match. */
  endsAt: number | null;
  /** Minutes de trop après l'heure de fin ; 0 = ça entre. */
  overBy: number;
  /** Au moins un match de repos entre deux matchs d'une même équipe. */
  rested: boolean;
}
const teamsOf = (m: Pick<Match, "a" | "b">) => [m.a, m.b].flatMap((s) => ("team" in s ? [s.team] : []));

/** Les heures de début possibles, pause enlevée. */
function* slots(t: Tournament): Generator<number> {
  const step = t.matchMin + t.changeMin;
  const [pf, pt] = [toMin(t.pauseFrom), toMin(t.pauseTo)];
  let at = toMin(t.start)!;
  for (let i = 0; i < 400; i++) {
    if (pf !== null && pt !== null && pt > pf && at < pt && at + t.matchMin > pf) at = pt;
    yield at;
    at += step;
  }
}
function arrange(t: Tournament, drafts: Draft[], rest: number): Match[] {
  const left = [...drafts];
  const out: Match[] = [];
  const lastSlot = new Map<string, number>();
  const played = new Map<string, number>();
  const doneAt = new Map<string, number>();
  const total = new Map<string, number>();
  for (const d of drafts) total.set(d.categoryId, (total.get(d.categoryId) ?? 0) + 1);
  let i = -1;
  for (const start of slots(t)) {
    i++;
    if (!left.length) break;
    const busy = new Set<string>();
    for (let field = 0; field < t.fields.length; field++) {
      const ok = left.filter((d) => {
        if (d.phase !== "poule") {
          // Une finale attend toute sa catégorie, avec un match de repos.
          return left.every((o) => o.categoryId !== d.categoryId || o.round >= d.round) && out.every((o) => o.categoryId !== d.categoryId || drafts.find((x) => x.id === o.id)!.round >= d.round || doneAt.get(o.id)! < i - (rest ? 1 : 0));
        }
        return teamsOf(d).every((x) => !busy.has(x) && (!lastSlot.has(x) || i - lastSlot.get(x)! > rest));
      });
      if (!ok.length) continue;
      // D'abord celles qui ont le moins joué, puis celles qui attendent depuis le plus longtemps, puis la catégorie la plus chargée.
      const score = (d: Draft) => {
        const ts = teamsOf(d);
        const wait = ts.length ? Math.min(...ts.map((x) => i - (lastSlot.get(x) ?? -2))) : 0;
        return [d.phase === "poule" ? 0 : d.phase === "finale" ? 2 : 1, Math.max(0, ...ts.map((x) => played.get(x) ?? 0)), -wait, -left.filter((o) => o.categoryId === d.categoryId).length / total.get(d.categoryId)!, d.round];
      };
      const best = ok.map((d) => ({ d, s: score(d) })).sort((x, y) => x.s.map((v, k) => v - y.s[k]).find((v) => v !== 0) ?? 0)[0].d;
      left.splice(left.indexOf(best), 1);
      const { round: _round, ...m } = best;
      void _round;
      out.push({ ...m, start, field });
      doneAt.set(m.id, i);
      for (const x of teamsOf(best)) {
        busy.add(x);
        lastSlot.set(x, i);
        played.set(x, (played.get(x) ?? 0) + 1);
      }
    }
  }
  return out;
}
/** L'horaire de la journée. On essaie avec un match de repos ; si la journée est trop courte, sans. */
export function planDay(t: Tournament): Plan {
  const drafts = t.categories.flatMap((c) => buildMatches(c, playing(t, c.id).map((x) => x.id), t.guaranteed).matches);
  const end = toMin(t.end)!;
  const make = (rest: number): Plan => {
    const matches = arrange(t, drafts, rest);
    const endsAt = matches.length ? Math.max(...matches.map((m) => m.start)) + t.matchMin : null;
    return { matches, endsAt, overBy: endsAt === null ? 0 : Math.max(0, endsAt - end), rested: rest > 0 };
  };
  const calm = make(1);
  if (!calm.overBy) return calm;
  const tight = make(0);
  return tight.overBy < calm.overBy ? tight : calm;
}
/** Ce qui a servi à faire l'horaire : si ça change, il faut le refaire. */
export const fingerprint = (t: Tournament) => JSON.stringify([t.start, t.end, t.pauseFrom, t.pauseTo, t.fields.length, t.matchMin, t.changeMin, t.guaranteed, t.categories.map((c) => [c.id, c.finish]), playing(t).map((x) => [x.id, x.categoryId])]);

export interface Problem {
  text: string;
  matchIds: string[];
}
/** Relit l'horaire, même après une correction à la main. */
export function checkPlan(t: Tournament): Problem[] {
  const out: Problem[] = [];
  const name = new Map(t.teams.map((x) => [x.id, x.name]));
  const len = t.matchMin;
  const ms = t.matches;
  for (let i = 0; i < ms.length; i++)
    for (let j = i + 1; j < ms.length; j++) {
      const [x, y] = [ms[i], ms[j]];
      if (Math.abs(x.start - y.start) >= len) continue;
      if (x.field === y.field) out.push({ text: `Deux matchs sur ${t.fields[x.field] ?? "le même terrain"} à ${hour(Math.max(x.start, y.start))}`, matchIds: [x.id, y.id] });
      const both = teamsOf(x).find((k) => teamsOf(y).includes(k));
      if (both) out.push({ text: `${name.get(both) ?? "Une équipe"} joue deux matchs en même temps à ${hour(Math.max(x.start, y.start))}`, matchIds: [x.id, y.id] });
    }
  const need = (m: Match) => [m.a, m.b].flatMap((s) => ("winOf" in s ? [s.winOf] : "loseOf" in s ? [s.loseOf] : []));
  for (const m of ms.filter((x) => x.phase !== "poule")) {
    const before = ms.filter((o) => o.categoryId === m.categoryId && (o.phase === "poule" || need(m).includes(o.id)));
    if (before.some((o) => o.start + len > m.start)) out.push({ text: `${m.label} commence avant la fin des matchs qui la décident`, matchIds: [m.id] });
  }
  if (ms.some((m) => m.field >= t.fields.length)) out.push({ text: "Un match est sur un terrain qui n'existe plus", matchIds: ms.filter((m) => m.field >= t.fields.length).map((m) => m.id) });
  const end = ms.length ? Math.max(...ms.map((m) => m.start)) + len : 0;
  if (end > toMin(t.end)!) out.push({ text: `La journée finit à ${hour(end)}, après l'heure prévue (${hour(toMin(t.end)!)})`, matchIds: [] });
  return out;
}
export interface TeamDay {
  teamId: string;
  matches: number;
  first: number;
  /** Fin de son dernier match de poule. */
  last: number;
  /** Plus petit repos entre deux matchs, en minutes ; null = un seul match. */
  minRest: number | null;
}
/** La journée de chaque équipe. Les matchs de fin garantis (deux petites poules) comptent dans le nombre. */
export function teamDays(t: Tournament): TeamDay[] {
  return playing(t).map((x) => {
    const mine = t.matches.filter((m) => teamsOf(m).includes(x.id)).sort((a, b) => a.start - b.start);
    const pool = mine[0]?.pool;
    // Un rang de sa poule joue un match de fin : on sait qu'elle en a un de plus si chaque rang en a un.
    const size = new Set(t.matches.filter((m) => m.categoryId === x.categoryId && m.pool === pool).flatMap(teamsOf)).size;
    const ranks = new Set(t.matches.filter((m) => m.categoryId === x.categoryId && m.phase !== "poule").flatMap((m) => [m.a, m.b]).flatMap((s) => ("pool" in s && s.pool === pool ? [s.rank] : [])));
    const extra = pool && ranks.size >= size && size > 0 ? 1 : 0;
    const gaps = mine.slice(1).map((m, i) => m.start - (mine[i].start + t.matchMin));
    return { teamId: x.id, matches: mine.length + extra, first: mine[0]?.start ?? 0, last: mine.length ? mine.at(-1)!.start + t.matchMin : 0, minRest: gaps.length ? Math.min(...gaps) : null };
  });
}

/* ── Scores, classements, finales ──────────────────────── */

export const POINTS = { win: 3, draw: 1, loss: 0 };
export interface Row {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}
export type Scores = Map<string, Score>;
/** Classement d'une poule : points, match entre les deux à égalité, différence, buts marqués, puis l'ordre d'inscription. */
export function table(t: Tournament, categoryId: string, pool: string, scores: Scores): Row[] {
  const ms = t.matches.filter((m) => m.categoryId === categoryId && m.phase === "poule" && m.pool === pool);
  const rows = new Map<string, Row>();
  for (const id of ms.flatMap(teamsOf)) if (!rows.has(id)) rows.set(id, { teamId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 });
  const duel = new Map<string, number>();
  for (const m of ms) {
    const s = scores.get(m.id);
    if (!s?.done) continue;
    const [a, b] = teamsOf(m);
    for (const [id, f, g] of [[a, s.a, s.b], [b, s.b, s.a]] as const) {
      const r = rows.get(id)!;
      r.played++;
      r.gf += f;
      r.ga += g;
      if (f > g) r.won++;
      else if (f === g) r.drawn++;
      else r.lost++;
      r.points += f > g ? POINTS.win : f === g ? POINTS.draw : POINTS.loss;
    }
    duel.set(`${a}|${b}`, (duel.get(`${a}|${b}`) ?? 0) + Math.sign(s.a - s.b));
    duel.set(`${b}|${a}`, (duel.get(`${b}|${a}`) ?? 0) - Math.sign(s.a - s.b));
  }
  const order = new Map(t.teams.map((x, i) => [x.id, i]));
  const list = [...rows.values()];
  const tied = (r: Row) => list.filter((x) => x.points === r.points).length === 2;
  return list.sort((x, y) => y.points - x.points || (tied(x) ? (duel.get(`${y.teamId}|${x.teamId}`) ?? 0) - (duel.get(`${x.teamId}|${y.teamId}`) ?? 0) : 0) || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || order.get(x.teamId)! - order.get(y.teamId)!);
}
export const poolsOf = (t: Tournament, categoryId: string) => [...new Set(t.matches.filter((m) => m.categoryId === categoryId && m.pool).map((m) => m.pool!))].sort();
const poolDone = (t: Tournament, categoryId: string, pool: string | null, scores: Scores) => t.matches.filter((m) => m.categoryId === categoryId && m.phase === "poule" && (!pool || m.pool === pool)).every((m) => scores.get(m.id)?.done);

/** Qui gagne un match de fin ; null = pas fini, ou égalité sans tirs au but. */
export function winner(s: Score | undefined): "a" | "b" | null {
  if (!s?.done) return null;
  if (s.a !== s.b) return s.a > s.b ? "a" : "b";
  return s.pa !== null && s.pb !== null && s.pa !== s.pb ? (s.pa > s.pb ? "a" : "b") : null;
}
/** L'équipe derrière une place ; null = pas encore connue. */
export function resolve(t: Tournament, categoryId: string, s: Side, scores: Scores): string | null {
  if ("team" in s) return s.team;
  if ("pool" in s) return poolDone(t, categoryId, s.pool, scores) ? (table(t, categoryId, s.pool, scores)[s.rank - 1]?.teamId ?? null) : null;
  if ("winner" in s || "second" in s) {
    if (!poolDone(t, categoryId, null, scores)) return null;
    const rank = "winner" in s ? 0 : 1;
    // Poules de tailles différentes : on compare la moyenne par match, pas le total.
    const per = (r: Row, v: number) => (r.played ? v / r.played : 0);
    const list = poolsOf(t, categoryId).map((p) => table(t, categoryId, p, scores)[rank]).filter(Boolean).sort((x, y) => per(y, y.points) - per(x, x.points) || per(y, y.gf - y.ga) - per(x, x.gf - x.ga) || per(y, y.gf) - per(x, x.gf));
    return list[("winner" in s ? s.winner : s.second) - 1]?.teamId ?? null;
  }
  const id = "winOf" in s ? s.winOf : s.loseOf;
  const m = t.matches.find((x) => x.id === id);
  const w = winner(scores.get(id));
  if (!m || !w) return null;
  const side = "winOf" in s ? (w === "a" ? m.a : m.b) : w === "a" ? m.b : m.a;
  return resolve(t, categoryId, side, scores);
}
const nth = (n: number) => (n === 1 ? "1re" : `${n}e`);
export function sideLabel(t: Tournament, categoryId: string, s: Side, scores: Scores): { name: string; known: boolean } {
  const id = resolve(t, categoryId, s, scores);
  const team = id ? t.teams.find((x) => x.id === id) : null;
  if (team) return { name: team.name, known: true };
  const many = poolsOf(t, categoryId).length > 1;
  if ("pool" in s) return { name: many ? `${nth(s.rank)} de la poule ${s.pool}` : `${nth(s.rank)} au classement`, known: false };
  if ("winner" in s) return { name: `${s.winner === 1 ? "Meilleure" : nth(s.winner)} des 1res de poule`, known: false };
  if ("second" in s) return { name: "Meilleure 2e de poule", known: false };
  if ("winOf" in s) return { name: "Gagnante de la demi-finale", known: false };
  if ("loseOf" in s) return { name: "Perdante de la demi-finale", known: false };
  return { name: "Équipe retirée", known: false };
}
/** Le podium, dès qu'il est connu. */
export function podium(t: Tournament, categoryId: string, scores: Scores): (string | null)[] {
  const ms = t.matches.filter((m) => m.categoryId === categoryId);
  const final = ms.find((m) => m.phase === "finale");
  const bronze = ms.find((m) => m.phase === "bronze");
  const take = (m: Match | undefined, who: "win" | "lose") => {
    const w = m ? winner(scores.get(m.id)) : null;
    return m && w ? resolve(t, categoryId, (w === "a") === (who === "win") ? m.a : m.b, scores) : null;
  };
  if (final) return [take(final, "win"), take(final, "lose"), take(bronze, "win")];
  const pools = poolsOf(t, categoryId);
  return pools.length === 1 && poolDone(t, categoryId, "A", scores) ? table(t, categoryId, "A", scores).slice(0, 3).map((r) => r.teamId) : [null, null, null];
}

/* ── Bénévoles et argent ───────────────────────────────── */

export interface Shift {
  role: string;
  field: string;
  from: number;
  to: number;
  who: Volunteer | null;
}
/** Ce qu'il faut comme parents : une table par terrain et un accueil, en quarts de 3 heures au plus. */
export function shifts(t: Tournament): Shift[] {
  const from = toMin(t.start)!;
  const to = t.matches.length ? Math.max(...t.matches.map((m) => m.start)) + t.matchMin : toMin(t.end)!;
  if (to <= from) return [];
  const parts = Math.max(1, Math.ceil((to - from) / 180));
  const step = Math.ceil((to - from) / parts / 15) * 15;
  const spans = Array.from({ length: parts }, (_, i) => [from + i * step, Math.min(to, from + (i + 1) * step)] as const);
  const used = new Set<string>();
  const find = (role: string, field: string, a: number, b: number) => {
    const v = t.volunteers.find((x) => x.role === role && (!field || x.field === field) && toMin(x.from)! <= a && toMin(x.to)! >= b) ?? t.volunteers.find((x) => !used.has(`${x.id}|${a}`) && x.role === role && !x.field && toMin(x.from)! <= a && toMin(x.to)! >= b);
    if (v) used.add(`${v.id}|${a}`);
    return v ?? null;
  };
  return spans.flatMap(([a, b]) => [...t.fields.map((f) => ({ role: ROLES[0] as string, field: f, from: a, to: b, who: find(ROLES[0], f, a, b) })), { role: "Accueil", field: "", from: a, to: b, who: find("Accueil", "", a, b) }, { role: "Premiers soins", field: "", from: a, to: b, who: find("Premiers soins", "", a, b) }]);
}
/** Notre propre équipe ne paie pas son inscription. */
export const isOurs = (x: Pick<Team, "club" | "name">) => /new valkyria/i.test(`${x.club} ${x.name}`);
export const dueOf = (t: Tournament, x: Team) => (isOurs(x) ? 0 : t.priceCents);
export function money(t: Tournament) {
  const teams = playing(t);
  const costs = t.costs.reduce((s, c) => s + c.cents, 0);
  const received = t.teams.reduce((s, x) => s + x.paidCents, 0);
  const owed = teams.reduce((s, x) => s + Math.max(0, dueOf(t, x) - x.paidCents), 0);
  return { teams: teams.length, unpaid: teams.filter((x) => x.paidCents < dueOf(t, x)).length, received, owed, costs, left: received + owed - costs, breakEven: t.priceCents > 0 && costs > 0 ? Math.ceil(costs / t.priceCents) : null };
}

/* ── Ce que les parents peuvent voir ───────────────────── */

/** `logo` : le blason du club ; null = ses initiales. */
export interface PublicSide {
  name: string;
  known: boolean;
  logo: string | null;
  ours: boolean;
}
export interface PublicMatch {
  id: string;
  category: string;
  label: string;
  phase: Phase;
  time: string;
  start: number;
  field: string;
  a: PublicSide;
  b: PublicSide;
  score: { a: number; b: number; pa: number | null; pb: number | null; done: boolean } | null;
}
export interface PublicView {
  name: string;
  date: string;
  place: string;
  rules: string;
  categories: { id: string; name: string; pools: { id: string; rows: (Row & PublicSide)[] }[]; podium: (PublicSide | null)[] }[];
  matches: PublicMatch[];
}
/** Noms d'équipes, horaire, scores et classements. Jamais une joueuse, un contact ni un montant. */
export function publicView(t: Tournament, list: Score[], logoOf: (club: string) => string | null = () => null): PublicView {
  const scores: Scores = new Map(list.map((s) => [s.matchId, s]));
  const face = (id: string | null): PublicSide | null => {
    const x = id ? t.teams.find((y) => y.id === id) : null;
    return x ? { name: x.name, known: true, logo: logoOf(x.club || x.name), ours: isOurs(x) } : null;
  };
  const sideOf = (cat: string, s: Side): PublicSide => face(resolve(t, cat, s, scores)) ?? { ...sideLabel(t, cat, s, scores), logo: null, ours: false };
  return {
    name: t.name, date: t.date, place: t.place, rules: t.rules,
    categories: t.categories.filter((c) => t.matches.some((m) => m.categoryId === c.id)).map((c) => ({ id: c.id, name: c.name, pools: poolsOf(t, c.id).map((p) => ({ id: p, rows: table(t, c.id, p, scores).map((r) => ({ ...r, ...(face(r.teamId) ?? { name: "Équipe retirée", known: false, logo: null, ours: false }) })) })), podium: podium(t, c.id, scores).map(face) })),
    matches: [...t.matches].sort((a, b) => a.start - b.start || a.field - b.field).map((m) => {
      const s = scores.get(m.id);
      return { id: m.id, category: t.categories.find((c) => c.id === m.categoryId)?.name ?? "", label: m.label, phase: m.phase, time: hour(m.start), start: m.start, field: t.fields[m.field] ?? "", a: sideOf(m.categoryId, m.a), b: sideOf(m.categoryId, m.b), score: s ? { a: s.a, b: s.b, pa: s.pa, pb: s.pb, done: s.done } : null };
    })
  };
}
export function parseScore(raw: unknown): Omit<Score, "matchId"> | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 99 ? (v as number) : null);
  const [a, b] = [n(r.a), n(r.b)];
  return a === null || b === null ? null : { a, b, pa: a === b ? n(r.pa) : null, pb: a === b ? n(r.pb) : null, done: r.done === true };
}

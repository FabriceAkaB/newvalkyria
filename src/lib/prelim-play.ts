import { minutesOf } from "@/lib/launch-schedule";
import { eveningKey, fieldNeeds, maxFor, programFor, type PlaceSetting, type Slab, type SlabView } from "@/lib/prelim-schedule";
import type { SeasonRef } from "@/lib/player-clubs";

/** Jouer avec les places de l'horaire préliminaire (JP, 26 déc. 2026 : « voir ce que ça apporterait, et libérer des plages »).
 *  Rien n'est gardé tant qu'il ne le demande pas. Pur, testé. */

export interface PlayProgram {
  id: string;
  name: string;
  capacity: number;
  /** Prix et coûts écrits dans la fiche ; envoyés à JP seulement. */
  money?: { priceCents: number; sessions: number; fieldHourlyCents: number; coachHourlyCents: number };
}

const isElite = (s: Slab) => s.group.startsWith("elite");
const ageOf = (key: string) => key.match(/petites|grandes/)?.[0] ?? "";

/** Libère une plage : ses filles vont dans une autre plage du même lieu, le même âge d'abord, là où il reste assez de place.
 *  L'élite ne se mêle jamais aux autres groupes. `to` = null : aucune plage ne peut les prendre, elles restent sans plage. */
export function freeSlab(id: string, views: SlabView[], places: Record<string, PlaceSetting>, kind: SeasonRef["kind"] = "ete"): { slabs: Slab[]; to: Slab | null; moved: number } {
  const gone = views.find((v) => v.slab.id === id);
  const rest = views.filter((v) => v.slab.id !== id);
  if (!gone) return { slabs: rest.map((v) => v.slab), to: null, moved: 0 };
  const groups = [gone.slab.group, ...(gone.slab.also ?? [])].filter(Boolean);
  if (!groups.length || gone.slab.alterne) return { slabs: rest.map((v) => v.slab), to: null, moved: 0 };
  const fit = rest
    .filter((v) => v.slab.place === gone.slab.place && v.slab.group && !v.slab.alterne && isElite(v.slab) === isElite(gone.slab))
    .map((v) => ({ v, left: maxFor(v.slab, places, kind) - v.count - gone.count, same: ageOf(v.slab.group) === ageOf(gone.slab.group) }))
    .filter((x) => x.left >= 0)
    .sort((a, b) => Number(b.same) - Number(a.same) || b.left - a.left)[0];
  if (!fit) return { slabs: rest.map((v) => v.slab), to: null, moved: gone.count };
  const to: Slab = { ...fit.v.slab, also: [...(fit.v.slab.also ?? []), ...groups] };
  return { slabs: rest.map((v) => (v === fit.v ? to : v.slab)), to, moved: gone.count };
}

const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** Change l'heure de départ d'un soir à un lieu : tous ses blocs se décalent d'autant, la durée ne change pas (JP, 26 déc. 2026).
 *  Rien ne bouge si un bloc commençait avant 6 h ou finissait après 23 h. */
export function shiftNight(slabs: Slab[], key: string, start: string): Slab[] {
  const mine = slabs.filter((x) => eveningKey(x) === key);
  const to = minutesOf(start);
  if (!mine.length || to === null) return slabs;
  const by = to - Math.min(...mine.map((x) => minutesOf(x.start)!));
  if (!by || mine.some((x) => minutesOf(x.start)! + by < 360 || minutesOf(x.end)! + by > 1380)) return slabs;
  return slabs.map((x) => (eveningKey(x) === key ? { ...x, start: clock(minutesOf(x.start)! + by), end: clock(minutesOf(x.end)! + by) } : x));
}

export interface ProgramPlay {
  id: string;
  name: string;
  slabs: number;
  /** Places offertes dans l'horaire, puis places écrites dans la fiche. */
  seats: number;
  sheet: number;
  girls: number;
  /** À ramener, puis places qui restent pour de nouvelles familles si elles reviennent toutes. */
  potential: number;
  open: number;
}
export interface PlayTotals {
  slabs: number;
  seats: number;
  girls: number;
  potential: number;
  open: number;
  /** Filles de trop dans une plage. */
  over: number;
  conflicts: number;
  /** À la même heure, mais rien de sûr : hypothèse, ou match sans heure notée. */
  maybe: number;
  /** Heures de terrain à louer par semaine. */
  hours: number;
  programs: ProgramPlay[];
  /** null = prix pas envoyés, ou aucune plage reliée à un programme. */
  money: { fullCents: number; nowCents: number; costCents: number; unpriced: number } | null;
}
export function playTotals(views: SlabView[], programs: PlayProgram[], places: Record<string, PlaceSetting>, ref: SeasonRef): PlayTotals {
  // La plage en alternance reçoit des filles déjà placées ailleurs : elle coûte des heures, elle n'ajoute ni places ni ventes.
  const rows = views.map((v) => ({ v, max: v.slab.alterne ? 0 : maxFor(v.slab, places, ref.kind), program: programs.find((p) => p.id === programFor(v.slab, programs)) ?? null }));
  const sum = (f: (r: (typeof rows)[number]) => number, l = rows) => l.reduce((n, r) => n + f(r), 0);
  const open = (r: (typeof rows)[number]) => Math.max(0, r.max - r.v.count - r.v.potential.length);
  const priced = rows.filter((r) => r.program?.money?.priceCents);
  const cost = (r: (typeof rows)[number]) => {
    const m = r.program!.money!;
    return Math.round(((minutesOf(r.v.slab.end)! - minutesOf(r.v.slab.start)!) / 60) * m.sessions * (m.fieldHourlyCents + m.coachHourlyCents));
  };
  return {
    slabs: rows.length,
    seats: sum((r) => r.max),
    girls: sum((r) => (r.v.slab.alterne ? 0 : r.v.count)),
    potential: sum((r) => (r.v.slab.alterne ? 0 : r.v.potential.length)),
    open: sum(open),
    over: sum((r) => (r.v.slab.alterne ? 0 : Math.max(0, r.v.count - r.max))),
    conflicts: sum((r) => r.v.girls.conflit.length),
    maybe: sum((r) => r.v.girls.selon.length),
    hours: fieldNeeds(views, ref).reduce((n, f) => n + f.hours, 0),
    programs: programs.flatMap((p) => {
      const mine = rows.filter((r) => r.program?.id === p.id);
      return mine.length ? [{ id: p.id, name: p.name, slabs: mine.length, seats: sum((r) => r.max, mine), sheet: p.capacity, girls: sum((r) => (r.v.slab.alterne ? 0 : r.v.count), mine), potential: sum((r) => (r.v.slab.alterne ? 0 : r.v.potential.length), mine), open: sum(open, mine) }] : [];
    }),
    money: priced.length ? { fullCents: sum((r) => r.max * r.program!.money!.priceCents, priced), nowCents: sum((r) => Math.min(r.max, r.v.count) * r.program!.money!.priceCents, priced), costCents: sum(cost, priced), unpriced: rows.length - priced.length } : null
  };
}

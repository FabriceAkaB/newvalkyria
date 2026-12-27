import { cityByName, kmBetween, type Point } from "@/lib/club-map-core";
import { minutesOf } from "@/lib/launch-schedule";
import { isKnown, LAURENTIDES, NO_CLUB, teamKey, type ClubGirl, type SeasonRef, type TeamWeek, type Tier } from "@/lib/player-clubs";

/** Horaire préliminaire (JP, 26 déc. 2026) : une semaine type, nos plages en face des soirs de chaque club, et des
 *  propositions calculées d'après les conflits, la distance et les votes des parents. Un conflit n'empêche pas une plage
 *  (« ce n'est pas grave ») : il se compte et se nomme. Un soir de club inconnu n'est jamais deviné. Pur, testé. */

/** Deux blocs par soir, et la journée du dimanche (le soir reste possible, pas recommandé). Jours : 0 = lundi. */
export const EVENING = [{ start: "18:00", end: "19:25" }, { start: "19:25", end: "20:55" }];
export const SUNDAY = [{ start: "09:00", end: "10:25" }, { start: "10:25", end: "11:55" }];
export const SAT = 5;
export const SUN = 6;
/** 10 filles de chaque côté du terrain extérieur l'été, jamais plus. */
export const MAX_GIRLS = 20;
/** Plafond strict en gymnase l'hiver (JP, 27 déc. 2026) : 12 joueuses max par gymnase. */
export const MAX_GIRLS_WINTER = 12;
export const maxGirlsFor = (kind: SeasonRef["kind"]): number => (kind === "hiver" ? MAX_GIRLS_WINTER : MAX_GIRLS);
/** Jours où deux pratiques en parallèle dans deux lieux différents sont prévues (0 = lundi). */
export const PARALLEL_DAYS: readonly number[] = [0];
/** Le temps de sortir d'un terrain et de se rendre à l'autre. */
export const TRAVEL_MIN = 30;

/** Nos deux lieux : terrains l'été, gymnases l'hiver. */
export const PLACES_OF: Record<SeasonRef["kind"], { name: string; at: Point }[]> = {
  ete: [
    { name: "Rosemère", at: { lat: 45.6512, lng: -73.7884 } },
    { name: "Saint-Jérôme", at: { lat: 45.7804, lng: -74.0036 } }
  ],
  hiver: [
    { name: "Sainte-Thérèse", at: { lat: 45.6396, lng: -73.8276 } },
    { name: "Prévost", at: { lat: 45.8612, lng: -74.0588 } }
  ]
};
const ALL_PLACES = [...PLACES_OF.ete, ...PLACES_OF.hiver];

export interface Group {
  key: string;
  label: string;
  elite: boolean;
  zone: string | null;
  girls: ClubGirl[];
}

/** Sans année de naissance : d'après son groupe chez nous. */
const older = (g: ClubGirl) => (g.tier ? g.tier.endsWith("grandes") : g.year !== null ? g.year <= 2015 : g.groups.some((x) => /201[2-5]/.test(x)));
const eliteOf = (g: ClubGirl): "grandes" | "petites" | null => {
  if (g.tier) return g.tier === "elite-petites" ? "petites" : g.tier === "elite-grandes" ? "grandes" : null;
  // Pas encore avec nous, mais P1 dans son club : elle s'essaie avec l'élite (règle de JP, 22 déc. 2026).
  if (g.link && g.p1) return older(g) ? "grandes" : "petites";
  const av = g.groups.filter((x) => /\bAV\b/.test(x)).join(" ");
  if (!av) return null;
  // Une 2016 qui s'entraîne avec les 2014-2015 avancées reste avec elles.
  return /2014-2015|2015 AV/.test(av) ? "grandes" : "petites";
};

/** Les 2011 à 2013 ont leur programme semi-privé (JP, 26 déc. 2026) : jamais dans ces groupes, même avancées. */
export const SEMI_LAST = 2013;
const spanOf = (g: ClubGirl) => (g.groups.join(" ").match(/20\d{2}/g) ?? []).map(Number);
export const isSemi = (g: ClubGirl) => (g.year !== null ? g.year <= SEMI_LAST : spanOf(g).length > 0 && spanOf(g).every((y) => y <= SEMI_LAST));
/** « 2013-2014 » sans date de naissance : semi-privé ou groupe, on ne devine pas. */
export const maybeSemi = (g: ClubGirl) => g.year === null && !isSemi(g) && spanOf(g).some((y) => y <= SEMI_LAST);

/** Où joue chaque club : sert seulement quand la famille n'a pas donné sa ville. */
const CLUB_TOWN: Record<string, string> = { "FC Boréal": "Prévost", "FC Révolution": "Saint-Eustache", "Saint-Jérôme": "Saint-Jérôme", Mirabel: "Mirabel", "AS Blainville": "Blainville", "CS Titans": "Bois-des-Filion", "FC LORO": "Lorraine", "Satellites de Sainte-Anne-des-Plaines": "Sainte-Anne-des-Plaines", "CS Sainte-Thérèse": "Sainte-Thérèse", "CS Sainte-Sophie": "Sainte-Sophie", "CS Lachute": "Lachute", "FC Morin-Heights": "Morin-Heights", "CF Mont-Tremblant": "Mont-Tremblant", "CS Mont-Laurier": "Mont-Laurier", "FC Laval": "Laval", ULS: "Repentigny" };
export const cityPoint = (g: ClubGirl): Point | null => {
  const c = String(g.city ?? "").replace(/^s(ain)?te?s?[\s.-]+/i, (m) => (/te/i.test(m) ? "Sainte-" : "Saint-"));
  return cityByName(c) ?? cityByName(String(g.city ?? "")) ?? (g.club ? cityByName(CLUB_TOWN[g.club] ?? "") : null);
};
export function kmTo(g: ClubGirl, place: string): number | null {
  const p = ALL_PLACES.find((x) => x.name === place)?.at ?? cityByName(place);
  const home = cityPoint(g);
  return p && home ? kmBetween(home, p) : null;
}
/** Lieu le plus proche de sa ville ; sans ville, celle de son club ; sinon le premier, au centre. */
export const zoneOf = (g: ClubGirl, ref: SeasonRef): string => [...PLACES_OF[ref.kind]].sort((a, b) => (kmTo(g, a.name) ?? 0) - (kmTo(g, b.name) ?? 0))[0].name;

const yearNear = (g: ClubGirl) => g.year ?? Math.max(...(g.groups.join(" ").match(/20\d{2}/g) ?? [older(g) ? "2014" : "2016"]).map(Number));
/** Plus de 20 filles attendues : autant de groupes qu'il faut, les plus jeunes ensemble. Le Potentiel n'ouvre jamais un groupe de plus :
 *  chaque fille à ramener suit le groupe de son âge, le moins rempli d'abord. */
function split(g: Group, cap = MAX_GIRLS): Group[] {
  const young = (l: ClubGirl[]) => [...l].sort((a, b) => yearNear(b) - yearNear(a) || a.name.localeCompare(b.name, "fr"));
  const sure = young(g.girls.filter((x) => !isPotential(x)));
  const n = Math.ceil(sure.length / cap);
  if (n < 2) return [g];
  const size = Math.ceil(sure.length / n);
  const parts = Array.from({ length: n }, (_, i) => {
    const girls = sure.slice(i * size, (i + 1) * size);
    return { girls, lo: Math.min(...girls.map(yearNear)), hi: Math.max(...girls.map(yearNear)) };
  });
  for (const x of young(g.girls.filter(isPotential))) {
    const y = yearNear(x);
    const far = (p: (typeof parts)[number]) => Math.max(0, p.lo - y, y - p.hi);
    [...parts].sort((a, c) => far(a) - far(c) || a.girls.length - c.girls.length)[0].girls.push(x);
  }
  return parts.map(({ girls, lo, hi }, i) => ({ ...g, key: `${g.key}-${i + 1}`, label: `${g.zone}, groupe ${i + 1} (${lo === hi ? lo : `${lo}-${hi}`})`, girls }));
}
export const tierOf = (g: ClubGirl): Tier => {
  const e = eliteOf(g);
  return e ? `elite-${e}` : older(g) ? "grandes" : "petites";
};

/** L'élite de l'hiver : un groupe par année de naissance (JP, 27 déc. 2026). */
export const WINTER_ELITE = [
  { key: "elite-2017", label: "Élite 2017 et après", has: (y: number) => y >= 2017 },
  { key: "elite-2016", label: "Élite 2016", has: (y: number) => y === 2016 },
  { key: "elite-2015", label: "Élite 2015", has: (y: number) => y <= 2015 }
];
/** L'élite s'entraîne ensemble, en deux groupes d'âge l'été et trois l'hiver ; les autres d'après le lieu le plus proche et l'âge, 20 au plus par groupe. */
export function buildGroups(all: ClubGirl[], ref: SeasonRef): Group[] {
  const girls = all.filter((g) => !isSemi(g));
  const out: Group[] = ref.kind === "hiver" ? WINTER_ELITE.map((e) => ({ key: e.key, label: e.label, elite: true, zone: null, girls: girls.filter((g) => eliteOf(g) && e.has(yearNear(g))) })) : [
    { key: "elite-petites", label: "Élite 2016-2017", elite: true, zone: null, girls: girls.filter((g) => eliteOf(g) === "petites") },
    { key: "elite-grandes", label: "Élite 2014-2015", elite: true, zone: null, girls: girls.filter((g) => eliteOf(g) === "grandes") }
  ];
  for (const p of PLACES_OF[ref.kind]) {
    const near = girls.filter((g) => !eliteOf(g) && zoneOf(g, ref) === p.name);
    out.push({ key: `${p.name}-petites`, label: `${p.name}, 2016 et après`, elite: false, zone: p.name, girls: near.filter((g) => !older(g)) });
    out.push({ key: `${p.name}-grandes`, label: `${p.name}, 2014-2015`, elite: false, zone: p.name, girls: near.filter(older) });
  }
  const cap = maxGirlsFor(ref.kind);
  return out.flatMap((g) => (g.elite ? [g] : split(g, cap)));
}

export interface Slab {
  id: string;
  /** Clé d'un groupe, ou vide pour une plage sans filles connues (nouveau lieu). */
  group: string;
  /** Groupes ajoutés ici quand leur propre plage a été libérée. */
  also?: string[];
  label: string;
  day: number;
  start: string;
  end: string;
  place: string;
  /** Une semaine sur deux une pratique de plus, l'autre un match de futsal. Ses filles ont déjà leur plage : jamais comptées deux fois. */
  alterne?: true;
}

/** Ligue des Laurentides : à 16 h, tous les matchs d'enfants sont finis (JP, 26 déc. 2026). Avec la route, une fille est libre dès
 *  16 h 30 : jamais en conflit avec nos plages du soir. */
export const MATCHES_DONE = "16:00";
const FREE_AFTER_MATCH = minutesOf(MATCHES_DONE)! + TRAVEL_MIN;
export type GirlState = "libre" | "serre" | "selon" | "conflit" | "inconnu";
/** « selon » = conflit possible : à la même heure, mais un soir pas confirmé ou un match sans heure. « serre » = son club l'a le même jour, à une autre heure. Une pratique sans heure notée compte comme un conflit, un match sans heure comme un conflit possible. */
export function girlState(g: ClubGirl, slab: Pick<Slab, "day" | "start" | "end">, weeks: Record<string, TeamWeek>, ref: SeasonRef): GirlState {
  if (g.club === NO_CLUB) return "libre";
  const w = g.club ? weeks[teamKey(g.club, g.year, ref)] : undefined;
  if (!isKnown(w)) return "inconnu";
  if (!w.days[slab.day]) return "libre";
  // « partie » : la plupart de nos filles jouent élite dans leur club, et leur 2e ou 3e pratique y est obligatoire (JP, 26 déc. 2026).
  const hit: GirlState = w.guess ? "selon" : "conflit";
  const h = w.hours[slab.day];
  // Un match sans heure peut être le matin : conflit possible, jamais sûr. Le soir, il ne gêne pas dans les Laurentides.
  if (!h && w.days[slab.day] === "match") return minutesOf(slab.start)! >= FREE_AFTER_MATCH && LAURENTIDES.includes(g.club!) ? "libre" : "selon";
  if (!h) return hit;
  const [a, b, c, d] = [minutesOf(slab.start)!, minutesOf(slab.end)!, minutesOf(h.start)!, minutesOf(h.end)!];
  return a < d + TRAVEL_MIN && c < b + TRAVEL_MIN ? hit : "serre";
}

/** Les plages offertes aux parents dans le sondage du bulletin, et ce qu'elles veulent dire. */
const VOTED = [
  { day: 0, place: "Rosemère", re: /lundi.*rosem/i, morning: false },
  { day: 1, place: "Saint-Jérôme", re: /mardi.*j[ée]r/i, morning: false },
  { day: SUN, place: "Rosemère", re: /dimanche matin.*rosem/i, morning: true }
];
/** « oui » / « non » seulement pour une plage que les parents ont vraiment vue dans le sondage ; sinon null. */
export function voteFor(g: ClubGirl, slab: Pick<Slab, "day" | "start" | "place">): "oui" | "non" | null {
  const v = VOTED.find((x) => x.day === slab.day && x.place === slab.place && x.morning === slab.start < "12:00");
  if (!v || !g.votes?.length) return null;
  return g.votes.some((x) => v.re.test(x)) ? "oui" : "non";
}

/** Potentiel (JP, 26 déc. 2026) : une ancienne, un essai ou un formulaire, sans réponse au sondage. On peut la ramener, mais on ne
 *  compte pas sur elle : elle n'entre ni dans les filles placées, ni dans les conflits. */
export const isPotential = (g: ClubGirl) => Boolean(g.link) && !g.answered && !g.votes?.length;

export interface SlabView {
  slab: Slab;
  /** À ramener : leur place dans cette plage, à part du compte. */
  potential: ClubGirl[];
  girls: Record<GirlState, ClubGirl[]>;
  count: number;
  /** Inscrites cette saison ; les autres sont déjà venues, à l'essai ou nous ont écrit. */
  enrolled: number;
  votes: { oui: number; non: number };
  /** Distance moyenne à vol d'oiseau, en km ; null = aucune ville connue. */
  km: number | null;
  tooMany: boolean;
}
/** Les groupes d'une plage. Un groupe qui grossit se coupe en deux (« -1 », « -2 ») et redevient un seul quand il rapetisse : un horaire
 *  gardé suit, et un groupe qui n'a plus de plage est signalé, jamais perdu. */
export function keysOf(slab: Pick<Slab, "group" | "also">, groups: Group[]): string[] {
  const has = (k: string) => groups.some((g) => g.key === k);
  return [...new Set([slab.group, ...(slab.also ?? [])].map((k) => (has(k) ? k : has(`${k}-1`) ? `${k}-1` : /-1$/.test(k) && has(k.slice(0, -2)) ? k.slice(0, -2) : k)).filter(Boolean))];
}
export function viewSlab(slab: Slab, groups: Group[], weeks: Record<string, TeamWeek>, ref: SeasonRef): SlabView {
  const everyone = keysOf(slab, groups).flatMap((k) => groups.find((g) => g.key === k)?.girls ?? []);
  const list = everyone.filter((g) => !isPotential(g));
  const girls: SlabView["girls"] = { libre: [], serre: [], selon: [], conflit: [], inconnu: [] };
  const votes = { oui: 0, non: 0 };
  const kms: number[] = [];
  for (const g of list) {
    girls[girlState(g, slab, weeks, ref)].push(g);
    const v = ref.kind === "ete" ? voteFor(g, slab) : null;
    if (v) votes[v] += 1;
    const km = kmTo(g, slab.place);
    if (km !== null) kms.push(km);
  }
  return { slab, girls, potential: everyone.filter(isPotential), count: list.length, enrolled: list.filter((g) => !g.link).length, votes, km: kms.length ? Math.round(kms.reduce((a, b) => a + b, 0) / kms.length) : null, tooMany: list.length > maxGirlsFor(ref.kind) };
}

/** Plus c'est petit, mieux c'est : un conflit pèse le plus, puis un non des parents, puis un soir serré. */
const cost = (v: SlabView) => v.girls.conflit.length * 4 + v.girls.selon.length * 2 + v.girls.serre.length * 0.5 + v.votes.non * 2 - v.votes.oui * 2 + (v.km ?? 0) * v.count * 0.02;

export interface Proposal {
  id: string;
  name: string;
  why: string;
  slabs: Slab[];
}

/** Une soirée = un lieu et deux groupes de suite, les plus jeunes d'abord. Jamais deux lieux le même jour : une seule équipe de coachs. */
function evening(keys: string[], groups: Group[], day: number, place: string): Slab[] {
  const blocks = day === SUN ? SUNDAY : EVENING;
  return keys.map((k, i) => ({ id: `${k}-${day}`, group: k, label: groups.find((g) => g.key === k)?.label ?? k, day, ...blocks[i], place }));
}

/** Jours où JP n'ouvre pas un lieu (0 = lundi) : le mercredi à Rosemère (26 déc. 2026). Jamais proposés. */
export const CLOSED: Record<string, number[]> = { Rosemère: [2] };
export const isClosedDay = (place: string, day: number): boolean => Boolean(CLOSED[place]?.includes(day));

/** Trois plages de suite la fin de semaine, des plus jeunes aux plus grandes. */
export const WEEKEND = { [SAT]: [{ start: "12:00", end: "13:25" }, { start: "13:25", end: "14:50" }, { start: "14:50", end: "16:15" }], [SUN]: [...SUNDAY, { start: "11:55", end: "13:20" }] } as Record<number, { start: string; end: string }[]>;
/** L'hiver (JP, 27 déc. 2026) : trois groupes élite, une pratique par semaine chacun, et la fin de semaine en alternance. Chaque soirée a ses
 *  deux blocs : un bloc sans groupe est ouvert aux nouvelles familles, jamais un lieu ouvert pour une seule plage. */
function proposeWinter(groups: Group[], weeks: Record<string, TeamWeek>, ref: SeasonRef): Proposal[] {
  const [main, second] = PLACES_OF.hiver.map((p) => p.name);
  const at = (place: string) => ["petites", "grandes"].flatMap((t) => groups.filter((g) => g.key.startsWith(`${place}-${t}`) && g.girls.length).map((g) => g.key));
  const pairs = (keys: string[]) => Array.from({ length: Math.ceil(keys.length / 2) }, (_, i) => (keys[i * 2 + 1] ? [keys[i * 2], keys[i * 2 + 1]] : ["", keys[i * 2]]));
  const [first = "", ...rest] = at(main);
  const nights = [
    { keys: ["elite-2017", "elite-2016"], place: main },
    { keys: [first, "elite-2015"], place: main },
    ...pairs(rest).map((keys) => ({ keys, place: main })),
    ...pairs(at(second)).map((keys) => ({ keys, place: second }))
  ];
  const slabsOf = (n: (typeof nights)[number], day: number): Slab[] => n.keys.map((k, i) => ({ id: `${k || "nouvelles"}-${day}`, group: k, label: k ? groups.find((g) => g.key === k)?.label ?? k : "Nouvelles familles", day, ...EVENING[i], place: n.place }));
  const week = (days: number[], allowMondayParallel: boolean): Slab[] => {
    let win: { slabs: Slab[]; cost: number } | null = null;
    const walk = (i: number, byDay: Record<number, string[]>, slabs: Slab[], sum: number) => {
      if (i === nights.length) {
        if (!win || sum < win.cost - 1e-9) win = { slabs, cost: sum };
        return;
      }
      const place = nights[i].place;
      for (const day of days) {
        if (isClosedDay(place, day)) continue;
        const taken = byDay[day] ?? [];
        const maxPlaces = allowMondayParallel && PARALLEL_DAYS.includes(day) ? 2 : 1;
        if (taken.length >= maxPlaces || taken.includes(place)) continue;
        const add = slabsOf(nights[i], day);
        const nextByDay = { ...byDay, [day]: [...taken, place] };
        walk(i + 1, nextByDay, [...slabs, ...add], sum + add.reduce((n, x) => n + cost(viewSlab(x, groups, weeks, ref)), 0));
      }
    };
    walk(0, {}, [], 0);
    return (win as { slabs: Slab[] } | null)?.slabs ?? [];
  };
  const evenings = week([0, 1, 2, 3, 4], false);
  const eveningsWithMonday = evenings.length ? evenings : week([0, 1, 2, 3, 4], true);
  // Plus de soirées que de jours de semaine : les dernières restent à placer à la main, l'écran nomme les groupes sans plage.
  const base = eveningsWithMonday.length ? eveningsWithMonday : nights.slice(0, 5).flatMap((n, day) => slabsOf(n, day));
  const weekend = (day: number): Slab[] => WINTER_ELITE.map((e, i) => ({ id: `${e.key}-${day}`, group: e.key, label: e.label, day, ...WEEKEND[day][i], place: main, alterne: true }));
  const order = (l: Slab[]) => [...l].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  return [
    { id: "hiver-samedi", name: "3 groupes élite, samedi après-midi", why: "Une pratique par semaine. Le samedi : une pratique de plus, puis un match de futsal, une semaine sur deux.", slabs: order([...base, ...weekend(SAT)]) },
    { id: "hiver-dimanche", name: "3 groupes élite, dimanche", why: "Le même plan, avec la pratique de plus et les matchs le dimanche.", slabs: order([...base, ...weekend(SUN)]) }
  ];
}

export function propose(groups: Group[], weeks: Record<string, TeamWeek>, ref: SeasonRef): Proposal[] {
  if (ref.kind === "hiver") return proposeWinter(groups, weeks, ref);
  const PLACES = PLACES_OF[ref.kind];
  const [main, second] = PLACES.map((p) => p.name);
  const WEEK = [0, 1, 2, 3, 4];
  // L'élite va au lieu qui fait le moins de route à l'ensemble des filles.
  const elite = groups.filter((g) => g.elite).flatMap((g) => g.girls);
  const road = (place: string) => elite.reduce((n, g) => n + (kmTo(g, place) ?? 0), 0);
  const closest = [...PLACES].sort((a, b) => road(a.name) - road(b.name))[0].name;
  // Une soirée = deux groupes ; un lieu qui a plus de deux groupes prend une soirée de plus.
  const nights = (place: string) => {
    const [young, old] = ["petites", "grandes"].map((t) => groups.filter((g) => g.key.startsWith(`${place}-${t}`)).map((g) => g.key));
    return Array.from({ length: Math.max(young.length, old.length, 1) }, (_, i) => ({ id: i ? "suite" : place, keys: [young[i], old[i]].filter(Boolean), places: [place] }));
  };
  const units = [{ id: "elite", keys: ["elite-petites", "elite-grandes"], places: [closest] }, ...PLACES.flatMap((p) => nights(p.name))];
  const best = (days: Record<string, number[]>): Slab[] => {
    let win: { slabs: Slab[]; cost: number } | null = null;
    const walk = (i: number, used: number[], slabs: Slab[], sum: number) => {
      if (i === units.length) {
        if (!win || sum < win.cost - 1e-9) win = { slabs, cost: sum };
        return;
      }
      const u = units[i];
      for (const day of days[u.id] ?? WEEK) {
        if (used.includes(day)) continue;
        for (const place of u.places) {
          if (CLOSED[place]?.includes(day)) continue;
          const add = evening(u.keys, groups, day, place);
          walk(i + 1, [...used, day], [...slabs, ...add], sum + add.reduce((n, s) => n + cost(viewSlab(s, groups, weeks, ref)), 0));
        }
      }
    };
    walk(0, [], [], 0);
    // Plus de soirées que de jours permis : la fin de semaine s'ouvre aussi.
    if (!win) for (const u of units) days[u.id] = [0, 1, 2, 3, 4, 5, SUN];
    if (!win) walk(0, [], [], 0);
    return [...(win as { slabs: Slab[] } | null)!.slabs].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  };
  return [
    { id: "semaine", name: "Tout en semaine", why: "Des soirs seulement, la fin de semaine reste libre pour les matchs de club et la famille.", slabs: best({ elite: WEEK, [main]: WEEK, [second]: WEEK }) },
    { id: "elite-dimanche", name: "Élite le dimanche matin", why: "L'élite a sa matinée, loin des soirs de club ; un soir de moins en semaine.", slabs: best({ elite: [SUN], [main]: WEEK, [second]: WEEK }) },
    { id: "elite-samedi", name: "Élite le samedi soir", why: "L'élite s'entraîne après les matchs de club du samedi (idée de JP) ; les autres en semaine.", slabs: best({ elite: [SAT], [main]: WEEK, [second]: WEEK }) },
    { id: "lieu-dimanche", name: `${main} le dimanche matin`, why: `${ref.kind === "ete" ? "Comme l'été passé" : "La matinée du dimanche"} à ${main} ; l'élite et ${second} en semaine.`, slabs: best({ elite: WEEK, [main]: [SUN], [second]: WEEK }) },
    { id: "samedi-dimanche", name: `Élite le samedi soir, ${main} le dimanche matin`, why: `La fin de semaine pour l'élite et ${main} ; un seul soir en semaine, à ${second}.`, slabs: best({ elite: [SAT], [main]: [SUN], [second]: WEEK }) }
  ];
}

export interface Totals {
  girls: number;
  libre: number;
  serre: number;
  selon: number;
  conflit: number;
  inconnu: number;
  oui: number;
  non: number;
}
export const totalsOf = (views: SlabView[]): Totals =>
  views.reduce(
    (t, v) => ({ girls: t.girls + (v.slab.alterne ? 0 : v.count), libre: t.libre + v.girls.libre.length, serre: t.serre + v.girls.serre.length, selon: t.selon + v.girls.selon.length, conflit: t.conflit + v.girls.conflit.length, inconnu: t.inconnu + v.girls.inconnu.length, oui: t.oui + v.votes.oui, non: t.non + v.votes.non }),
    { girls: 0, libre: 0, serre: 0, selon: 0, conflit: 0, inconnu: 0, oui: 0, non: 0 }
  );

/** La proposition avec le moins de conflits, un sûr comptant double d'un possible ; à égalité, la plus voulue par les parents. */
export function bestProposal(list: Proposal[], groups: Group[], weeks: Record<string, TeamWeek>, ref: SeasonRef): Proposal | undefined {
  return list.map((p) => ({ p, t: totalsOf(p.slabs.map((x) => viewSlab(x, groups, weeks, ref))) })).sort((a, b) => a.t.conflit * 2 + a.t.selon - (b.t.conflit * 2 + b.t.selon) || b.t.oui - b.t.non - (a.t.oui - a.t.non))[0]?.p;
}

/** Ce que JP a écrit pour un lieu ; null = pas encore, on montre alors un point de départ. */
export interface PlaceSetting {
  /** Places qu'on veut offrir à ce lieu, toutes plages comprises. */
  want: number | null;
  /** Filles que le terrain peut accueillir en même temps. */
  max: number | null;
}
export interface PlaceView {
  place: string;
  slabs: number;
  /** Filles déjà placées dans ses plages, chacune une fois. */
  girls: number;
  want: number;
  wantGuessed: boolean;
  /** En même temps. */
  max: number;
  maxGuessed: boolean;
  /** Dans la semaine : une fille par plage, `max` par plage. */
  room: number;
  /** Ce qu'il manque pour offrir les places voulues : plages de plus, au même maximum. */
  moreSlabs: number;
  /** Plages plus pleines que le terrain. */
  full: string[];
}
/** Le maximum d'une plage : celui de ce soir-là à ce lieu (JP, 26 déc. 2026 : Saint-Jérôme le mardi, 24), sinon celui du lieu, sinon 20. */
export const eveningKey = (s: Pick<Slab, "place" | "day">) => `${s.place}|${s.day}`;
export const maxFor = (s: Pick<Slab, "place" | "day">, settings: Record<string, PlaceSetting>, kind: SeasonRef["kind"] = "ete"): number => settings[eveningKey(s)]?.max ?? settings[s.place]?.max ?? maxGirlsFor(kind);

/** Places voulues et maximum de chaque lieu (JP, 26 déc. 2026). Sans chiffre de JP : les places des programmes du lancement donnés là, et 20
 *  filles en même temps (10 de chaque côté), toujours dits « à confirmer ». */
export function placesOf(views: SlabView[], programs: { id: string; name: string; capacity: number }[], settings: Record<string, PlaceSetting>, kind: SeasonRef["kind"] = "ete"): PlaceView[] {
  return [...new Set(views.map((v) => v.slab.place))].map((place) => {
    const mine = views.filter((v) => v.slab.place === place);
    const s = settings[place] ?? { want: null, max: null };
    const girls = new Set(mine.flatMap((v) => Object.values(v.girls).flat().map((g) => g.playerId))).size;
    const ids = [...new Set(mine.flatMap((v) => programFor(v.slab, programs) ?? []))];
    const want = s.want ?? ids.reduce((n, id) => n + programs.find((p) => p.id === id)!.capacity, 0);
    const max = s.max ?? maxGirlsFor(kind);
    const room = mine.reduce((n, v) => n + (v.slab.alterne ? 0 : maxFor(v.slab, settings, kind)), 0);
    return { place, slabs: mine.length, girls, want, wantGuessed: s.want === null, max, maxGuessed: mine.some((v) => s.max === null && !settings[eveningKey(v.slab)]?.max), room, moreSlabs: max ? Math.max(0, Math.ceil((want - room) / max)) : 0, full: mine.filter((v) => v.count > maxFor(v.slab, settings, kind)).map((v) => v.slab.id) };
  });
}

const everyOne = (v: SlabView) => [...Object.values(v.girls).flat(), ...v.potential];
export interface ProgramFill {
  id: string;
  name: string;
  /** Places du programme, écrites dans sa fiche du lancement. */
  seats: number;
  /** Inscrites cette saison, puis les autres filles déjà passées chez nous, placées dans ses plages. */
  enrolled: number;
  known: number;
  /** Places à remplir avec des filles qui ne sont pas inscrites cette saison, même si toutes nos inscrites reviennent. */
  toFill: number;
  slabs: number;
}
/** Combien de filles chaque programme peut accueillir, et combien il en reste à trouver (JP, 26 déc. 2026 : « pour qu'on veille à le
 *  remplir »). Un programme sans plage dans l'horaire a toutes ses places à remplir. */
export function programFill(views: SlabView[], programs: { id: string; name: string; capacity: number }[]): { rows: ProgramFill[]; seats: number; enrolled: number; known: number; toFill: number; pooled: boolean; inSchedule: { seats: number; toFill: number } } {
  const rows = programs.filter((p) => p.capacity > 0).map((p) => {
    const mine = views.filter((v) => programFor(v.slab, programs) === p.id);
    const girls = [...new Map(mine.flatMap(everyOne).map((g) => [g.playerId, g])).values()];
    const enrolled = girls.filter((g) => !g.link).length;
    return { id: p.id, name: p.name, seats: p.capacity, enrolled, known: girls.length - enrolled, toFill: Math.max(0, p.capacity - enrolled), slabs: mine.length };
  });
  rows.sort((a, b) => Number(b.slabs > 0) - Number(a.slabs > 0) || b.enrolled / b.seats - a.enrolled / a.seats || a.name.localeCompare(b.name, "fr"));
  const sum = (f: (r: ProgramFill) => number) => rows.reduce((n, r) => n + f(r), 0);
  const seats = sum((r) => r.seats);
  const placed = [...new Map(views.flatMap(everyOne).map((g) => [g.playerId, g])).values()];
  // L'automne-hiver : nos programmes se donnent tous dans les mêmes plages. On compte alors les filles une fois, pour l'ensemble.
  const pooled = placed.length > 0 && rows.every((r) => !r.slabs);
  if (pooled) {
    const enrolled = placed.filter((g) => !g.link).length;
    const toFill = Math.max(0, seats - enrolled);
    return { rows, seats, enrolled, known: placed.length - enrolled, toFill, pooled, inSchedule: { seats, toFill } };
  }
  const on = rows.filter((r) => r.slabs);
  return { rows, seats, enrolled: sum((r) => r.enrolled), known: sum((r) => r.known), toFill: sum((r) => r.toFill), pooled, inSchedule: { seats: on.reduce((n, r) => n + r.seats, 0), toFill: on.reduce((n, r) => n + r.toFill, 0) } };
}

export interface FieldNeed {
  key: string;
  place: string;
  day: number;
  start: string;
  end: string;
  hours: number;
  /** Le plus de filles en même temps. */
  peak: number;
  size: string;
}
/** Les terrains à trouver : une location par lieu et par jour, de la première à la dernière plage. */
export function fieldNeeds(views: SlabView[], ref: SeasonRef): FieldNeed[] {
  const gym = ref.kind === "hiver";
  const by = new Map<string, SlabView[]>();
  for (const v of views) by.set(`${v.slab.day}|${v.slab.place}`, [...(by.get(`${v.slab.day}|${v.slab.place}`) ?? []), v]);
  return [...by]
    .map(([key, l]) => {
      const start = l.map((v) => v.slab.start).sort()[0];
      const end = l.map((v) => v.slab.end).sort().at(-1)!;
      // Le terrain se choisit pour les filles attendues et celles qu'on pourrait ramener, sans dépasser une plage pleine.
      const cap = maxGirlsFor(ref.kind);
      const at = (t: string) => l.filter((v) => v.slab.start <= t && t < v.slab.end).reduce((n, v) => n + Math.max(v.count, Math.min(cap, v.count + v.potential.length)), 0);
      const peak = Math.max(...l.map((v) => at(v.slab.start)));
      return { key, place: l[0].slab.place, day: l[0].slab.day, start, end, hours: (minutesOf(end)! - minutesOf(start)!) / 60, peak, size: peak === 0 ? "À décider selon les inscriptions" : gym ? "Gymnase double" : peak <= MAX_GIRLS / 2 ? "Demi-terrain" : peak <= MAX_GIRLS ? "Grand synthétique" : "Grand synthétique et un demi de plus" };
    })
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
}

/** Un lieu ouvert pour un seul bloc (JP, 26 déc. 2026 : « pas idéalement ») : le terrain et les coachs se déplacent pour une plage. */
export const loneSlabs = (slabs: Slab[]): Slab[] => slabs.filter((a) => slabs.filter((b) => b.day === a.day && b.place === a.place).length === 1);

/** Deux de nos lieux ouverts en même temps : il faut deux équipes de coachs. */
export const splitDays = (slabs: Slab[]): number[] => [...new Set(slabs.filter((a) => slabs.some((b) => b.day === a.day && b.place !== a.place && a.start < b.end && b.start < a.end)).map((s) => s.day))].sort();

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function cleanSlabs(raw: unknown): Slab[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 40).flatMap((r: any) => {
    const day = Number(r?.day);
    if (!Number.isInteger(day) || day < 0 || day > 6 || !TIME.test(r?.start) || !TIME.test(r?.end) || r.end <= r.start) return [];
    const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const also = (Array.isArray(r.also) ? r.also : []).map((x: unknown) => text(x, 60)).filter(Boolean).slice(0, 8);
    return [{ id: text(r.id, 60) || `p-${day}-${r.start}`, group: text(r.group, 60), ...(also.length ? { also } : {}), ...(r.alterne === true ? { alterne: true as const } : {}), label: text(r.label, 80) || "Plage", day, start: r.start, end: r.end, place: text(r.place, 60) || "Lieu à choisir" }];
  });
}

export interface Version {
  id: string;
  name: string;
  slabs: Slab[];
  updatedAt: string;
}
export interface SeasonSchedules {
  versions: Version[];
  /** L'horaire retenu par JP. */
  chosen: string | null;
  /** Places voulues et maximum, par lieu, pour toute la saison. */
  places: Record<string, PlaceSetting>;
}
export function readSchedules(raw: unknown): SeasonSchedules {
  const v = (raw && typeof raw === "object" ? raw : {}) as any;
  const versions: Version[] = (Array.isArray(v.versions) ? v.versions : []).flatMap((x: any) => (typeof x?.id === "string" && x.id ? [{ id: x.id.slice(0, 60), name: String(x.name ?? "").trim().slice(0, 60) || "Mon horaire", slabs: cleanSlabs(x.slabs), updatedAt: String(x.updatedAt ?? "") }] : []));
  const whole = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 && (n as number) <= 1000 ? (n as number) : null);
  const places = Object.fromEntries(Object.entries((v.places && typeof v.places === "object" ? v.places : {}) as Record<string, any>).slice(0, 30).map(([k, p]) => [k.slice(0, 60), { want: whole(p?.want), max: whole(p?.max) }]));
  return { versions, chosen: versions.some((x) => x.id === v.chosen) ? v.chosen : null, places };
}

/** Quel programme du lancement reçoit une plage : l'Académie pour l'élite, la Pré-académie du même lieu pour les autres. */
export function programFor(slab: Slab, programs: { id: string; name: string }[]): string | null {
  const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\bsaint\b/g, "st").replace(/[^a-z]+/g, "");
  const pre = (n: string) => /^pre/.test(plain(n));
  const hits = slab.group.startsWith("elite") ? programs.filter((p) => /academie/.test(plain(p.name)) && !pre(p.name)) : programs.filter((p) => pre(p.name) && plain(p.name).includes(plain(slab.place)));
  return hits.length === 1 ? hits[0].id : null;
}

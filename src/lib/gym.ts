/** La gym de JP (JP, 26 déc. 2026) : son programme de 18 mois, la séance du jour et la règle qui dit quand monter une charge.
 *  Pur, testé. Aucun chiffre inventé : une série pas notée reste vide. Ses photos et ses mesures ne sont jamais dans le code. */

export type Muscle = "pecs" | "epaules" | "arriere-epaules" | "dos" | "lombaires" | "biceps" | "triceps" | "abdos" | "quadriceps" | "ischios" | "fessiers" | "mollets";
export const MUSCLE_LABEL: Record<Muscle, string> = { pecs: "Pectoraux", epaules: "Épaules", "arriere-epaules": "Arrière des épaules", dos: "Dos", lombaires: "Bas du dos", biceps: "Biceps", triceps: "Triceps", abdos: "Abdos", quadriceps: "Cuisses", ischios: "Arrière des cuisses", fessiers: "Fessiers", mollets: "Mollets" };

/** Ce que veut dire le poids noté. */
export type Load = "haltere" | "machine" | "corps";
export const LOAD_LABEL: Record<Load, string> = { haltere: "lb par haltère", machine: "lb", corps: "" };

export interface Exercise {
  name: string;
  main: Muscle[];
  help: Muscle[];
  load: Load;
  cue: string;
}
export const EXERCISES = {
  "developpe-incline": { name: "Développé incliné aux haltères", main: ["pecs"], help: ["epaules", "triceps"], load: "haltere", cue: "Omoplates serrées sur le banc. Descends lentement, pousse sans cogner les haltères." },
  "tirage-vertical": { name: "Tirage vertical", main: ["dos"], help: ["biceps"], load: "machine", cue: "Tire tes coudes vers le bas, jusqu'au haut de la poitrine. Pas d'élan." },
  "presse-jambes": { name: "Presse à jambes", main: ["quadriceps"], help: ["fessiers"], load: "machine", cue: "Dos bien collé. Descends tant que tes fesses restent posées, ne bloque pas les genoux." },
  "tirage-horizontal": { name: "Tirage horizontal", main: ["dos"], help: ["biceps", "arriere-epaules"], load: "machine", cue: "Buste immobile. Amène les coudes vers l'arrière et serre les omoplates." },
  "elevations-laterales": { name: "Élévations latérales", main: ["epaules"], help: [], load: "haltere", cue: "Monte à la hauteur des épaules, coudes un peu pliés. Ton corps ne balance pas." },
  "curl-biceps": { name: "Curl biceps", main: ["biceps"], help: [], load: "haltere", cue: "Coudes collés au corps. Descends aussi lentement que tu montes." },
  "extension-triceps": { name: "Extension triceps à la corde", main: ["triceps"], help: [], load: "machine", cue: "Seuls les avant-bras bougent. Écarte la corde en bas." },
  gainage: { name: "Gainage", main: ["abdos"], help: ["lombaires"], load: "corps", cue: "Une ligne droite de la tête aux talons. Serre le ventre et les fesses, respire." },
  "developpe-poitrine-machine": { name: "Développé poitrine à la machine", main: ["pecs"], help: ["epaules", "triceps"], load: "machine", cue: "Poignées à la hauteur de la poitrine. Contrôle le retour." },
  "souleve-terre-roumain": { name: "Soulevé de terre roumain", main: ["ischios"], help: ["fessiers", "lombaires"], load: "haltere", cue: "Recule les hanches, dos plat, haltères près des jambes. La première fois, fais-toi montrer le geste." },
  "leg-curl": { name: "Leg curl assis", main: ["ischios"], help: [], load: "machine", cue: "Plie les genoux sans à-coup, reviens lentement." },
  "mollets-machine": { name: "Mollets à la machine", main: ["mollets"], help: [], load: "machine", cue: "Monte haut, arrête une seconde, descends le talon sous la marche." },
  "developpe-epaules-machine": { name: "Développé épaules à la machine", main: ["epaules"], help: ["triceps"], load: "machine", cue: "Dos collé, ne cambre pas. Pousse vers le haut sans bloquer les coudes." },
  "tirage-prise-neutre": { name: "Tirage vertical, prise neutre", main: ["dos"], help: ["biceps"], load: "machine", cue: "Paumes face à face. Coudes vers le bas, sans élan." },
  "developpe-incline-machine": { name: "Développé incliné à la machine", main: ["pecs"], help: ["epaules", "triceps"], load: "machine", cue: "Pousse vers le haut et l'avant, épaules basses." },
  "rowing-support": { name: "Rowing avec support de poitrine", main: ["dos"], help: ["biceps", "arriere-epaules"], load: "machine", cue: "Poitrine toujours posée sur le support. Tire avec les coudes." },
  "oiseau-machine": { name: "Oiseau à la machine", main: ["arriere-epaules"], help: ["dos"], load: "machine", cue: "Bras presque tendus. Ouvre, puis contrôle le retour." },
  "curl-marteau": { name: "Curl marteau", main: ["biceps"], help: [], load: "haltere", cue: "Pouces vers le haut, poignets droits, coudes immobiles." },
  "goblet-squat": { name: "Goblet squat", main: ["quadriceps"], help: ["fessiers", "abdos"], load: "haltere", cue: "Haltère contre la poitrine. Descends entre tes genoux, dos droit, talons au sol." },
  "hip-thrust": { name: "Hip thrust", main: ["fessiers"], help: ["ischios"], load: "machine", cue: "Haut du dos sur le banc. Serre les fesses en haut, sans creuser le dos." },
  "leg-extension": { name: "Leg extension", main: ["quadriceps"], help: [], load: "machine", cue: "Tends les jambes sans donner de coup, redescends lentement." },
  "dead-bug": { name: "Dead bug", main: ["abdos"], help: ["lombaires"], load: "corps", cue: "Bas du dos collé au sol. Bras et jambe opposés, lentement." }
} as const satisfies Record<string, Exercise>;
export type ExerciseId = keyof typeof EXERCISES;
export const exerciseOf = (id: ExerciseId): Exercise => EXERCISES[id];

export interface Item {
  ex: ExerciseId;
  sets: number;
  min: number;
  max: number;
  rest: number;
  unit?: "sec" | "cote";
}
export type WorkoutId = "jour0" | "haut-a" | "bas-a" | "haut-b" | "bas-b" | "epaules-bras" | "haut-c";
export type PerWeek = 3 | 4 | 5;
const i = (ex: ExerciseId, sets: number, min: number, max: number, rest: number, unit?: Item["unit"]): Item => ({ ex, sets, min, max, rest, ...(unit ? { unit } : {}) });
export const WORKOUTS: Record<WorkoutId, { name: string; focus: string; items: Item[] }> = {
  jour0: { name: "Corps complet, jour 0", focus: "Trouver tes charges de départ", items: [i("developpe-incline", 2, 8, 12, 120), i("tirage-vertical", 2, 10, 12, 120), i("presse-jambes", 2, 10, 12, 120), i("tirage-horizontal", 2, 10, 12, 120), i("elevations-laterales", 2, 12, 15, 75), i("curl-biceps", 2, 10, 12, 75), i("extension-triceps", 2, 10, 12, 75), i("gainage", 2, 30, 30, 60, "sec")] },
  "haut-a": { name: "Haut du corps A", focus: "Pectoraux, dos, bras", items: [i("developpe-incline", 3, 8, 12, 120), i("tirage-vertical", 3, 8, 12, 120), i("developpe-poitrine-machine", 2, 10, 12, 120), i("tirage-horizontal", 3, 8, 12, 120), i("elevations-laterales", 3, 12, 15, 75), i("curl-biceps", 2, 10, 15, 75), i("extension-triceps", 2, 10, 15, 75)] },
  "bas-a": { name: "Bas du corps A", focus: "Jambes, abdos", items: [i("presse-jambes", 3, 10, 12, 150), i("souleve-terre-roumain", 3, 8, 12, 150), i("leg-curl", 2, 10, 15, 90), i("mollets-machine", 3, 12, 15, 75), i("gainage", 2, 30, 45, 60, "sec")] },
  "haut-b": { name: "Haut du corps B", focus: "Épaules, dos, pectoraux, bras", items: [i("developpe-epaules-machine", 3, 8, 12, 120), i("tirage-prise-neutre", 3, 8, 12, 120), i("developpe-incline-machine", 3, 8, 12, 120), i("rowing-support", 3, 8, 12, 120), i("oiseau-machine", 2, 12, 15, 75), i("elevations-laterales", 2, 12, 15, 75), i("curl-marteau", 2, 10, 15, 75), i("extension-triceps", 2, 10, 15, 75)] },
  "bas-b": { name: "Bas du corps B", focus: "Jambes, fessiers, abdos", items: [i("goblet-squat", 3, 8, 12, 150), i("hip-thrust", 3, 10, 12, 120), i("leg-extension", 2, 10, 15, 90), i("leg-curl", 3, 10, 15, 90), i("mollets-machine", 3, 12, 15, 75), i("dead-bug", 2, 8, 12, 60, "cote")] },
  // À cinq jours (JP, 26 déc. 2026) : une séance de plus pour ses priorités, épaules et bras, et un haut du corps qui tient dans son heure.
  "epaules-bras": { name: "Épaules et bras", focus: "Largeur d'épaules, biceps, triceps", items: [i("developpe-epaules-machine", 3, 8, 12, 120), i("elevations-laterales", 3, 12, 15, 75), i("oiseau-machine", 3, 12, 15, 75), i("curl-biceps", 3, 10, 15, 75), i("extension-triceps", 3, 10, 15, 75), i("gainage", 2, 30, 45, 60, "sec")] },
  "haut-c": { name: "Haut du corps B", focus: "Haut des pectoraux, dos, bras", items: [i("developpe-incline-machine", 3, 8, 12, 120), i("tirage-prise-neutre", 3, 8, 12, 120), i("rowing-support", 3, 8, 12, 120), i("elevations-laterales", 2, 12, 15, 75), i("curl-marteau", 2, 10, 15, 75), i("extension-triceps", 2, 10, 15, 75)] }
};
/** Les séances de la semaine, dans l'ordre, selon le nombre de jours. */
export const weekWorkouts = (perWeek: PerWeek): WorkoutId[] => (perWeek === 5 ? ["haut-a", "bas-a", "epaules-bras", "bas-b", "haut-c"] : ["haut-a", "bas-a", "haut-b", "bas-b"]);
export const isWorkout = (v: unknown): v is WorkoutId => typeof v === "string" && Object.hasOwn(WORKOUTS, v);

export const DAY_ZERO = "2026-12-26";
export const START = "2026-12-28";
export const END = "2028-06-26";
/** Deux séries seulement par exercice la première semaine. JP est sportif, a déjà fait du gym et n'a aucune blessure (26 déc. 2026) :
 *  une semaine de reprise suffit, au lieu de deux. */
export const EASY_UNTIL = "2027-01-03";
export const PHASES = [
  { from: DAY_ZERO, to: "2027-01-31", name: "Fondations", text: "Apprendre les gestes, trouver tes charges, installer la routine." },
  { from: "2027-02-01", to: "2027-06-30", name: "Construction musculaire", text: "Monter les charges et les répétitions, bâtir la force et la masse." },
  { from: "2027-07-01", to: "2027-12-31", name: "Développement ciblé", text: "Ajuster selon les muscles qui avancent moins vite et ta récupération." },
  { from: "2028-01-01", to: END, name: "Consolidation", text: "Continuer de progresser et te comparer à ton départ." }
];
export const phaseOf = (day: string) => PHASES.find((p) => day <= p.to) ?? PHASES[PHASES.length - 1];

const at = (day: string) => Date.parse(`${day}T12:00:00Z`);
export const addDays = (day: string, n: number) => new Date(at(day) + n * 86_400_000).toISOString().slice(0, 10);
/** 0 = lundi. */
export const weekday = (day: string) => (new Date(at(day)).getUTCDay() + 6) % 7;
export const mondayOf = (day: string) => addDays(day, -weekday(day));

const ROTATION: WorkoutId[] = ["haut-a", "bas-a", "haut-b", "bas-b"];
const FOUR: Record<number, WorkoutId> = { 0: "haut-a", 1: "bas-a", 3: "haut-b", 5: "bas-b" };
const THREE = [0, 3, 5];
/** La séance prévue ; null = repos. À cinq fois : du lundi au vendredi, comme les blocs de gym de son agenda. À trois fois par semaine, les quatre séances se suivent d'une fois à l'autre. */
export function plannedOn(day: string, perWeek: PerWeek, done: DayLog[] = []): WorkoutId | null {
  if (day === DAY_ZERO) return "jour0";
  if (day < START || day > END) return null;
  if (perWeek === 5) return weekWorkouts(5)[weekday(day)] ?? null;
  if (perWeek === 4) return FOUR[weekday(day)] ?? null;
  if (!THREE.includes(weekday(day))) return null;
  const past = done.filter((d) => d.day < day && d.finishedAt && d.workout !== "jour0").sort((a, b) => a.day.localeCompare(b.day));
  const last = past.at(-1);
  return last ? ROTATION[(ROTATION.indexOf(last.workout) + 1) % 4] : "haut-a";
}
/** Repos entre deux séries. En janvier les poids sont encore légers : 90 secondes pour les gros exercices, 60 pour les petits. Dès février,
 *  les vrais temps du programme : plus la charge est lourde, plus il faut récupérer pour garder ses répétitions. */
export const restOn = (item: Item, day: string) => (day <= PHASES[0].to ? (item.rest >= 90 ? 90 : 60) : item.rest);
export const setsOn = (item: Item, day: string) => (day <= EASY_UNTIL ? Math.min(2, item.sets) : item.sets);

export interface SetLog {
  lb: number | null;
  /** Répétitions, ou secondes pour le gainage. */
  reps: number | null;
  /** Répétitions encore possibles à la fin de la série. */
  rir: number | null;
  done: boolean;
}
export interface ExLog {
  sets: SetLog[];
  tech: "bonne" | "revoir" | null;
  pain: boolean;
  note: string;
}
export const WARM_IDS = ["marche", "mobilite"] as const;
export type WarmId = (typeof WARM_IDS)[number];
export type Felt = "leger" | "bon" | "lourd";
export interface DayLog {
  day: string;
  workout: WorkoutId;
  startedAt: string | null;
  finishedAt: string | null;
  /** Énergie de 1 à 5, à la fin. */
  energy: number | null;
  ex: Partial<Record<ExerciseId, ExLog>>;
  /** Parties de l'échauffement faites. */
  warm: WarmId[];
  /** Son impression sur les poids de toute la séance. */
  felt: Felt | null;
  /** Heure de la dernière modification : la plus récente gagne. */
  rev: number;
}
export const emptySet = (): SetLog => ({ lb: null, reps: null, rir: null, done: false });
export const emptyEx = (n: number): ExLog => ({ sets: Array.from({ length: n }, emptySet), tech: null, pain: false, note: "" });
export const newDay = (day: string, workout: WorkoutId): DayLog => ({ day, workout, startedAt: null, finishedAt: null, energy: null, ex: {}, warm: [], felt: null, rev: 0 });

const num = (v: unknown, max: number, step = 1): number | null => {
  const n = typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n / step) * step : null;
};
const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v.slice(0, 30) : null);
/** Tout ce qui vient du téléphone ou de la base passe ici ; null = pas une séance. */
export function cleanDay(raw: any): DayLog | null {
  if (!raw || typeof raw !== "object" || !/^20\d{2}-\d{2}-\d{2}$/.test(raw.day) || Number.isNaN(at(raw.day)) || !isWorkout(raw.workout)) return null;
  const ex: DayLog["ex"] = {};
  for (const id of Object.keys(EXERCISES) as ExerciseId[]) {
    const e = raw.ex?.[id];
    if (!e || typeof e !== "object") continue;
    ex[id] = {
      sets: (Array.isArray(e.sets) ? e.sets : []).slice(0, 8).map((s: any) => ({ lb: num(s?.lb, 1500, 0.5), reps: num(s?.reps, 600), rir: num(s?.rir, 5), done: s?.done === true })),
      tech: e.tech === "bonne" || e.tech === "revoir" ? e.tech : null,
      pain: e.pain === true,
      note: typeof e.note === "string" ? e.note.slice(0, 300) : ""
    };
  }
  const energy = num(raw.energy, 5);
  return { day: raw.day, workout: raw.workout, startedAt: iso(raw.startedAt), finishedAt: iso(raw.finishedAt), energy: energy || null, ex, warm: WARM_IDS.filter((x) => Array.isArray(raw.warm) && raw.warm.includes(x)), felt: raw.felt === "leger" || raw.felt === "bon" || raw.felt === "lourd" ? raw.felt : null, rev: num(raw.rev, 9e15) ?? 0 };
}
/** Deux copies du même jour : la plus récente. */
export function mergeDays(a: DayLog[], b: DayLog[]): DayLog[] {
  const by = new Map(a.map((d) => [d.day, d]));
  for (const d of b) if ((by.get(d.day)?.rev ?? -1) < d.rev) by.set(d.day, d);
  return [...by.values()].sort((x, y) => x.day.localeCompare(y.day));
}

const worked = (e: ExLog | undefined) => (e?.sets ?? []).filter((s) => s.done && s.reps !== null);
export interface Past {
  day: string;
  log: ExLog;
  sets: SetLog[];
  felt?: Felt | null;
}
/** Chaque fois qu'il a fait cet exercice, la plus récente d'abord, toutes séances confondues. */
export const historyOf = (days: DayLog[], ex: ExerciseId, before = "9999"): Past[] =>
  days.filter((d) => d.day < before).flatMap((d) => (worked(d.ex[ex]).length ? [{ day: d.day, log: d.ex[ex]!, sets: worked(d.ex[ex]), felt: d.felt }] : [])).sort((a, b) => b.day.localeCompare(a.day));
export const topLoad = (sets: SetLog[]) => sets.reduce<number | null>((m, s) => (s.lb !== null && s.lb > (m ?? -1) ? s.lb : m), null);
export const volumeOf = (sets: SetLog[], load: Load) => sets.reduce((n, s) => n + (s.lb ?? 0) * (s.reps ?? 0) * (load === "haltere" ? 2 : 1), 0);

/** Repères d'après son poids (JP, 26 déc. 2026) : part du poids du corps pour commencer, puis au bout de 18 mois. Estimations prudentes
 *  pour quelqu'un qui commence ; chaque machine est différente. Jamais une obligation, ni une raison de forcer. */
const SHARE: Partial<Record<ExerciseId, [start: number, end: number]>> = {
  "developpe-incline": [0.15, 0.35], "tirage-vertical": [0.45, 0.9], "presse-jambes": [0.9, 2], "tirage-horizontal": [0.45, 0.9], "elevations-laterales": [0.056, 0.13],
  "curl-biceps": [0.115, 0.22], "extension-triceps": [0.2, 0.4], "developpe-poitrine-machine": [0.4, 0.85], "souleve-terre-roumain": [0.19, 0.4], "leg-curl": [0.38, 0.75],
  "mollets-machine": [0.6, 1.3], "developpe-epaules-machine": [0.26, 0.6], "tirage-prise-neutre": [0.45, 0.9], "developpe-incline-machine": [0.34, 0.75], "rowing-support": [0.34, 0.8],
  "oiseau-machine": [0.23, 0.48], "curl-marteau": [0.115, 0.23], "goblet-squat": [0.22, 0.48], "hip-thrust": [0.5, 1.5], "leg-extension": [0.38, 0.9]
};
export interface Marks {
  start: number;
  mid: number;
  end: number;
}
export function marksOf(ex: ExerciseId, bodyLb: number | null): Marks | null {
  const s = SHARE[ex];
  if (!s || !bodyLb) return null;
  const round = (v: number) => (v < 10 ? Math.round(v / 2.5) * 2.5 : Math.round(v / 5) * 5);
  const [a, b] = [s[0] * bodyLb, s[1] * bodyLb];
  // On avance plus vite au début : un peu plus de la moitié du chemin dans les six premiers mois.
  return { start: round(a), mid: round(a + (b - a) * 0.55), end: round(b) };
}

export interface Advice {
  kind: "depart" | "monte" | "garde" | "baisse" | "arret";
  lb: number | null;
  text: string;
}
/** Le plus petit cran : 2,5 lb pour un haltère léger, 5 lb sinon, 10 lb sur une machine déjà lourde. */
export const notch = (lb: number, load: Load) => (load === "haltere" ? (lb < 25 ? 2.5 : 5) : lb >= 100 ? 10 : 5);
/** Sa dernière séance finie lui a paru trop légère : les exercices qu'il n'a jamais faits partent un cran plus haut. */
export const lastWasLight = (days: DayLog[], before: string) => days.filter((d) => d.finishedAt && d.day < before).sort((a, b) => b.day.localeCompare(a.day))[0]?.felt === "leger";
/** Quoi mettre sur la barre : on monte seulement quand la charge d'avant est maîtrisée. Jamais de hausse avec une douleur, une technique à
 *  revoir ou une donnée manquante. Une proposition, jamais imposée. */
export function advise(item: Item, past: Past[], bodyLb: number | null = null, light = false): Advice {
  const load = exerciseOf(item.ex).load;
  const last = past[0];
  const start = marksOf(item.ex, bodyLb)?.start ?? null;
  const guess = start === null ? null : light ? start + notch(start, load) : start;
  if (!last && guess !== null) return { kind: "depart", lb: guess, text: `${light ? "Un cran de plus, comme ta dernière séance était légère." : "Estimé d'après ton poids."} Fais d'abord une série très légère. S'il te reste plus de 3 répétitions à la fin, monte ; si tu peines, baisse.` };
  if (!last) return { kind: "depart", lb: null, text: load === "corps" ? "Première fois : arrête avant que ta position se défasse." : "Première fois : choisis une charge qui te laisse encore 3 répétitions." };
  const lb = topLoad(last.sets);
  const heavy = last.sets.filter((s) => s.lb === lb);
  const word = item.unit === "sec" ? "secondes" : "répétitions";
  if (last.log.pain) return { kind: "arret", lb: null, text: "Tu avais une douleur inhabituelle. Laisse cet exercice, ou reprends très léger. Si ça reste, vois un professionnel." };
  if (last.log.tech === "revoir") return { kind: "garde", lb, text: "Même charge : d'abord un geste propre sur toutes les séries." };
  const low = heavy.some((s) => s.reps! < item.min);
  if (low && load !== "corps" && lb) return { kind: "baisse", lb: Math.max(0, Math.min(lb - 2.5, Math.round((lb * 0.9) / 2.5) * 2.5)), text: `Un peu plus léger, pour faire au moins ${item.min} ${word} partout.` };
  const top = last.sets.length >= 2 && last.sets.every((s) => s.lb === lb && s.reps! >= item.max);
  const known = last.sets.every((s) => s.rir !== null);
  // Séance trouvée trop légère : même charge partout, assez de répétitions, et aucune série notée presque à fond.
  const easy = last.felt === "leger" && last.sets.length >= 2 && last.sets.every((s) => s.lb === lb && s.reps! >= item.min && (s.rir === null || s.rir >= 2));
  if (last.felt !== "lourd" && (easy || (top && known && last.sets.every((s) => s.rir! >= 2)))) {
    if (load === "corps") return { kind: "monte", lb: null, text: item.unit === "sec" ? "Maîtrisé : ajoute 5 à 10 secondes." : "Maîtrisé : ralentis le geste, ou ajoute 1 ou 2 répétitions." };
    return { kind: "monte", lb: lb === null ? null : lb + notch(lb, load), text: easy ? "La dernière fois, c'était trop léger pour toi : monte d'un cran. S'il t'en reste encore plus de 3, monte encore à la série suivante." : "Charge maîtrisée : monte d'un seul cran." };
  }
  if (top && !known) return { kind: "garde", lb, text: "Tu as tout réussi. Note aussi combien il t'en restait, pour savoir si tu peux monter." };
  return { kind: "garde", lb, text: load === "corps" ? `Vise ${item.max} ${word}.` : `Même charge, et une répétition de plus si tu peux, jusqu'à ${item.max}.` };
}
/** Trois fois de suite sans avancer : ni plus lourd, ni plus de répétitions. */
export function stalled(past: Past[]): boolean {
  if (past.length < 4) return false;
  const score = (p: Past) => (topLoad(p.sets) ?? 0) * 1000 + p.sets.reduce((n, s) => n + s.reps!, 0) / p.sets.length;
  return past.slice(0, 3).every((p) => score(p) <= score(past[3]));
}

/** Où il en est dans la séance. */
export function progressOf(d: DayLog): { done: number; total: number; next: ExerciseId | null } {
  const items = WORKOUTS[d.workout].items;
  const full = (it: Item) => d.ex[it.ex]?.pain || worked(d.ex[it.ex]).length >= setsOn(it, d.day);
  return { done: items.filter(full).length, total: items.length, next: items.find((it) => !full(it))?.ex ?? null };
}
/** Durée d'une séance en minutes : échauffement, environ 40 secondes par série, repos. Elle doit tenir dans son bloc d'une heure. */
export const minutesFor = (w: WorkoutId, day: string): number => Math.round(8 + WORKOUTS[w].items.reduce((n, it) => n + setsOn(it, day) * (40 + restOn(it, day)), 0) / 60);
/** Une séance manquée ne se double jamais : on la fait au prochain jour libre. */
export function weekOf(day: string, perWeek: PerWeek, days: DayLog[]) {
  const monday = mondayOf(day);
  const list = Array.from({ length: 7 }, (_, n) => {
    const d = addDays(monday, n);
    const log = days.find((x) => x.day === d) ?? null;
    return { day: d, planned: log?.finishedAt ? log.workout : plannedOn(d, perWeek, days), done: Boolean(log?.finishedAt) };
  });
  return { list, done: list.filter((x) => x.done).length };
}
export const nextPlanned = (day: string, perWeek: PerWeek, days: DayLog[]): { day: string; workout: WorkoutId } | null => {
  for (let n = 1; n <= 7; n++) {
    const d = addDays(day, n);
    const w = plannedOn(d, perWeek, days);
    if (w) return { day: d, workout: w };
  }
  return null;
};

export interface GymSettings {
  perWeek: PerWeek;
  /** Ses pesées, seulement s'il les note. */
  weights: { on: string; lb: number }[];
  /** Ses preuves du jour : portions de protéines (25 g) et nuit de 7 heures. */
  daily: Proof[];
  /** Taille et âge, pour estimer ce qu'il doit manger. Jamais dans le code. */
  profile: { cm: number; age: number } | null;
  /** Calories ajoutées ou enlevées par ses bilans, et le jour du dernier changement. */
  extra: number;
  changedOn: string | null;
}
export interface Proof {
  on: string;
  protein: number;
  sleep: boolean;
}
export function cleanSettings(raw: any): GymSettings {
  const by = new Map<string, number>();
  for (const w of Array.isArray(raw?.weights) ? raw.weights : []) {
    const lb = num(w?.lb, 500, 0.1);
    if (/^20\d{2}-\d{2}-\d{2}$/.test(w?.on) && lb && lb >= 60) by.set(w.on, Math.round(lb * 10) / 10);
  }
  const daily = new Map<string, Proof>();
  for (const p of Array.isArray(raw?.daily) ? raw.daily : []) if (/^20\d{2}-\d{2}-\d{2}$/.test(p?.on)) daily.set(p.on, { on: p.on, protein: num(p.protein, 12) ?? 0, sleep: p.sleep === true });
  const [cm, age] = [num(raw?.profile?.cm, 230), num(raw?.profile?.age, 100)];
  const extra = typeof raw?.extra === "number" && Math.abs(raw.extra) <= 1500 ? Math.round(raw.extra / 100) * 100 : 0;
  return { perWeek: raw?.perWeek === 3 || raw?.perWeek === 4 ? raw.perWeek : 5, weights: [...by].map(([on, lb]) => ({ on, lb })).sort((a, b) => a.on.localeCompare(b.on)).slice(-600), daily: [...daily.values()].sort((a, b) => a.on.localeCompare(b.on)).slice(-600), profile: cm && age && cm >= 120 && age >= 14 ? { cm, age } : null, extra, changedOn: /^20\d{2}-\d{2}-\d{2}$/.test(raw?.changedOn) ? raw.changedOn : null };
}
export const proofOn = (s: GymSettings, day: string): Proof => s.daily.find((p) => p.on === day) ?? { on: day, protein: 0, sleep: false };
/** Environ 1,6 g de protéines par kilo (position de l'ISSN, 2017 : 1,4 à 2 g pour bâtir du muscle), en portions de 25 g. */
export const proteinGoal = (bodyLb: number | null): number => Math.max(3, Math.min(8, Math.round((((bodyLb ?? 150) / 2.2046) * 1.6) / 25)));
/** La semaine jusqu'à aujourd'hui : séances, protéines et nuits, chacune pour un tiers. Les jours avant son départ ne comptent pas. */
export function weekProof(day: string, s: GymSettings, days: DayLog[]) {
  const list = Array.from({ length: weekday(day) + 1 }, (_, n) => addDays(mondayOf(day), n)).filter((d) => d >= DAY_ZERO);
  const goal = proteinGoal(s.weights.at(-1)?.lb ?? null);
  const planned = list.filter((d) => plannedOn(d, s.perWeek, days)).length;
  const sessions: [number, number] = [days.filter((d) => d.finishedAt && list.includes(d.day)).length, planned];
  const protein: [number, number] = [list.reduce((n, d) => n + Math.min(goal, proofOn(s, d).protein), 0), goal * list.length];
  const nights: [number, number] = [list.filter((d) => proofOn(s, d).sleep).length, list.length];
  const parts = [sessions, protein, nights].filter(([, of]) => of > 0).map(([a, of]) => Math.min(1, a / of));
  return { sessions, protein, nights, score: parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0 };
}

/** Séances prévues cette semaine et pas faites, avant ce jour : à reprendre une à la fois, jamais deux le même jour. */
export const missedThisWeek = (day: string, perWeek: PerWeek, days: DayLog[]): WorkoutId[] => {
  const done = days.filter((d) => d.finishedAt && mondayOf(d.day) === mondayOf(day)).map((d) => d.workout);
  return Array.from({ length: weekday(day) }, (_, n) => plannedOn(addDays(mondayOf(day), n), perWeek, days)).filter((w): w is WorkoutId => w !== null && !done.includes(w));
};
/** « Jamais deux de suite » : la dernière séance prévue avant ce jour a sauté. */
export const skippedLast = (day: string, perWeek: PerWeek, days: DayLog[]): boolean => {
  for (let n = 1; n <= 4; n++) {
    const d = addDays(day, -n);
    if (d < START) return false;
    if (days.some((x) => x.day === d && x.finishedAt)) return false;
    if (plannedOn(d, perWeek, days)) return true;
  }
  return false;
};
/** Combien de séances d'ici juin 2028, au rythme choisi. */
export const totalPlanned = (perWeek: PerWeek): number => Math.round(((at(END) - at(START)) / 86_400_000 / 7) * perWeek);
/** Livres par semaine : la pente de ses pesées des 6 dernières semaines (l'eau fait bouger le poids de 1 à 3 lb d'un jour à l'autre,
 *  une seule pesée ne veut rien dire). null tant qu'il n'y a pas 3 pesées sur au moins 13 jours. */
export function weightPace(weights: GymSettings["weights"]): number | null {
  const last = weights.at(-1);
  if (!last) return null;
  const list = weights.filter((w) => at(last.on) - at(w.on) <= 42 * 86_400_000).map((w) => ({ x: at(w.on) / 604_800_000, y: w.lb }));
  if (list.length < 3 || (list.at(-1)!.x - list[0].x) * 7 < 13) return null;
  const [mx, my] = [list.reduce((n, p) => n + p.x, 0) / list.length, list.reduce((n, p) => n + p.y, 0) / list.length];
  const den = list.reduce((n, p) => n + (p.x - mx) ** 2, 0);
  return den ? Math.round((list.reduce((n, p) => n + (p.x - mx) * (p.y - my), 0) / den) * 100) / 100 : null;
}

/** Prendre 0,25 à 0,5 % de son poids par semaine : assez pour bâtir du muscle, sans trop de gras (recommandation courante en musculation,
 *  Iraki et coll., 2019). */
export const gainRange = (lb: number): [number, number] => [Math.round(lb * 0.0025 * 100) / 100, Math.round(lb * 0.005 * 100) / 100];
/** Point de départ : dépense de repos (Mifflin-St Jeor) × journée active × 1,7, plus 300 pour bâtir. Une estimation : c'est la balance qui corrige. */
export function calorieTarget(s: GymSettings): number | null {
  const lb = s.weights.at(-1)?.lb;
  if (!lb || !s.profile) return null;
  const rest = 10 * (lb / 2.2046) + 6.25 * s.profile.cm - 5 * s.profile.age + 5;
  return Math.round((rest * 1.7 + 300 + s.extra) / 100) * 100;
}
export interface Review {
  /** Pas encore pesé cette semaine (elle commence le lundi). */
  weighDue: boolean;
  /** Pesées encore à faire avant de pouvoir juger. */
  missing: number;
  pace: number | null;
  range: [number, number] | null;
  kcal: number | null;
  verdict: "attends" | "trop-peu" | "bon" | "trop-vite";
  text: string;
  /** Calories à ajouter ou enlever par jour ; 0 = ne change rien. */
  change: number;
}
/** Son bilan : une seule décision à la fois, d'après la pente de son poids. Jamais plus d'un changement par deux semaines. */
export function review(day: string, s: GymSettings): Review {
  const last = s.weights.at(-1);
  const weighDue = !last || last.on < mondayOf(day);
  const pace = weightPace(s.weights);
  const range = last ? gainRange(last.lb) : null;
  const kcal = calorieTarget(s);
  const missing = Math.max(0, 3 - s.weights.length);
  const base = { weighDue, missing, pace, range, kcal };
  if (pace === null || !range) return { ...base, verdict: "attends", change: 0, text: missing ? `Encore ${missing} pesée${missing > 1 ? "s" : ""}, une par semaine, et je peux ajuster ta nourriture.` : "Encore une semaine de pesées, et je peux ajuster ta nourriture." };
  const wait = s.changedOn !== null && at(day) - at(s.changedOn) < 14 * 86_400_000;
  if (pace < range[0]) return { ...base, verdict: "trop-peu", change: wait ? 0 : 200, text: wait ? "Tu viens d'ajuster ta nourriture. Laisse deux semaines à ton corps avant de changer encore." : "Tu ne prends pas assez. Ajoute environ 200 calories par jour : un verre de lait et une banane au beurre d'arachide." };
  if (pace > range[1] * 1.5) return { ...base, verdict: "trop-vite", change: wait ? 0 : -200, text: wait ? "Tu viens d'ajuster ta nourriture. Laisse deux semaines à ton corps." : "Ça monte un peu vite. Enlève environ 200 calories par jour, surtout les boissons sucrées et les collations du soir." };
  return { ...base, verdict: "bon", change: 0, text: "Bon rythme. Ne change rien." };
}

/** Une ligne par série, pour garder ses données ailleurs. */
export function toCsv(days: DayLog[]): string {
  const cell = (v: unknown) => {
    const t = String(v ?? "");
    // Une cellule qui commence par = + - @ s'exécuterait dans un tableur.
    const safe = /^[=+\-@]/.test(t) ? `'${t}` : t;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = days.flatMap((d) => (Object.keys(d.ex) as ExerciseId[]).flatMap((id) => d.ex[id]!.sets.map((s, n) => (s.done ? [d.day, WORKOUTS[d.workout].name, exerciseOf(id).name, n + 1, s.lb, LOAD_LABEL[exerciseOf(id).load] || "poids du corps", s.reps, s.rir, d.ex[id]!.tech, d.ex[id]!.pain ? "oui" : "non", d.ex[id]!.note] : null)).filter((r) => r !== null)));
  return [["date", "seance", "exercice", "serie", "charge", "unite", "repetitions_ou_secondes", "encore_possible", "technique", "douleur", "note"], ...rows].map((r) => r!.map(cell).join(",")).join("\n");
}

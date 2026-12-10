/** L'avant-après, l'arme n°1 du contenu et des pubs (JP, 10 déc. 2026) : chaque fille filmée sur le ball mastery,
 *  même geste, même angle, même cadrage, au début puis à la fin d'un cycle de 10 semaines. Format SANS VISAGE par
 *  défaut : les pieds et le ballon, côte à côte (8 filles sur 265 ont l'autorisation photo ; un avant-après de pieds
 *  n'en a pas besoin s'il n'y a ni visage, ni nom, ni numéro). Règles pures, testées. */

export const CYCLE_KEY = "cycle_avant_apres";

/** Une prise de l'avant-après (stratégie, section 2) : une semaine où Will filme chaque fille au même geste. */
export interface CaptureWindow {
  id: string;
  label: string;
  from: string;
  to: string;
  /** La semaine du programme que la prise représente (0 = l'avant). */
  week: number;
}

export interface CycleSettings {
  /** Lundi de la semaine 0 (le « avant »). */
  start: string;
  /** Durée visée en interne, en semaines de pratique (la promesse publique est de 20 semaines). */
  weeks: number;
  /** Les semaines de prise, datées (les Fêtes et la relâche ne comptent pas comme des semaines de pratique). */
  captures: CaptureWindow[];
  /** Les 3 gestes signature, toujours les mêmes toute l'année (JP les tranche ; vide = à choisir). */
  gestures: string[];
}

/** Le calendrier des prises de la saison 2026-2027 (stratégie, section 2). */
export const DEFAULT_CAPTURES: CaptureWindow[] = [
  { id: "s0", label: "Semaine 0", from: "2026-12-14", to: "2026-12-19", week: 0 },
  { id: "s0-janvier", label: "Semaine 0 des filles absentes en décembre", from: "2027-01-04", to: "2027-01-09", week: 0 },
  { id: "s10", label: "Semaine 10", from: "2027-03-15", to: "2027-03-20", week: 10 },
  { id: "fin", label: "Fin de saison (semaine 15)", from: "2027-04-12", to: "2027-04-18", week: 15 }
];

/** Two Cones Vertical par défaut ; le 2e proposé par la stratégie ; le 3e (le geste « wow ») est choisi par JP. */
export const DEFAULT_GESTURES = ["Two Cones Vertical", "Semelle intérieur-extérieur", ""];

/** Semaine 0 le lundi 14 déc. 2026 (semaine test de Will). */
export const DEFAULT_CYCLE: CycleSettings = { start: "2026-12-14", weeks: 10, captures: DEFAULT_CAPTURES, gestures: DEFAULT_GESTURES };

/** Écart minimum entre l'avant et l'après pour un montage qui montre un vrai progrès. */
export const MIN_WEEKS_APART = 4;

/** Le compte de touches propres en 30 secondes : un vrai chiffre, entre 0 et 300. */
export const MAX_TOUCHES = 300;
export function parseTouches(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= MAX_TOUCHES ? n : null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);

function normalizeCaptures(raw: unknown): CaptureWindow[] {
  if (!Array.isArray(raw)) return DEFAULT_CAPTURES;
  const list = raw
    .map((c) => c as Record<string, unknown>)
    .filter((c) => c && typeof c.from === "string" && ISO.test(c.from) && typeof c.to === "string" && ISO.test(c.to) && c.from <= c.to && Number.isInteger(Number(c.week)))
    .map((c, i) => ({ id: typeof c.id === "string" && c.id ? c.id : `prise-${i + 1}`, label: typeof c.label === "string" && c.label.trim() ? c.label.trim().slice(0, 80) : `Semaine ${Number(c.week)}`, from: String(c.from), to: String(c.to), week: Number(c.week) }));
  return list.length ? list.sort((a, b) => a.from.localeCompare(b.from)) : DEFAULT_CAPTURES;
}

function normalizeGestures(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw.map((g) => (typeof g === "string" ? g.trim().slice(0, 80) : "")) : DEFAULT_GESTURES;
  return [0, 1, 2].map((i) => list[i] ?? "");
}

export function normalizeCycle(raw: unknown): CycleSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const start = typeof r.start === "string" && ISO.test(r.start) ? r.start : DEFAULT_CYCLE.start;
  const w = Number(r.weeks);
  const weeks = Number.isInteger(w) && w >= 4 && w <= 20 ? w : DEFAULT_CYCLE.weeks;
  return { start, weeks, captures: normalizeCaptures(r.captures), gestures: normalizeGestures(r.gestures) };
}

/** La prise en cours un jour donné, s'il y en a une. */
export const captureFor = (cycle: CycleSettings, day: string | null | undefined): CaptureWindow | null =>
  day && ISO.test(day.slice(0, 10)) ? (cycle.captures.find((c) => day.slice(0, 10) >= c.from && day.slice(0, 10) <= c.to) ?? null) : null;

/** La prochaine prise (ou celle en cours). */
export const nextCapture = (cycle: CycleSettings, day: string): CaptureWindow | null => cycle.captures.find((c) => c.to >= day.slice(0, 10)) ?? null;

/** La semaine du programme d'une vidéo : celle de la prise où elle a été filmée (0 = l'avant), sinon null. */
export function cycleWeek(cycle: CycleSettings, day: string | null | undefined): number | null {
  return captureFor(cycle, day)?.week ?? null;
}

export type CycleMoment = "avant" | "pendant" | "apres" | "hors";

export function cycleMoment(cycle: CycleSettings, day: string): CycleMoment {
  const c = captureFor(cycle, day);
  if (c) return c.week === 0 ? "avant" : "apres";
  const first = cycle.captures[0];
  return !first || day.slice(0, 10) < first.from ? "hors" : "pendant";
}

/** Les gestes signature, en mots (« Two Cones Vertical, Semelle intérieur-extérieur et un 3e geste à choisir »). */
export function gesturesText(cycle: CycleSettings): string {
  const named = cycle.gestures.filter(Boolean);
  const missing = cycle.gestures.length - named.length;
  const parts = [...named, ...(missing ? [missing > 1 ? `${missing} gestes à choisir par JP` : "un 3e geste à choisir par JP"] : [])];
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} et ${parts.at(-1)}` : (parts[0] ?? "");
}

/** Ce que la personne caméra lit en haut de ses demandes de vidéos. */
export function cycleLabel(cycle: CycleSettings, day: string): string {
  const c = captureFor(cycle, day);
  if (c) {
    const what = c.week === 0 ? "l'AVANT" : "l'APRÈS";
    return `${c.label}, du ${frRange(c.from, c.to)} : on filme ${what} de chaque fille. Des pieds aux genoux, même endroit, même angle, 30 secondes chrono, et on compte ses touches propres. Gestes : ${gesturesText(cycle)}.`;
  }
  const n = nextCapture(cycle, day);
  if (!n) return "Les prises de l'avant-après de la saison sont finies.";
  return `Prochaine prise de l'avant-après : ${n.label}, du ${frRange(n.from, n.to)} ; d'ici là, une capsule par fille quand c'est demandé.`;
}

const FR_MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."];
export function frDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${FR_MONTHS[m - 1]} ${y}`;
}

/** « 14 au 19 déc. », « 28 févr. au 3 mars ». */
export function frRange(from: string, to: string): string {
  const [, m1, d1] = from.split("-").map(Number);
  const [, m2, d2] = to.split("-").map(Number);
  return m1 === m2 ? `${d1} au ${d2} ${FR_MONTHS[m2 - 1]}` : `${d1} ${FR_MONTHS[m1 - 1]} au ${d2} ${FR_MONTHS[m2 - 1]}`;
}

export interface BAVideo {
  id: string;
  filmedOn: string | null;
  createdAt: string;
  title: string | null;
  gesture: string | null;
  /** Semaine du programme de la prise (0, 10, 15), si la vidéo a été filmée pendant une prise. */
  cycleWeek?: number | null;
  /** Touches propres comptées en 30 secondes. */
  touches?: number | null;
}

const dayOf = (v: BAVideo) => (v.filmedOn ?? v.createdAt).slice(0, 10);
const gestureKey = (s: string | null) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export interface MontagePair {
  before: BAVideo;
  after: BAVideo;
  weeksApart: number;
  /** Même geste nommé des deux côtés (sinon le montage reste possible, à vérifier à l'œil). */
  sameGesture: boolean;
}

/** L'avant (la plus ancienne vidéo) et l'après (la plus récente, au moins `MIN_WEEKS_APART` semaines plus tard).
 *  Quand un geste est nommé, on cherche d'abord une paire du même geste. */
export function pairForMontage(videos: BAVideo[], minWeeks = MIN_WEEKS_APART): MontagePair | null {
  const sorted = [...videos].sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt.localeCompare(b.createdAt));
  // Les deux vidéos sont des prises datées : l'écart est en semaines de programme (les Fêtes et la relâche ne comptent
  // pas) ; sinon en semaines du calendrier.
  const weeks = (a: BAVideo, b: BAVideo) =>
    typeof a.cycleWeek === "number" && typeof b.cycleWeek === "number" && b.cycleWeek > a.cycleWeek
      ? b.cycleWeek - a.cycleWeek
      : Math.floor((dayMs(dayOf(b)) - dayMs(dayOf(a))) / (7 * 86_400_000));
  let best: MontagePair | null = null;
  // Toutes les paires (une fille a peu de vidéos) : le même geste d'abord, puis le plus grand écart.
  sorted.forEach((before, i) => {
    for (const after of sorted.slice(i + 1)) {
      const w = weeks(before, after);
      if (w < minWeeks) continue;
      const same = !!before.gesture && gestureKey(before.gesture) === gestureKey(after.gesture);
      if (!best || (same && !best.sameGesture) || (same === best.sameGesture && w > best.weeksApart)) best = { before, after, weeksApart: w, sameGesture: same };
    }
  });
  return best;
}

/* ── Le montage vertical (9:16) : l'avant en haut, l'après en bas ───────────────────────────────────────── */

export const MONTAGE = { width: 1080, height: 1920, seconds: 12 } as const;

/** Le cadrage : on ne garde que le bas de l'image (les pieds et le ballon). `keep` = part du bas gardée (0,3 à 1). */
export function cropRect(src: { w: number; h: number }, keep: number, box: { w: number; h: number }): { sx: number; sy: number; sw: number; sh: number } {
  const k = Math.min(1, Math.max(0.3, keep));
  let sh = src.h * k;
  let sw = (sh * box.w) / box.h;
  if (sw > src.w) {
    sw = src.w;
    sh = (sw * box.h) / box.w;
  }
  return { sx: (src.w - sw) / 2, sy: src.h - sh, sw, sh };
}

/* ── Le script de l'avant-après (famille « avant-après » du scénariste et angle pub) ───────────────────── */

export const BA_HOOKS = [
  "Même fille. Même geste. {w} semaines plus tard.",
  "Regarde ses pieds à la semaine 0… puis à la semaine {w}.",
  "Ce que {w} semaines de ball mastery changent chez une fille de 8 à 14 ans.",
  "Avant / après : aucun filtre, juste {w} semaines de travail.",
  "Elle n'osait pas toucher le ballon. {w} semaines plus tard :",
  "Le même exercice, filmé du même endroit, à {w} semaines d'écart.",
  "Ta fille peut faire ça dans {w} semaines.",
  "Pourquoi on filme chaque fille au début et à la fin : regarde."
];

/** Angle de pub (Hormozi : preuve > promesse) : l'avant-après est la preuve, l'appel est l'essai gratuit. */
export const BA_AD_ANGLE =
  "Preuve avant promesse : la même fille, le même geste, filmée à la semaine 0 et à la semaine {w}. Le parent voit le résultat avant de lire l'offre ; l'appel est l'essai gratuit.";

export function hookFor(i: number, weeksApart: number): string {
  return BA_HOOKS[((i % BA_HOOKS.length) + BA_HOOKS.length) % BA_HOOKS.length].replace("{w}", String(weeksApart));
}

/** Le texte du reel : jamais de prénom, de nom, de numéro ni d'école ; le nombre de semaines vient des vraies dates. */
/** « 18 touches en 30 secondes, puis 31 » : le vrai chiffre, seulement si les deux prises ont été comptées. */
export function touchesLine(before: number | null | undefined, after: number | null | undefined): string | null {
  return typeof before === "number" && typeof after === "number" ? `${before} touches en 30 secondes, puis ${after}.` : null;
}

export function beforeAfterScript(input: { weeksApart: number; gesture: string | null; seed: number; touchesBefore?: number | null; touchesAfter?: number | null }): { title: string; hook: string; body: string; caption: string; angle: string } {
  const w = input.weeksApart;
  const touches = touchesLine(input.touchesBefore, input.touchesAfter);
  const hook = hookFor(input.seed, w);
  const g = input.gesture?.trim();
  const body = [
    "0 à 2 s : le crochet en gros texte.",
    `2 à 6 s : AVANT (semaine 0) en haut${g ? `, ${g}` : ""}.`,
    `6 à 10 s : APRÈS (semaine ${w}) en bas, même geste, même cadrage.`,
    ...(touches ? [`Sur l'image : le compte des touches (${touches})`] : []),
    "10 à 12 s : « Réserve l'essai gratuit de ta fille : lien dans la bio. »"
  ].join("\n");
  const caption = [
    hook,
    "",
    `Même exercice, même angle, ${w} semaines d'écart${g ? ` (${g})` : ""}. Chez nous, chaque pratique commence par le ball mastery, ballon au pied.`,
    ...(touches ? [touches] : []),
    "Pour les parents de filles de 8 à 14 ans dans les Laurentides.",
    "",
    "Réserve l'essai gratuit de ta fille : lien dans la bio.",
    "",
    "#soccerfeminin #soccerfilles #laurentides #ballmastery #avantapres"
  ].join("\n");
  return { title: `Avant-après : ${w} semaines${g ? ` · ${g}` : ""}`, hook, body, caption, angle: BA_AD_ANGLE.replace("{w}", String(w)) };
}

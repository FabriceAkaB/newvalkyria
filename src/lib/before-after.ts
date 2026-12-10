/** L'avant-après, l'arme n°1 du contenu et des pubs (JP, 10 déc. 2026) : chaque fille filmée sur le ball mastery,
 *  même geste, même angle, même cadrage, au début puis à la fin d'un cycle de 10 semaines. Format SANS VISAGE par
 *  défaut : les pieds et le ballon, côte à côte (8 filles sur 265 ont l'autorisation photo ; un avant-après de pieds
 *  n'en a pas besoin s'il n'y a ni visage, ni nom, ni numéro). Règles pures, testées. */

export const CYCLE_KEY = "cycle_avant_apres";

export interface CycleSettings {
  /** Lundi de la semaine 0 (le « avant »). */
  start: string;
  /** Durée du cycle en semaines : la semaine `weeks` est le « après ». */
  weeks: number;
}

/** Semaine test de Will dès le lundi 14 déc. 2026 = semaine 0 ; JP peut changer la date (ex. retour du 5 janv.). */
export const DEFAULT_CYCLE: CycleSettings = { start: "2026-12-14", weeks: 10 };

/** Écart minimum entre l'avant et l'après pour un montage qui montre un vrai progrès. */
export const MIN_WEEKS_APART = 4;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);

export function normalizeCycle(raw: unknown): CycleSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const start = typeof r.start === "string" && ISO.test(r.start) ? r.start : DEFAULT_CYCLE.start;
  const w = Number(r.weeks);
  const weeks = Number.isInteger(w) && w >= 4 && w <= 20 ? w : DEFAULT_CYCLE.weeks;
  return { start, weeks };
}

/** La semaine du cycle d'un jour (0 = l'avant). Null avant le début du cycle. */
export function cycleWeek(cycle: CycleSettings, day: string | null | undefined): number | null {
  if (!day || !ISO.test(day.slice(0, 10))) return null;
  const diff = Math.floor((dayMs(day) - dayMs(cycle.start)) / (7 * 86_400_000));
  return diff < 0 ? null : diff;
}

export type CycleMoment = "avant" | "pendant" | "apres" | "hors";

export function cycleMoment(cycle: CycleSettings, day: string): CycleMoment {
  const w = cycleWeek(cycle, day);
  if (w === null) return "hors";
  if (w === 0) return "avant";
  if (w >= cycle.weeks) return "apres";
  return "pendant";
}

/** « Semaine 0 sur 10 : on filme l'AVANT » : ce que la personne caméra lit en haut de ses demandes de vidéos. */
export function cycleLabel(cycle: CycleSettings, day: string): string {
  const w = cycleWeek(cycle, day);
  if (w === null) return `Le cycle de ${cycle.weeks} semaines commence le ${frDay(cycle.start)}.`;
  const m = cycleMoment(cycle, day);
  if (m === "avant") return `Semaine 0 sur ${cycle.weeks} : on filme l'AVANT de chaque fille (pieds et ballon, même geste, même angle).`;
  if (m === "apres") return `Semaine ${w} sur ${cycle.weeks} : on filme l'APRÈS de chaque fille, exactement comme à la semaine 0.`;
  return `Semaine ${w} sur ${cycle.weeks} du cycle : filmer une capsule par fille, même geste et même cadrage qu'à la semaine 0.`;
}

const FR_MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."];
export function frDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${FR_MONTHS[m - 1]} ${y}`;
}

export interface BAVideo {
  id: string;
  filmedOn: string | null;
  createdAt: string;
  title: string | null;
  gesture: string | null;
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
  const weeks = (a: BAVideo, b: BAVideo) => Math.floor((dayMs(dayOf(b)) - dayMs(dayOf(a))) / (7 * 86_400_000));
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
export function beforeAfterScript(input: { weeksApart: number; gesture: string | null; seed: number }): { title: string; hook: string; body: string; caption: string; angle: string } {
  const w = input.weeksApart;
  const hook = hookFor(input.seed, w);
  const g = input.gesture?.trim();
  const body = [
    "0 à 2 s : le crochet en gros texte.",
    `2 à 6 s : AVANT (semaine 0) en haut${g ? `, ${g}` : ""}.`,
    `6 à 10 s : APRÈS (semaine ${w}) en bas, même geste, même cadrage.`,
    "10 à 12 s : « Réserve l'essai gratuit de ta fille : lien dans la bio. »"
  ].join("\n");
  const caption = [
    hook,
    "",
    `Même exercice, même angle, ${w} semaines d'écart${g ? ` (${g})` : ""}. Chez nous, chaque pratique commence par le ball mastery, ballon au pied.`,
    "Pour les parents de filles de 8 à 14 ans dans les Laurentides.",
    "",
    "Réserve l'essai gratuit de ta fille : lien dans la bio.",
    "",
    "#soccerfeminin #soccerfilles #laurentides #ballmastery #avantapres"
  ].join("\n");
  return { title: `Avant-après : ${w} semaines${g ? ` · ${g}` : ""}`, hook, body, caption, angle: BA_AD_ANGLE.replace("{w}", String(w)) };
}

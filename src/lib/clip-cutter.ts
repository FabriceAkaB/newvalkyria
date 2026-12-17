/** Extraits des vidéos 360 (JP, 16 déc. 2026) : la vidéo de groupe (export « à plat » d'Insta360 Studio ou de l'app)
 *  reste sur l'appareil ; on y coupe, pour chaque fille, un extrait recadré sur elle, et seul l'extrait monte dans sa
 *  fiche vidéo (`player_progress_videos`, compartiment privé). Aucune reconnaissance faciale ni biométrique : c'est
 *  l'éducateur qui choisit la fille dans la liste et la suit du doigt (Loi 25). Règles pures. */

export const CLIP = {
  /** Un extrait : 3 à 45 secondes (un geste, une série de touches). */
  minSeconds: 3,
  maxSeconds: 45,
  fps: 30
} as const;

export const CLIP_FORMATS = {
  vertical: { key: "vertical", label: "Vertical 9:16 (dossier, téléphone)", width: 720, height: 1280, bitrate: 3_000_000 },
  horizontal: { key: "horizontal", label: "Horizontal 16:9", width: 1280, height: 720, bitrate: 3_000_000 }
} as const;
export type ClipFormat = keyof typeof CLIP_FORMATS;
export const isClipFormat = (v: unknown): v is ClipFormat => v === "vertical" || v === "horizontal";

export interface Point { x: number; y: number }
export interface Rect { sx: number; sy: number; sw: number; sh: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Le cadre gardé autour de la fille : centré sur `center` (0 à 1 dans l'image), de la hauteur `size` (part de la
 *  hauteur de la source, 0,15 à 1), à la forme de la sortie, et jamais hors de l'image. */
export function followRect(src: { w: number; h: number }, center: Point, size: number, box: { w: number; h: number }): Rect {
  const ratio = box.w / box.h;
  let sh = src.h * clamp(size, 0.15, 1);
  let sw = sh * ratio;
  if (sw > src.w) {
    sw = src.w;
    sh = sw / ratio;
  }
  const sx = clamp(center.x * src.w - sw / 2, 0, src.w - sw);
  const sy = clamp(center.y * src.h - sh / 2, 0, src.h - sh);
  return { sx, sy, sw, sh };
}

/** Le cadre suit le doigt en douceur (pas de saccades) : chaque image, il fait `alpha` du chemin vers la cible. */
export function smoothToward(current: Point, target: Point, alpha = 0.18): Point {
  const a = clamp(alpha, 0, 1);
  return { x: current.x + (target.x - current.x) * a, y: current.y + (target.y - current.y) * a };
}

/** Le point touché sur l'écran, ramené dans l'image de la vidéo (la vidéo est affichée entière, avec des bandes). */
export function pointInVideo(click: { x: number; y: number }, view: { w: number; h: number }, video: { w: number; h: number }): Point | null {
  if (!view.w || !view.h || !video.w || !video.h) return null;
  const scale = Math.min(view.w / video.w, view.h / video.h);
  const dw = video.w * scale;
  const dh = video.h * scale;
  const ox = (view.w - dw) / 2;
  const oy = (view.h - dh) / 2;
  const x = (click.x - ox) / dw;
  const y = (click.y - oy) / dh;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

/** Début et fin d'un extrait : vérifiés, sinon la raison en mots simples. */
export function clipRange(start: number | null, end: number | null, duration: number): { start: number; end: number } | { error: string } {
  if (start === null || end === null) return { error: "Choisis le début et la fin de l'extrait." };
  const s = clamp(start, 0, duration || start);
  const e = clamp(end, 0, duration || end);
  if (e <= s) return { error: "La fin doit venir après le début." };
  if (e - s < CLIP.minSeconds) return { error: `Un extrait dure au moins ${CLIP.minSeconds} secondes.` };
  if (e - s > CLIP.maxSeconds) return { error: `Un extrait dure au plus ${CLIP.maxSeconds} secondes : coupe-le en deux.` };
  return { start: s, end: e };
}

/** « 1:05 », « 12:34 », « 1:02:03 ». */
export function fmtTime(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** La note gardée avec l'extrait : d'où il vient, pour le retrouver dans la vidéo d'origine. */
export function clipNote(sourceName: string, start: number, end: number): string {
  const name = sourceName.replace(/[\r\n]+/g, " ").trim().slice(0, 120) || "vidéo de groupe";
  return `Extrait de « ${name} », de ${fmtTime(start)} à ${fmtTime(end)} (vidéo 360 coupée dans le site, fille choisie à la main).`;
}

/** Les fichiers 360 bruts (.insv, .lrv) ne se lisent pas dans un navigateur : on les exporte d'abord à plat. */
export function sourceProblem(fileName: string, type: string): string | null {
  if (/\.(insv|insp|lrv)$/i.test(fileName)) return "C'est le fichier 360 brut d'Insta360 : exporte-le d'abord « à plat » (MP4) dans Insta360 Studio ou l'app, puis ouvre l'export ici.";
  if (type && !/^video\//i.test(type)) return "Ce fichier n'est pas une vidéo.";
  return null;
}

/** Le jour filmé deviné d'après le fichier (date de modification), sinon aujourd'hui ; jamais dans le futur. */
export function guessFilmedOn(lastModified: number | null | undefined, today: string): string {
  if (!lastModified || !Number.isFinite(lastModified)) return today;
  const d = new Date(lastModified).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today ? d : today;
}

/* ── Combien ça pèse (plan de stockage) ─────────────────────────────────────────────────────────────────── */

/** Supabase Pro : 100 Go de stockage compris, puis environ 0,021 $ US par Go et par mois. */
export const SUPABASE_PRO = { includedGb: 100, usdPerGbMonth: 0.021 } as const;

/** Le poids d'un extrait en Mo (débit × durée). */
export const clipMb = (seconds: number, bitrate: number = CLIP_FORMATS.vertical.bitrate) => (seconds * bitrate) / 8 / 1e6;

/** Le poids d'une saison d'extraits et ce que ça coûte de plus que le forfait (en $ US par mois, à la fin). */
export function seasonStorage(input: { girls: number; clipsPerWeek: number; seconds: number; weeks: number; alreadyGb?: number; bitrate?: number }): { gb: number; totalGb: number; extraUsdPerMonth: number } {
  const gb = (input.girls * input.clipsPerWeek * input.weeks * clipMb(input.seconds, input.bitrate)) / 1000;
  const totalGb = gb + (input.alreadyGb ?? 0);
  const extra = Math.max(0, totalGb - SUPABASE_PRO.includedGb) * SUPABASE_PRO.usdPerGbMonth;
  return { gb: Math.round(gb * 10) / 10, totalGb: Math.round(totalGb * 10) / 10, extraUsdPerMonth: Math.round(extra * 100) / 100 };
}

/** Causerie de groupe enregistrée sur la borne (JP, 29 nov. 2026) : règles pures, sans base ni réseau.
 *  - « Qui a dit quoi » : l'éducateur touche le prénom de la fille qui parle (« Qui parle ? ») ; chaque morceau de
 *    texte (reconnaissance vocale en direct, ou transcription de l'audio) est donné à la dernière fille touchée.
 *  - Le rapport : idées des filles, ce qu'elles aimeraient améliorer et pourquoi, décisions et suites à donner.
 *    Avec Claude quand la clé existe ; sinon un rapport simple tiré des phrases elles-mêmes.
 *  - Loi 25 : prénom + initiale seulement, jamais un nom de famille dans le rapport. */

export const EDUCATOR_ID = "educateur";
export const EDUCATOR_NAME = "Éducateur";
export const UNKNOWN_SPEAKER = "Une fille";
export const GROUP_SPEAKER = "Le groupe";
/** Morceaux d'audio : un toutes les 5 secondes (petits, pour que l'envoi reprenne vite si le réseau coupe). */
export const CHUNK_MS = 5000;
/** Le texte qui commence jusqu'à 1,5 s avant qu'on touche le prénom est encore à elle (on touche en l'entendant). */
export const MARK_TOLERANCE_MS = 1500;
export const MAX_CHUNK_BYTES = 3_500_000;

export interface Segment {
  /** Millisecondes depuis le début de la causerie. */
  t: number;
  text: string;
}
export interface SpeakerMark {
  t: number;
  id: string;
}
export interface Participant {
  id: string;
  name: string;
}
export interface Line {
  who: string;
  /** Inscription de la fille, « educateur », ou null quand personne n'a été touché. */
  id: string | null;
  text: string;
}

export interface TalkIdea {
  who: string;
  idea: string;
}
export interface TalkImprovement {
  what: string;
  why: string;
  who: string[];
}
export interface TalkDecision {
  decision: string;
  followUp: string;
}
export interface TalkReport {
  summary: string;
  ideas: TalkIdea[];
  improvements: TalkImprovement[];
  decisions: TalkDecision[];
}

export type ReportStatus = "envoi" | "en_attente" | "pret" | "sans_texte" | "erreur";

export const STATUS_LABEL: Record<ReportStatus, string> = {
  envoi: "Envoi de la tablette en cours",
  en_attente: "Rapport en préparation",
  pret: "Rapport prêt",
  sans_texte: "En attente de la transcription",
  erreur: "Rapport à refaire"
};

/** « JANIE » → « Janie », « lina-rose » → « Lina-Rose ». */
export const niceFirst = (s: string) => s.trim().toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());

/** Prénom + initiale : « Léa M. ». */
export function shortName(first: string | null | undefined, last: string | null | undefined): string {
  const f = niceFirst(String(first ?? ""));
  const l = String(last ?? "").trim().charAt(0).toUpperCase();
  return [f, l ? `${l}.` : ""].filter(Boolean).join(" ") || UNKNOWN_SPEAKER;
}

const clean = (s: unknown, max = 600) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Segments et marques reçus de la tablette : nettoyés, triés, bornés. */
export function sanitizeSegments(raw: unknown): Segment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s: any) => ({ t: Math.max(0, Math.round(Number(s?.t) || 0)), text: clean(s?.text, 2000) }))
    .filter((s) => s.text)
    .sort((a, b) => a.t - b.t)
    .slice(0, 3000);
}
export function sanitizeMarks(raw: unknown, allowed: Set<string>): SpeakerMark[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m: any) => ({ t: Math.max(0, Math.round(Number(m?.t) || 0)), id: String(m?.id ?? "") }))
    .filter((m) => m.id === EDUCATOR_ID || allowed.has(m.id))
    .sort((a, b) => a.t - b.t)
    .slice(0, 3000);
}

/** Deux phrases dictées l'une après l'autre : un point entre les deux, majuscule au début. */
export function joinSentences(prev: string, add: string): string {
  const p = prev.trimEnd();
  const a = add.trim();
  if (!p) return a;
  if (!a) return p;
  return `${p}${/[.!?…]$/.test(p) ? "" : "."} ${a.charAt(0).toUpperCase()}${a.slice(1)}`;
}

/** Qui a dit quoi : chaque morceau va à la dernière personne touchée (avec la tolérance), les morceaux qui se suivent
 *  de la même personne sont réunis. */
export function attribute(segments: Segment[], marks: SpeakerMark[], names: Map<string, string>): Line[] {
  const sorted = [...marks].sort((a, b) => a.t - b.t);
  const lines: Line[] = [];
  for (const s of [...segments].sort((a, b) => a.t - b.t)) {
    let id: string | null = null;
    for (const m of sorted) {
      if (m.t <= s.t + MARK_TOLERANCE_MS) id = m.id;
      else break;
    }
    const who = id === EDUCATOR_ID ? EDUCATOR_NAME : id ? names.get(id) ?? UNKNOWN_SPEAKER : UNKNOWN_SPEAKER;
    const last = lines[lines.length - 1];
    if (last && last.id === id) last.text = joinSentences(last.text, s.text);
    else lines.push({ who, id, text: s.text });
  }
  return lines;
}

export const transcriptText = (lines: Line[]) => lines.map((l) => `${l.who} : ${l.text}`).join("\n");

/** Retire tout nom de famille d'un texte : « Léa Martin » → « Léa M. » (noms connus de la causerie). */
export function stripLastNames(text: string, people: { first: string; last: string }[]): string {
  let out = text;
  for (const p of people) {
    const first = p.first.trim();
    const last = p.last.trim();
    if (!last || last.length < 2) continue;
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(${esc(first)})\\s+${esc(last)}\\b`, "giu"), (_m, f: string) => `${niceFirst(f)} ${last.charAt(0).toUpperCase()}.`);
    out = out.replace(new RegExp(`\\b${esc(last)}\\b`, "giu"), `${last.charAt(0).toUpperCase()}.`);
  }
  return out;
}

const WISH = /(j'aimerais|j’aimerais|on pourrait|on devrait|je voudrais|j'voudrais|plus de|moins de|ça me dérange|ca me derange|j'aime pas|j'ai pas aimé|améliorer|changer|faudrait|il faudrait|trop|pas assez)/i;
const WHY = /\b(parce que|parce qu'|car|vu que|pour que|pour qu')\s*(.*)$/i;

/** Rapport simple sans Claude : chaque phrase des filles devient une idée, celles qui demandent un changement vont dans
 *  « à améliorer » (le « parce que » donne le pourquoi) et devient une suite proposée que JP retient ou non. */
export function simpleReport(lines: Line[]): TalkReport {
  const girls = lines.filter((l) => l.id !== EDUCATOR_ID && l.text.length > 2);
  const ideas: TalkIdea[] = girls.map((l) => ({ who: l.who, idea: l.text.slice(0, 400) }));
  const improvements: TalkImprovement[] = [];
  for (const l of girls) {
    for (const sentence of l.text.split(/(?<=[.!?])\s+/)) {
      if (!WISH.test(sentence)) continue;
      const why = sentence.match(WHY);
      improvements.push({ what: (why ? sentence.slice(0, why.index).trim() : sentence).replace(/[,;]\s*$/, "").slice(0, 300) || sentence.slice(0, 300), why: why ? why[2].trim().slice(0, 300) : "", who: [l.who] });
    }
  }
  const speakers = new Set(girls.map((l) => l.who).filter((w) => w !== UNKNOWN_SPEAKER));
  const summary = girls.length
    ? `${speakers.size ? `${speakers.size} fille${speakers.size > 1 ? "s ont" : " a"} parlé` : "Les filles ont parlé"} : ${ideas.length} idée${ideas.length > 1 ? "s" : ""}, ${improvements.length} demande${improvements.length > 1 ? "s" : ""} de changement. Rapport simple (sans l'assistant) : relis le texte et retiens les suites utiles.`
    : "Aucune parole de fille retrouvée dans le texte.";
  // Sans l'assistant, chaque demande devient une suite proposée : JP la retient (tâche) ou la laisse.
  const decisions: TalkDecision[] = improvements.map((i) => ({ decision: `Demande : ${i.what}`, followUp: "Décider et le dire au groupe à la prochaine causerie" }));
  return { summary, ideas, improvements, decisions };
}

/** Le rapport rendu par Claude, nettoyé : champs bornés, « qui » limité aux filles de la causerie (prénom + initiale). */
export function sanitizeReport(raw: unknown, allowedNames: string[]): TalkReport | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as any;
  const ok = new Map(allowedNames.map((n) => [n.toLowerCase(), n] as const));
  const who = (w: unknown) => {
    const s = clean(w, 60);
    if (!s) return GROUP_SPEAKER;
    const hit = ok.get(s.toLowerCase());
    if (hit) return hit;
    if (/groupe|plusieurs|toutes|tout le monde/i.test(s)) return GROUP_SPEAKER;
    if (/[ée]ducat|coach|entra[iî]neu/i.test(s)) return EDUCATOR_NAME;
    // Un prénom seul de la causerie : on retrouve son initiale.
    const byFirst = allowedNames.filter((n) => n.split(" ")[0].toLowerCase() === s.split(" ")[0].toLowerCase());
    return byFirst.length === 1 ? byFirst[0] : UNKNOWN_SPEAKER;
  };
  const arr = (x: unknown) => (Array.isArray(x) ? x : []);
  const report: TalkReport = {
    summary: clean(r.summary, 800),
    ideas: arr(r.ideas).map((i: any) => ({ who: who(i?.who), idea: clean(i?.idea, 400) })).filter((i) => i.idea).slice(0, 40),
    improvements: arr(r.improvements)
      .map((i: any) => ({ what: clean(i?.what, 300), why: clean(i?.why, 300), who: [...new Set(arr(i?.who).map(who))].slice(0, 12) }))
      .filter((i) => i.what)
      .slice(0, 30),
    decisions: arr(r.decisions).map((d: any) => ({ decision: clean(d?.decision, 300), followUp: clean(d?.followUp, 300) })).filter((d) => d.decision).slice(0, 20)
  };
  if (!report.summary && !report.ideas.length && !report.improvements.length) return null;
  return report;
}

/** Schéma JSON du rapport demandé à Claude. */
export const REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "ideas", "improvements", "decisions"],
  properties: {
    summary: { type: "string" },
    ideas: { type: "array", items: { type: "object", additionalProperties: false, required: ["who", "idea"], properties: { who: { type: "string" }, idea: { type: "string" } } } },
    improvements: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["what", "why", "who"], properties: { what: { type: "string" }, why: { type: "string" }, who: { type: "array", items: { type: "string" } } } }
    },
    decisions: { type: "array", items: { type: "object", additionalProperties: false, required: ["decision", "followUp"], properties: { decision: { type: "string" }, followUp: { type: "string" } } } }
  }
} as const;

/** Les morceaux reçus suffisent-ils ? Ceux qui manquent sont redemandés à la tablette. */
export function missingChunks(expected: number, received: number[]): number[] {
  const have = new Set(received);
  const out: number[] = [];
  for (let i = 0; i < Math.max(0, Math.min(expected, 5000)); i++) if (!have.has(i)) out.push(i);
  return out;
}

export const chunkPath = (talkId: string, seq: number) => `${talkId}/${String(seq).padStart(5, "0")}.part`;
export const seqFromPath = (name: string): number | null => {
  const m = name.match(/^(\d{5})\.part$/);
  return m ? Number(m[1]) : null;
};

/** Un identifiant de la tablette : lettres, chiffres et tirets, 8 à 64 caractères. */
export const validClientId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9-]{8,64}$/.test(s);

export const durationLabel = (seconds: number | null | undefined) => {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
};

/** Ref de la tâche de JP pour une suite retenue. */
export const followUpRef = (talkId: string, index: number) => `causerie:${talkId}:${index}`;
export const TRANSCRIPTION_TASK_REF = "causerie:cle-transcription";

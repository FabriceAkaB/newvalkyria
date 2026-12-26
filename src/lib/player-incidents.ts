/** Fiche de blessure (JP, 18 nov. 2026) : règles pures. L'éducateur décrit ce qui s'est passé, les premiers soins et
 *  si le parent est avisé ; un choc à la tête arrête toujours la joueuse et demande un appel au parent. */

export const INCIDENT_KINDS = [
  { value: "blessure", label: "Blessure" },
  { value: "choc-tete", label: "Choc à la tête" },
  { value: "malaise", label: "Malaise" },
  { value: "autre", label: "Autre" }
] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number]["value"];

export const INCIDENT_STATUS = [
  { value: "ouverte", label: "À appeler" },
  { value: "suivi", label: "En suivi" },
  { value: "fermee", label: "De retour au jeu" }
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUS)[number]["value"];

export const kindLabel = (k: string) => INCIDENT_KINDS.find((x) => x.value === k)?.label ?? "Autre";
export const statusLabel = (s: string) => INCIDENT_STATUS.find((x) => x.value === s)?.label ?? s;

/** Choc à la tête : protocole commotion (Parachute / Soccer Québec), la joueuse ne revient pas au jeu ce jour-là. */
export const HEAD_KNOCK_RULE = "Choc à la tête : elle arrête de jouer pour aujourd'hui, même si elle dit que ça va. Le parent est appelé tout de suite ; pas de retour au jeu sans l'avis d'un professionnel de la santé.";

export interface IncidentInput {
  registrationId: string;
  kind: string;
  bodyPart?: string | null;
  description: string;
  firstAid?: string | null;
  stoppedPlaying?: boolean;
  parentNotified?: boolean;
}

const clean = (v: unknown, max = 1000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Vérifie une fiche avant de l'enregistrer ; renvoie la fiche nettoyée ou le message pour l'éducateur. */
export function checkIncident(body: Record<string, unknown> | null | undefined): { ok: true; value: IncidentInput } | { ok: false; error: string } {
  const registrationId = clean(body?.registrationId, 64);
  if (!registrationId) return { ok: false, error: "Choisis la joueuse." };
  const kind = INCIDENT_KINDS.some((k) => k.value === body?.kind) ? (body!.kind as IncidentKind) : null;
  if (!kind) return { ok: false, error: "Choisis le type : blessure, choc à la tête, malaise ou autre." };
  const description = clean(body?.description, 2000);
  if (!description || description.split(/\s+/).length < 5) return { ok: false, error: "Décris ce qui s'est passé en une phrase (5 mots ou plus) : où, comment, ce qu'elle ressent." };
  return {
    ok: true,
    value: {
      registrationId,
      kind,
      bodyPart: clean(body?.bodyPart, 120),
      description,
      firstAid: clean(body?.firstAid, 1000),
      // Un choc à la tête arrête toujours la joueuse pour la journée.
      stoppedPlaying: kind === "choc-tete" ? true : body?.stoppedPlaying === true,
      parentNotified: body?.parentNotified === true
    }
  };
}

/** Titre de la tâche de JP pour une fiche ouverte. */
export function incidentTaskTitle(i: { kind: string; playerName: string; parentNotified: boolean }): string {
  const what = kindLabel(i.kind).toLowerCase();
  return i.parentNotified ? `Prendre des nouvelles de ${i.playerName} (${what} à la pratique)` : `Appeler la famille de ${i.playerName} (${what} à la pratique, parent pas encore avisé)`;
}

/* ── Nouvelles jusqu'au retour au jeu (JP, 26 déc. 2026) ── */

export const CHECKIN_STATES = [
  { value: "repos", label: "Au repos" },
  { value: "leger", label: "Exercices légers" },
  { value: "sans-contact", label: "Pratique sans contact" },
  { value: "pratique", label: "Pratique complète" }
] as const;
export const CHECKIN_SOURCES = [
  { value: "parent", label: "Son parent" },
  { value: "physio", label: "La physio" },
  { value: "coach", label: "Un coach" }
] as const;

export interface Checkin {
  /** Jour de la nouvelle (AAAA-MM-JJ). */
  on: string;
  source: (typeof CHECKIN_SOURCES)[number]["value"];
  state: (typeof CHECKIN_STATES)[number]["value"];
  /** Douleur de 0 à 10 ; null = pas demandée. */
  pain: number | null;
  /** Rapport de la physio reçu, avec l'accord écrit du parent. */
  report: boolean;
  note: string;
}

export function checkCheckin(raw: unknown, today: string): Checkin | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const source = CHECKIN_SOURCES.find((s) => s.value === r.source)?.value;
  const state = CHECKIN_STATES.find((s) => s.value === r.state)?.value;
  if (!source || !state) return null;
  const pain = typeof r.pain === "number" && Number.isInteger(r.pain) && r.pain >= 0 && r.pain <= 10 ? r.pain : null;
  return { on: typeof r.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.on) ? r.on : today, source, state, pain, report: source === "physio" && r.report === true, note: clean(r.note, 600) ?? "" };
}

const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Quand reprendre des nouvelles : le lendemain, 3 jours après, puis chaque semaine. Plus vite (3 jours) si la douleur
 *  est à 5 ou plus, et aux 2 jours après un choc à la tête. De retour au jeu = plus rien. */
export function nextCheckOn(i: { kind: string; status: string; day: string; checkins: Checkin[] }): string | null {
  if (i.status === "fermee") return null;
  const last = i.checkins.at(-1);
  if (!last) return plus(i.day, 1);
  if (i.kind === "choc-tete") return plus(last.on, 2);
  return plus(last.on, i.checkins.length < 2 || (last.pain ?? 0) >= 5 ? 3 : 7);
}

/** Message prêt à copier pour le parent. */
export function checkMessage(i: { playerName: string; bodyPart: string | null; kind: string }): string {
  const first = i.playerName.trim().split(/\s+/)[0];
  return `Bonjour ! On voulait prendre des nouvelles de ${first}${i.kind === "choc-tete" ? " depuis son choc à la tête" : i.bodyPart ? ` (${i.bodyPart.toLowerCase()})` : ""}. Comment va-t-elle aujourd'hui, et a-t-elle encore mal ? Si elle a vu un professionnel de la santé, dites-nous ce qu'elle peut faire, et on adapte la pratique pour elle. L'équipe New Valkyria`;
}

/** Filles à suivre (hors plateforme) : JP, 6 déc. 2026. Une fiche faite à la main pour une fille qui pourrait venir à
 *  l'essai sans avoir rempli de formulaire (bouche-à-oreille, un parent, Christine), avec le fil des impressions
 *  (« une nouvelle fille de Boréal, 2016 », « Christine va parler à sa maman »).
 *  Fichier PUR (testé) : étapes, nettoyage d'une fiche, tâche de la prochaine étape, liaison au formulaire d'essai,
 *  et ce que la fiche ajoute aux objectifs d'acquisition. Base : trial-prospects-repo.ts (table `trial_prospects`). */

export const PROSPECT_STATUSES = ["a-contacter", "en-discussion", "essai-prevu", "essai-fait", "inscrite", "pas-interessee", "liste-chaude"] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];
export const isProspectStatus = (v: unknown): v is ProspectStatus => typeof v === "string" && (PROSPECT_STATUSES as readonly string[]).includes(v);

export const PROSPECT_STATUS_DEFS: Record<ProspectStatus, { label: string; help: string }> = {
  "a-contacter": { label: "À contacter", help: "Joindre la famille (ou la personne par qui on passe)" },
  "en-discussion": { label: "En discussion", help: "On a parlé à la famille, l'essai n'est pas encore fixé" },
  "essai-prevu": { label: "Essai prévu", help: "La date de l'essai est fixée" },
  "essai-fait": { label: "Essai fait", help: "Le lendemain : le mot de l'éducatrice et l'offre" },
  inscrite: { label: "Inscrite", help: "A payé son inscription" },
  "pas-interessee": { label: "Pas intéressée", help: "Fiche fermée" },
  "liste-chaude": { label: "Liste chaude", help: "Pas prête maintenant : on la garde au chaud" }
};
export const OPEN_PROSPECT_STATUSES: readonly ProspectStatus[] = ["a-contacter", "en-discussion", "essai-prevu", "essai-fait"];
export const isOpenProspect = (p: { status: ProspectStatus }) => OPEN_PROSPECT_STATUSES.includes(p.status);

export const TRIAL_KINDS = ["pratique", "match"] as const;
export type TrialKind = (typeof TRIAL_KINDS)[number];

export interface ProspectNote {
  at: string;
  by: string;
  text: string;
}

export interface TrialProspect {
  id: string;
  firstName: string;
  lastName: string | null;
  birthYear: number | null;
  /** Club ou école d'origine. */
  origin: string | null;
  /** Par qui on passe (ex. « le père d'Olivia »). */
  via: string | null;
  parentName: string | null;
  parentEmail: string | null;
  parentPhone: string | null;
  /** Qui fait le suivi : « JP », « Christine Durand » ou un éducateur. */
  owner: string;
  status: ProspectStatus;
  nextStep: string | null;
  /** AAAA-MM-JJ */
  nextStepOn: string | null;
  trialOn: string | null;
  trialKind: TrialKind | null;
  /** Ex. « Match 2016-2017 AV contre Stanley 3v3, 16 h 30, Terrebonne ». */
  trialDetail: string | null;
  /** Moment où la date d'essai a été fixée (compte comme essai réservé cette semaine-là). */
  trialBookedAt: string | null;
  /** Canal d'acquisition (ACQUISITION_SOURCE_IDS), « bouche_a_oreille » par défaut. */
  source: string | null;
  notes: ProspectNote[];
  /** Inscription d'essai reliée : « registrations:<id> », « boys_trials:<id> »… */
  linkedRef: string | null;
  createdAt: string;
  updatedAt: string;
}

const clean = (v: unknown, max: number): string | null => {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return s || null;
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const cleanDay = (v: unknown): string | null => {
  const s = String(v ?? "").slice(0, 10);
  return DAY.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) ? s : null;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const localDay = (ts: string | Date) => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

/** Nom affiché : prénom et nom, sinon « Nouvelle fille de Boréal ». */
export function prospectName(p: Pick<TrialProspect, "firstName" | "lastName" | "origin">): string {
  const name = `${p.firstName ?? ""} ${p.lastName ?? ""}`.replace(/\s+/g, " ").trim();
  return name || `Nouvelle fille${p.origin ? ` de ${p.origin}` : ""}`;
}

export interface ProspectInput {
  firstName?: unknown;
  lastName?: unknown;
  birthYear?: unknown;
  origin?: unknown;
  via?: unknown;
  parentName?: unknown;
  parentEmail?: unknown;
  parentPhone?: unknown;
  owner?: unknown;
  status?: unknown;
  nextStep?: unknown;
  nextStepOn?: unknown;
  trialOn?: unknown;
  trialKind?: unknown;
  trialDetail?: unknown;
  source?: unknown;
}

export type ProspectFields = Omit<TrialProspect, "id" | "notes" | "linkedRef" | "createdAt" | "updatedAt" | "trialBookedAt">;

/** Nettoie une fiche saisie (souvent au téléphone). Une date d'essai fixée fait passer la fiche à « Essai prévu » si elle
 *  en était avant ; une prochaine étape sans texte n'a pas de date. Lève une erreur lisible si la fiche est vide. */
export function normalizeProspect(input: ProspectInput, previous?: Pick<TrialProspect, "status"> | null): ProspectFields {
  const firstName = clean(input.firstName, 60) ?? "";
  const lastName = clean(input.lastName, 80);
  const origin = clean(input.origin, 120);
  const via = clean(input.via, 160);
  if (!firstName && !lastName && !origin && !via) throw new Error("Il faut au moins un prénom, un club ou une école, ou par qui on passe.");
  const year = Number(String(input.birthYear ?? "").trim());
  const birthYear = Number.isInteger(year) && year >= 2005 && year <= 2025 ? year : null;
  const emailRaw = clean(input.parentEmail, 200)?.toLowerCase() ?? null;
  const parentEmail = emailRaw && EMAIL.test(emailRaw) ? emailRaw : null;
  const nextStep = clean(input.nextStep, 200);
  const trialOn = cleanDay(input.trialOn);
  let status: ProspectStatus = isProspectStatus(input.status) ? input.status : previous?.status ?? "a-contacter";
  if (trialOn && (status === "a-contacter" || status === "en-discussion")) status = "essai-prevu";
  const kind = String(input.trialKind ?? "");
  const source = clean(input.source, 40);
  return {
    firstName,
    lastName,
    birthYear,
    origin,
    via,
    parentName: clean(input.parentName, 120),
    parentEmail,
    parentPhone: clean(input.parentPhone, 40),
    owner: clean(input.owner, 120) ?? "JP",
    status,
    nextStep,
    nextStepOn: nextStep ? cleanDay(input.nextStepOn) : null,
    trialOn,
    trialKind: trialOn && (TRIAL_KINDS as readonly string[]).includes(kind) ? (kind as TrialKind) : null,
    trialDetail: trialOn ? clean(input.trialDetail, 200) : null,
    source: source ?? "bouche_a_oreille"
  };
}

/** Ajoute une impression datée au fil (la plus récente à la fin). */
export function addNote(notes: ProspectNote[], text: unknown, by: string, at: string): ProspectNote[] {
  const t = clean(text, 600);
  if (!t) throw new Error("La note est vide.");
  return [...notes, { at, by, text: t }].slice(-200);
}

/** Repère de la tâche de la prochaine étape (team_tasks.ref). */
export const prospectTaskRef = (id: string) => `prospect:${id}`;

export interface ProspectTask {
  ref: string;
  /** Fermer la tâche ouverte (fiche fermée ou plus d'étape datée). */
  done: boolean;
  title: string;
  details: string;
  due: string | null;
  assignee: string;
}

/** La prochaine étape datée devient une tâche de la personne qui fait le suivi ; sans date ou fiche fermée, la tâche
 *  ouverte (s'il y en a une) se ferme. */
export function prospectTask(p: TrialProspect): ProspectTask {
  const name = prospectName(p);
  const open = isOpenProspect(p) && Boolean(p.nextStep && p.nextStepOn);
  const step = p.nextStep ? `${p.nextStep.charAt(0).toLowerCase()}${p.nextStep.slice(1)}` : "";
  const lines = [
    [name, p.birthYear ? String(p.birthYear) : null, p.origin].filter(Boolean).join(", "),
    p.via ? `Par : ${p.via}` : null,
    p.parentName || p.parentEmail || p.parentPhone ? `Parent : ${[p.parentName, p.parentPhone, p.parentEmail].filter(Boolean).join(" · ")}` : null,
    p.trialOn ? `Essai prévu le ${p.trialOn}${p.trialDetail ? ` : ${p.trialDetail}` : ""}` : null,
    p.notes.length ? `Dernière note : ${p.notes[p.notes.length - 1].text}` : null,
    "Noter la suite dans Filles à suivre : https://www.newvalkyria.com/admin/relances/prospects#suivre"
  ].filter(Boolean);
  return {
    ref: prospectTaskRef(p.id),
    done: !open,
    title: `${name} : ${step}`.slice(0, 200),
    details: lines.join("\n"),
    due: open ? p.nextStepOn : null,
    assignee: p.owner || "JP"
  };
}

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@.]+/g, " ")
    .trim();

/** Un essai venu d'un formulaire (registrations, boys_trials, sport_etudes_registrations). */
export interface TrialCandidate {
  ref: string;
  playerName: string;
  parentEmail: string;
  createdAt: string;
  cancelled: boolean;
}

/** La fiche correspond-elle à un formulaire d'essai ? Même courriel de parent (et même prénom s'il est connu : un frère
 *  ou une sœur ne compte pas), ou même prénom et même nom. Le formulaire le plus récent l'emporte. */
export function matchProspect(p: Pick<TrialProspect, "firstName" | "lastName" | "parentEmail">, trials: TrialCandidate[]): string | null {
  const first = norm(p.firstName);
  const full = norm(`${p.firstName} ${p.lastName ?? ""}`);
  const email = norm(p.parentEmail);
  const hits = trials.filter((t) => {
    if (t.cancelled) return false;
    const tFull = norm(t.playerName);
    const tFirst = tFull.split(" ")[0] ?? "";
    if (email && norm(t.parentEmail) === email) return !first || tFirst === first;
    return Boolean(p.lastName && first && tFull === full);
  });
  return hits.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.ref ?? null;
}

/** `linked_ref` d'une fiche détachée à la main de son formulaire : elle ne s'y relie plus toute seule. */
export const DETACHED = "detachee";

/** Liaison effective de chaque fiche : celle enregistrée, sinon un formulaire trouvé (fiches encore ouvertes seulement). */
export function resolveLinks(prospects: TrialProspect[], trials: TrialCandidate[]): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const taken = new Set(prospects.map((p) => p.linkedRef).filter(Boolean) as string[]);
  for (const p of prospects) {
    if (p.linkedRef) {
      out.set(p.id, p.linkedRef === DETACHED ? null : p.linkedRef);
      continue;
    }
    const ref = isOpenProspect(p) ? matchProspect(p, trials.filter((t) => !taken.has(t.ref))) : null;
    if (ref) taken.add(ref);
    out.set(p.id, ref);
  }
  return out;
}

/** Ce qui demande l'attention sur une fiche ouverte (affiché en couleur). */
export function prospectAlert(p: TrialProspect, today: string): { tone: "bad" | "warn"; text: string } | null {
  if (!isOpenProspect(p)) return null;
  if (p.status === "essai-prevu" && p.trialOn && p.trialOn < today) return { tone: "warn", text: "Essai passé : noter comment ça s'est passé" };
  if (p.nextStepOn && p.nextStepOn < today) return { tone: "bad", text: "Prochaine étape en retard" };
  if (p.nextStepOn === today) return { tone: "warn", text: "Aujourd'hui" };
  if (!p.nextStep || !p.nextStepOn) return { tone: "warn", text: "Pas de prochaine étape datée" };
  return null;
}

/** Ordre d'affichage : ouvertes d'abord (la prochaine date la plus proche, sans date ensuite), puis les fermées récentes. */
export function sortProspects(list: TrialProspect[]): TrialProspect[] {
  const rank = (p: TrialProspect) => (isOpenProspect(p) ? 0 : 1);
  const when = (p: TrialProspect) => p.nextStepOn ?? p.trialOn ?? "9999";
  return [...list].sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? when(a).localeCompare(when(b)) : b.updatedAt.localeCompare(a.updatedAt)) || b.createdAt.localeCompare(a.createdAt));
}

/** Prospects notés à la main pour les objectifs d'acquisition : une fiche pas reliée à un formulaire compte une fois,
 *  le jour de sa création (reliée, c'est son formulaire qui compte : jamais deux fois). */
export function prospectEventsFromFiches(prospects: TrialProspect[], links: Map<string, string | null>): { day: string; source: string | null; count: number }[] {
  return prospects.filter((p) => !links.get(p.id)).map((p) => ({ day: localDay(p.createdAt), source: p.source ?? "bouche_a_oreille", count: 1 }));
}

/** Essais réservés par une fiche (pas reliée) : le jour où la date a été fixée. */
export function trialEventsFromFiches(
  prospects: TrialProspect[],
  links: Map<string, string | null>
): { day: string; trialDate: string | null; cancelled: boolean; absent: boolean; source: string | null }[] {
  return prospects
    .filter((p) => !links.get(p.id) && p.trialOn)
    .map((p) => ({
      day: localDay(p.trialBookedAt ?? p.createdAt),
      trialDate: p.trialOn,
      // Fermée avant la date : l'essai n'a pas eu lieu.
      cancelled: (p.status === "pas-interessee" || p.status === "liste-chaude") && p.trialOn! > localDay(p.updatedAt),
      absent: false,
      source: p.source ?? "bouche_a_oreille"
    }));
}

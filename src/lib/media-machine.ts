/** La machine (JP, 25 déc. 2026, d'après un reel de Julien Zerbib : une « machine média » en 4 modules et une page du
 *  matin) : tout ce qui est planifié au même endroit, ce qui buzze, ce qui attend un clic, combien de familles les réseaux
 *  ont amenées. Les agents existent déjà (content-machine.ts) : cette page les réunit et dit franchement ce qui ne marche
 *  pas. « Quoi poster » suit la méthode des 750 pubs d'Alex Hormozi : accroche × corps × appel, une accroche une seule
 *  fois. Fichier PUR, testé. */

export type MachineAccount = "newvalkyria" | "jpcoach";
export const accountOf = (raw: string | null | undefined): MachineAccount => (raw === "jpcoach" ? "jpcoach" : "newvalkyria");
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/* ── Tout ce qui est planifié ── */

export interface PlanRow {
  id: string;
  title: string;
  hook: string | null;
  account: string | null;
  status: string;
  publishState: string | null;
  shootOn: string | null;
  publishOn: string | null;
  networks: string[];
  postKind: string | null;
}
export type StepId = "filmer" | "monter" | "valider" | "partir" | "publie";
export const STEPS: Record<StepId, { label: string; tone: "info" | "warn" | "good" | "accent" }> = {
  filmer: { label: "À filmer", tone: "warn" },
  monter: { label: "À monter", tone: "info" },
  valider: { label: "Attend ton OK", tone: "accent" },
  partir: { label: "Programmée", tone: "good" },
  publie: { label: "Publiée", tone: "good" }
};
export function stepOf(r: Pick<PlanRow, "status" | "publishState">): StepId {
  if (r.status === "publie" || r.publishState === "publie") return "publie";
  if (r.publishState === "approuve" || r.publishState === "en_traitement") return "partir";
  if (r.publishState === "pret" || r.publishState === "erreur" || r.status === "monte") return "valider";
  return r.status === "tourne" ? "monter" : "filmer";
}
/** Une vidéo pas filmée 2 jours avant sa sortie ne sortira sûrement pas : on le dit. */
export const isLate = (r: PlanRow, today: string) => {
  const s = stepOf(r);
  if (s === "publie" || s === "partir") return false;
  return !!r.publishOn && r.publishOn <= addDays(today, s === "filmer" ? 2 : 0);
};

export interface PlanDay {
  date: string;
  shoots: PlanRow[];
  posts: PlanRow[];
}
/** Jour par jour : ce qui se filme et ce qui sort. Un jour vide est montré seulement s'il devait y avoir une vidéo. */
export function planDays(rows: PlanRow[], today: string, days: number): PlanDay[] {
  return Array.from({ length: days }, (_, i) => addDays(today, i)).flatMap((date) => {
    const shoots = rows.filter((r) => r.shootOn === date && stepOf(r) === "filmer");
    const posts = rows.filter((r) => r.publishOn === date);
    return shoots.length || posts.length ? [{ date, shoots, posts }] : [];
  });
}
export function planSummary(rows: PlanRow[], today: string, days: number) {
  const inside = rows.filter((r) => r.publishOn && r.publishOn >= today && r.publishOn < addDays(today, days));
  const count = (s: StepId) => inside.filter((r) => stepOf(r) === s).length;
  return { total: inside.length, filmer: count("filmer"), monter: count("monter"), valider: count("valider"), partir: count("partir"), late: rows.filter((r) => isLate(r, today) && r.publishOn! >= addDays(today, -7)).length, last: rows.map((r) => r.publishOn).filter((d): d is string => !!d).sort().at(-1) ?? null };
}

/* ── Les 4 modules, avec leur vrai état ── */

export type ModuleId = "radar" | "usine" | "prospects" | "publication";
export interface ModuleState {
  id: ModuleId;
  label: string;
  what: string;
  tone: "good" | "warn" | "bad";
  fact: string;
  /** Ce qui l'empêche de tourner, et quoi faire. */
  fix: string | null;
  href: string;
}
export interface ModuleInput {
  today: string;
  veilleDay: string | null;
  veilleIdeas: number;
  scripts: number;
  toFilm: number;
  waitingOk: number;
  contactsToday: number;
  contactsDone: number;
  hubWaiting: number | null;
  inboxWaiting: number;
  publishOn: boolean;
  connected: string[];
  missing: string[];
}
const s = (n: number) => (n > 1 ? "s" : "");
export function modules(i: ModuleInput): ModuleState[] {
  const age = i.veilleDay ? Math.round((Date.parse(i.today) - Date.parse(i.veilleDay)) / 86_400_000) : null;
  return [
    {
      id: "radar", label: "Radar", what: "Trouve ce qui buzze chez les autres et dit pourquoi", href: "/admin/contenu/agents/vigie#veille",
      tone: age !== null && age <= 1 ? "good" : "bad",
      fact: age === null ? "Aucun rapport encore." : age <= 0 ? `Rapport de ce matin, ${i.veilleIdeas} idée${s(i.veilleIdeas)}.` : `Dernier rapport il y a ${age} jour${s(age)}.`,
      fix: age !== null && age <= 1 ? null : "L'agent du matin démarre, puis attend une autorisation dans l'app Claude sur ton Mac. Ouvre-le et choisis « Toujours autoriser »."
    },
    {
      id: "usine", label: "Usine à vidéos", what: "Écrit les scripts, monte, met les sous-titres", href: "/admin/contenu/agents/scripts",
      tone: i.toFilm > 0 ? "warn" : "good",
      fact: `${i.scripts} idée${s(i.scripts)} avec leur accroche, ${i.toFilm} vidéo${s(i.toFilm)} à filmer dans les 14 jours.`,
      fix: i.toFilm > 0 ? "La machine écrit et monte, mais c'est toi qu'on veut voir : il faut filmer." : null
    },
    {
      id: "prospects", label: "Attrape-prospects", what: "Transforme ceux qui regardent en familles à appeler", href: "/admin/relances/contacts",
      tone: (i.hubWaiting ?? 0) + i.inboxWaiting > 0 || i.contactsDone < i.contactsToday ? "warn" : "good",
      fact: `${i.contactsDone} contact${s(i.contactsDone)} fait${s(i.contactsDone)} sur ${i.contactsToday} aujourd'hui${i.hubWaiting === null ? "" : `, ${i.hubWaiting} personne${s(i.hubWaiting)} de ta page à écrire`}.`,
      fix: i.inboxWaiting ? `${i.inboxWaiting} commentaire${s(i.inboxWaiting)} ou message${s(i.inboxWaiting)} attend${i.inboxWaiting > 1 ? "ent" : ""} une réponse.` : i.missing.includes("Instagram et Facebook") ? "Les commentaires et messages ne se lisent pas encore : Instagram n'est pas branché." : null
    },
    {
      id: "publication", label: "Publication", what: "Publie partout, seulement après ton OK", href: "/admin/contenu/agents/scripts#file",
      tone: !i.connected.length ? "bad" : i.missing.length || !i.publishOn ? "warn" : "good",
      fact: `${i.waitingOk} vidéo${s(i.waitingOk)} attend${i.waitingOk > 1 ? "ent" : ""} ton OK. Branchés : ${i.connected.join(", ") || "aucun"}.`,
      fix: i.missing.length ? `Pas encore branché : ${i.missing.join(", ")}.` : i.publishOn ? null : "L'interrupteur « Publier » est éteint : la machine prépare, rien ne part."
    }
  ];
}

/* ── Quoi poster : accroche × corps × appel (Hormozi) ── */

export type Level = 1 | 2 | 3;
export const LEVELS: Record<Level, string> = { 1: "Ne sait pas qu'il a un problème", 2: "Sait qu'il a un problème", 3: "Te connaît déjà" };
export interface Pieces {
  hooks: { level: Level; text: string }[];
  bodies: string[];
  calls: string[];
}
const lines = (raw: unknown, max: number) => [...new Set((Array.isArray(raw) ? raw : []).flatMap((x) => (typeof x === "string" && x.trim() ? [x.replace(/\s+/g, " ").trim().slice(0, 220)] : [])))].slice(0, max);
export function normalizePieces(raw: unknown): Pieces {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const hooks = (Array.isArray(r.hooks) ? r.hooks : []).flatMap((h: any): Pieces["hooks"] => {
    const text = typeof h?.text === "string" ? h.text.replace(/\s+/g, " ").trim().slice(0, 220) : "";
    if (!text || seen.has(text.toLowerCase()) || ![1, 2, 3].includes(h.level)) return [];
    seen.add(text.toLowerCase());
    return [{ level: h.level, text }];
  });
  return { hooks: hooks.slice(0, 200), bodies: lines(r.bodies, 12), calls: lines(r.calls, 6) };
}
export const comboCount = (p: Pieces) => p.hooks.length * p.bodies.length * p.calls.length;

export interface Combo {
  level: Level;
  hook: string;
  body: string;
  call: string;
}
const flat = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Les prochaines vidéos : une accroche jamais utilisée à chaque fois, un niveau différent chaque jour, les corps et les
 *  appels à tour de rôle. Plus d'accroches neuves = moins de vidéos rendues, jamais une répétition. */
export function nextCombos(p: Pieces, used: (string | null)[], n: number): Combo[] {
  if (!p.bodies.length || !p.calls.length) return [];
  const done = new Set(used.filter(Boolean).map((u) => flat(u!)));
  const queues = ([1, 2, 3] as Level[]).map((l) => p.hooks.filter((h) => h.level === l && !done.has(flat(h.text))));
  const out: Combo[] = [];
  for (let i = 0; out.length < n && queues.some((q) => q.length); i++) {
    const h = queues[i % 3].shift();
    if (h) out.push({ level: h.level, hook: h.text, body: p.bodies[out.length % p.bodies.length], call: p.calls[Math.floor(out.length / p.bodies.length) % p.calls.length] });
  }
  return out;
}
/** Les prochains jours sans vidéo, à partir du départ du compte ; jamais plus que `perDay` par jour. */
export function freeDays(planned: (string | null)[], from: string, perDay: number, n: number): string[] {
  const count = new Map<string, number>();
  for (const d of planned) if (d) count.set(d, (count.get(d) ?? 0) + 1);
  const out: string[] = [];
  for (let d = from, guard = 0; out.length < n && guard < 400; d = addDays(d, 1), guard++) for (let k = count.get(d) ?? 0; k < perDay && out.length < n; k++) out.push(d);
  return out;
}

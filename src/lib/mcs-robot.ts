import { parse, type HTMLElement } from "node-html-parser";

import { isCancelledTitle, parseMcsWhen } from "@/lib/mcs-rules";
import { MCS_BASE, MCS_FIELDS, MCS_PATHS, MCS_PRESENCE_STATES, MCS_RELATIONSHIP_PARENT, type McsPresenceState } from "@/lib/mcs-site-map";

/** Le robot MonClubSportif (agent A12) : se connecte avec le compte robot du club et remplit les formulaires de MCS
 *  comme le ferait un gestionnaire. Toutes les adresses et tous les noms de champs viennent de `mcs-site-map.ts`.
 *  Les fonctions `parse*` ne font que lire du HTML : elles sont testées sans réseau. */

export class McsRobotError extends Error {}

/* ── Lecture des pages (pur) ─────────────────────────────────────── */

export function csrfOf(html: string): string | null {
  const root = parse(html);
  return (
    root.querySelector(`input[name="${MCS_FIELDS.csrf}"]`)?.getAttribute("value") ??
    root.querySelector('meta[name="csrf-token"]')?.getAttribute("content") ??
    null
  );
}

export function isLoginPage(html: string): boolean {
  return html.includes(`name="${MCS_FIELDS.login.password}"`);
}

/** Les membres d'une équipe (page Membres) : numéro MCS et nom affiché. */
export function parseRoster(html: string, team: number, season: number): { id: number; name: string }[] {
  const root = parse(html);
  const re = new RegExp(`^/team/${team}/seasons/${season}/roster/(\\d+)$`);
  const seen = new Map<number, string>();
  for (const a of root.querySelectorAll("a")) {
    const m = (a.getAttribute("href") ?? "").match(re);
    const name = a.text.trim().replace(/\s+/g, " ");
    if (m && name && !seen.has(Number(m[1])) && !/^(modifier|assigner|supprimer)$/i.test(name)) seen.set(Number(m[1]), name);
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

export type RosterSection = "joueuse" | "remplacante" | "autre";

/** La liste de l'équipe avec la section de chaque membre (titres « Joueurs », « Remplaçants », « Entraîneurs »…). */
export function parseRosterSections(html: string, team: number, season: number): { id: number; name: string; section: RosterSection }[] {
  const root = parse(html);
  const re = new RegExp(`^/team/${team}/seasons/${season}/roster/(\\d+)$`);
  const out: { id: number; name: string; section: RosterSection }[] = [];
  let section: RosterSection = "autre";
  for (const el of root.querySelectorAll("h2, a")) {
    if (el.tagName === "H2") {
      const t = el.text.trim();
      section = /^(joueu|players?\b)/i.test(t) ? "joueuse" : /^(rempla|reserves?\b|substitut)/i.test(t) ? "remplacante" : "autre";
      continue;
    }
    const m = (el.getAttribute("href") ?? "").match(re);
    const name = el.text.trim().replace(/\s+/g, " ");
    if (m && name && !/^(modifier|assigner|supprimer)$/i.test(name) && !out.some((x) => x.id === Number(m[1]))) out.push({ id: Number(m[1]), name, section });
  }
  return out;
}

/** Les cases « Assigner aux événements » du formulaire d'ajout (pour donner tout le calendrier à la nouvelle joueuse). */
export function parseAssignIds(html: string): string[] {
  return parse(html)
    .querySelectorAll(`input[name="${MCS_FIELDS.member.assign}"]`)
    .map((i) => i.getAttribute("value") ?? "")
    .filter(Boolean);
}

/** Page « activités du membre » : nombre d'activités et celles où il n'est pas encore assigné. */
export function parseMemberAssignments(html: string): { total: number; missing: string[] } {
  const boxes = parse(html).querySelectorAll(`input[name="${MCS_FIELDS.member.assign}"]`);
  return { total: boxes.length, missing: boxes.filter((b) => b.getAttribute("checked") === undefined).map((b) => b.getAttribute("value") ?? "").filter(Boolean) };
}

export interface AssignmentItem {
  id: string;
  title: string;
  /** AAAA-MM-JJ (null si la date est illisible). */
  date: string | null;
  checked: boolean;
}

const FR_MONTHS: Record<string, number> = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };

/** « Lundi, 09 novembre 2026 à 18h00 » → « 2026-11-09 ». */
export function parseFrDate(label: string): string | null {
  const m = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (!m || !FR_MONTHS[m[2]]) return null;
  return `${m[3]}-${String(FR_MONTHS[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** Page « Assigner » d'un membre (ou assignation en lot) : chaque activité, sa date et si elle est cochée. */
export function parseAssignmentList(html: string): AssignmentItem[] {
  const root = parse(html);
  return root.querySelectorAll("li.boolean").flatMap((li) => {
    const input = li.querySelector('input[type="checkbox"].event-checkbox') ?? li.querySelector('input[name="assign[]"]') ?? li.querySelector('input[name="events[]"]');
    if (!input) return [];
    const labels = li.querySelectorAll("label");
    const title = (labels[0]?.text ?? "").trim().replace(/\s+/g, " ");
    const when = (labels[labels.length - 1]?.text ?? "").trim();
    return [{ id: input.getAttribute("value") ?? "", title, date: parseFrDate(when), checked: input.getAttribute("checked") !== undefined }];
  }).filter((x) => x.id);
}

/** Page d'assignation en lot : toutes les activités à venir de l'équipe. */
export function parseAssignmentEvents(html: string): string[] {
  return parse(html)
    .querySelectorAll(`input[name="${MCS_FIELDS.assignments.events}"]`)
    .map((i) => i.getAttribute("value") ?? "")
    .filter(Boolean);
}

export interface PresenceGrid {
  /** `title` : l'en-tête complet de la colonne (titre, date et heure) ; `date` et `start` (heure du club) en sont lus ;
   *  `cancelled` : annulé dans MCS (« (Annulé) », « ANNULÉE : … »). */
  events: { id: number; title: string; date?: string | null; start?: string | null; cancelled?: boolean }[];
  /** Membres : seulement les événements où il est assigné (une case « non assignée » n'y est pas). */
  rows: { memberId: number; name: string; states: Record<number, McsPresenceState> }[];
  /** Colonnes annulées sans formulaire (donc sans numéro d'événement) : elles ne comptent dans aucune présence. */
  cancelled?: { title: string; date: string | null; start: string | null }[];
}

/** L'en-tête d'une colonne : « Pratique en gym <br> <span>Lun 19 oct. 2026</span> <br> <span>07:30 PM</span> ». */
function columnOf(th: HTMLElement): { title: string; date: string | null; start: string | null; cancelled: boolean } {
  const title = th.text.trim().replace(/\s+/g, " ");
  const spans = th.querySelectorAll("span span").map((s) => s.text.trim().replace(/\s+/g, " "));
  const when = spans.length >= 2 ? parseMcsWhen(spans[0], spans[1]) : null;
  return { title, date: when?.date ?? null, start: when?.start ?? null, cancelled: (th.getAttribute("class") ?? "").split(/\s+/).includes("canceled") || isCancelledTitle(title) };
}

/** La grille des présences (vue gestionnaire) : pour chaque membre et chaque événement où il est assigné, son état
 *  (`unknown` = pas encore répondu). Chaque section (Joueurs, Remplaçants, Entraîneurs…) est un tableau : la case n°i
 *  d'une rangée est la colonne n°i de son en-tête. */
export function parsePresences(html: string): PresenceGrid {
  const root = parse(html);
  const events: PresenceGrid["events"] = [];
  const rows: PresenceGrid["rows"] = [];
  const cancelled: NonNullable<PresenceGrid["cancelled"]> = [];
  const tables = root.querySelectorAll("table");
  for (const table of tables.length ? tables : [root]) {
    const cols = table.querySelectorAll("thead th.presence").map(columnOf);
    const colIds: number[] = cols.map(() => 0);
    for (const tr of table.querySelectorAll("tbody tr")) {
      const link = tr.querySelector("td.member a.rosters-details-link") ?? tr.querySelector("td.member a");
      const memberId = Number((link?.getAttribute("href") ?? "").match(/roster\/(\d+)/)?.[1]);
      if (!memberId) continue;
      const states: Record<number, McsPresenceState> = {};
      tr.querySelectorAll("td.presence").forEach((td, i) => {
        const eventId = Number(td.querySelector('input[name="event_id"]')?.getAttribute("value"));
        if (!eventId) return; // non assignée, ou événement annulé
        if (i < colIds.length) colIds[i] = eventId;
        const col = cols[i];
        if (!events.some((e) => e.id === eventId)) events.push({ id: eventId, title: col?.title ?? "", date: col?.date ?? null, start: col?.start ?? null, cancelled: col?.cancelled ?? false });
        states[eventId] = presenceStateOf(td);
      });
      const row = rows.find((r) => r.memberId === memberId);
      if (row) Object.assign(row.states, states);
      else rows.push({ memberId, name: (link?.text ?? "").trim().replace(/\s+/g, " "), states });
    }
    cols.forEach((c, i) => {
      if (c.cancelled && !colIds[i] && !cancelled.some((x) => x.date === c.date && x.start === c.start)) cancelled.push({ title: c.title, date: c.date, start: c.start });
    });
  }
  return { events, rows, cancelled };
}

function presenceStateOf(td: HTMLElement): McsPresenceState {
  // La case du gestionnaire affiche l'état actuel : « status <état> no-past » (ou sans « no-past » pour un événement passé).
  const cls = td.querySelector(".manager .status")?.getAttribute("class") ?? "";
  return MCS_PRESENCE_STATES.find((s) => new RegExp(`\\b${s}\\b`).test(cls)) ?? "unknown";
}

/** Les adversaires connus du formulaire de match (nom → numéro MCS). */
export function parseOpponents(html: string): Map<string, string> {
  const sel = parse(html).querySelector(`select[name="${MCS_FIELDS.game.opponentId}"]`);
  const out = new Map<string, string>();
  for (const o of sel?.querySelectorAll("option") ?? []) {
    const v = o.getAttribute("value") ?? "";
    if (v && v !== MCS_FIELDS.game.newOpponent) out.set(o.text.trim(), v);
  }
  return out;
}

/** Tous les champs d'un formulaire (pour renvoyer les valeurs actuelles en ne changeant que ce qu'il faut). */
/** Champs du formulaire « nouvelle activité » jamais envoyés : pas de courriel MCS, pas de répétition, et jamais les remplaçantes. */
export const CREATE_EVENT_SKIPPED = ["send_by_email", "recurrence[on]", "everyone_present", "show_arrival_time", "include_reserve", "invite[]"];

export interface McsPostInput {
  subject: string;
  /** HTML simple (<p>, <strong>, <a>, <br>). */
  html: string;
  /** "all" = toute l'équipe ; sinon des numéros de membres (publication privée, ex. un lien personnel par famille). */
  to: "all" | number[];
  sticky?: boolean;
  /** Avis par courriel et dans l'app MCS (par défaut oui). */
  notify?: boolean;
}

/** Champs du formulaire « nouvelle publication ». Aucun destinataire = refus (jamais « toute l'équipe » par défaut). */
export function buildPostForm(token: string, post: McsPostInput): [string, string][] {
  const P = MCS_FIELDS.post;
  if (!post.subject.trim() || !post.html.trim()) throw new McsRobotError("Publication sans sujet ou sans texte.");
  if (post.to !== "all" && !post.to.length) throw new McsRobotError("Publication sans destinataire.");
  const out: [string, string][] = [[MCS_FIELDS.csrf, token]];
  for (const r of post.to === "all" ? [P.all] : post.to.map(String)) out.push([P.recipients, r]);
  out.push([P.subject, post.subject], [P.body, post.html]);
  if (post.sticky) out.push([P.sticky, "1"]);
  if (post.notify !== false) out.push([P.sendByEmail, "1"]);
  return out;
}

/** Titre d'une activité annulée (MCS n'a pas d'état « annulée » pour une pratique) ; ne double jamais la mention. */
export const cancelledTitle = (title: string) => (/^ANNULÉE\s*:/i.test(title.trim()) ? title.trim() : `ANNULÉE : ${title.trim()}`);

export function formFields(html: string, actionIncludes: string): [string, string][] {
  const form = parse(html)
    .querySelectorAll("form")
    .find((f) => (f.getAttribute("action") ?? "").includes(actionIncludes));
  if (!form) return [];
  const out: [string, string][] = [];
  for (const el of form.querySelectorAll("input, select, textarea")) {
    const name = el.getAttribute("name");
    if (!name) continue;
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (type === "file" || type === "submit" || type === "button") continue;
    if ((type === "checkbox" || type === "radio") && el.getAttribute("checked") === undefined) continue;
    if (tag === "select") {
      const opt = el.querySelectorAll("option").find((o) => o.getAttribute("selected") !== undefined) ?? el.querySelector("option");
      out.push([name, opt?.getAttribute("value") ?? ""]);
    } else if (tag === "textarea") out.push([name, el.text]);
    else out.push([name, el.getAttribute("value") ?? ""]);
  }
  return out;
}

/* ── Session HTTP ────────────────────────────────────────────────── */

export interface McsMemberInput {
  firstName: string;
  lastName: string;
  gender: "female" | "male";
  birthYear?: number | null;
  parentEmail?: string | null;
  picture?: { data: ArrayBuffer; type: string; name: string } | null;
  note?: string | null;
  /** Section de la liste (joueuse par défaut). Une éducatrice : « coach », avec son propre courriel (`selfEmail`). */
  type?: "player" | "coach" | "reserve" | "staff";
  /** Le courriel est celui du membre lui-même (relation « soi-même »), pas d'un parent. */
  selfEmail?: boolean;
}

export class McsSession {
  private cookies = new Map<string, string>();

  private cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  private keep(res: Response) {
    const raw = (res.headers as any).getSetCookie?.() ?? (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")!] : []);
    for (const c of raw as string[]) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }

  /** Requête avec les témoins de session ; suit les redirections à la main (pour garder les témoins). */
  async request(path: string, init: { method?: string; body?: FormData | URLSearchParams } = {}): Promise<{ status: number; url: string; html: string }> {
    let url = path.startsWith("http") ? path : `${MCS_BASE}${path}`;
    let method = init.method ?? "GET";
    let body: FormData | URLSearchParams | undefined = init.body;
    for (let hop = 0; hop < 6; hop++) {
      const res = await fetch(url, { method, body, redirect: "manual", headers: { cookie: this.cookieHeader(), "user-agent": "NewValkyriaRobot/1.0", accept: "text/html" }, signal: AbortSignal.timeout(20_000) });
      this.keep(res);
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = new URL(res.headers.get("location")!, url).toString();
        method = "GET";
        body = undefined;
        continue;
      }
      return { status: res.status, url, html: await res.text() };
    }
    throw new McsRobotError("Trop de redirections chez MonClubSportif.");
  }

  async login(email: string, password: string): Promise<void> {
    const page = await this.request(MCS_PATHS.login);
    const token = csrfOf(page.html);
    if (!token) throw new McsRobotError("Page de connexion MonClubSportif illisible (balises à revoir).");
    const form = new URLSearchParams();
    form.set(MCS_FIELDS.csrf, token);
    form.set(MCS_FIELDS.login.email, email);
    form.set(MCS_FIELDS.login.password, password);
    form.set(MCS_FIELDS.login.remember, "1");
    const res = await this.request(MCS_PATHS.login, { method: "POST", body: form });
    if (isLoginPage(res.html)) throw new McsRobotError("Connexion du robot refusée par MonClubSportif (courriel ou mot de passe).");
  }

  /** Charge une page et vérifie qu'on est toujours connecté. */
  async page(path: string): Promise<string> {
    const res = await this.request(path);
    if (isLoginPage(res.html)) throw new McsRobotError("Session du robot expirée.");
    if (res.status >= 400) throw new McsRobotError(`MonClubSportif a répondu ${res.status} pour ${path}.`);
    return res.html;
  }

  async roster(team: number, season: number) {
    return parseRoster(await this.page(MCS_PATHS.roster(team, season)), team, season);
  }

  async rosterSections(team: number, season: number) {
    return parseRosterSections(await this.page(MCS_PATHS.roster(team, season)), team, season);
  }

  /** Ajoute une joueuse dans une équipe ; MCS envoie l'invitation au parent et l'assigne aux événements cochés. */
  async addMember(team: number, season: number, m: McsMemberInput, opts: { assignAll: boolean }): Promise<void> {
    const html = await this.page(MCS_PATHS.rosterAdd(team, season));
    const token = csrfOf(html);
    if (!token) throw new McsRobotError("Formulaire d'ajout de membre illisible (balises à revoir).");
    const f = new FormData();
    const F = MCS_FIELDS.member;
    f.set(MCS_FIELDS.csrf, token);
    f.set(F.manager, "0");
    if (m.parentEmail) f.set(F.sendInvitation, "1");
    f.set(F.firstName, m.firstName);
    f.set(F.lastName, m.lastName);
    f.set(F.gender, m.gender);
    f.set(F.type, m.type ?? "player");
    if (m.birthYear) f.set(F.birthYear, String(m.birthYear));
    if (m.parentEmail) {
      f.append(F.email, m.parentEmail);
      f.append(F.relationship, m.selfEmail ? "1" : MCS_RELATIONSHIP_PARENT);
    }
    if (m.note) f.set(F.privateNote, m.note);
    if (m.picture) f.set(F.picture, new Blob([m.picture.data], { type: m.picture.type }), m.picture.name);
    if (opts.assignAll) for (const id of parseAssignIds(html)) f.append(F.assign, id);
    const res = await this.request(MCS_PATHS.roster(team, season), { method: "POST", body: f });
    if (res.status >= 400 || /error|erreur/i.test(res.url)) throw new McsRobotError(`Ajout refusé par MonClubSportif (${res.status}).`);
  }

  /** Met (ou remplace) la photo du profil d'un membre. */
  async setPicture(team: number, season: number, memberId: number, picture: { data: ArrayBuffer; type: string; name: string }): Promise<void> {
    const html = await this.page(MCS_PATHS.memberModify(team, season, memberId));
    const fields = formFields(html, MCS_PATHS.member(team, season, memberId));
    if (!fields.length) throw new McsRobotError("Formulaire du membre illisible (balises à revoir).");
    const f = new FormData();
    for (const [k, v] of fields) f.append(k, v);
    f.set(MCS_FIELDS.member.picture, new Blob([picture.data], { type: picture.type }), picture.name);
    const res = await this.request(MCS_PATHS.member(team, season, memberId), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Photo refusée par MonClubSportif (${res.status}).`);
  }

  /** Écrit le nom de l'adversaire sur un match (adversaire existant ou nouveau), sans courriel aux membres. */
  async setOpponent(team: number, season: number, gameId: number, name: string): Promise<void> {
    const html = await this.page(MCS_PATHS.gameEdit(team, season, gameId));
    const fields = formFields(html, MCS_PATHS.game(team, season, gameId)).filter(([k]) => k !== MCS_FIELDS.game.sendByEmail);
    if (!fields.length) throw new McsRobotError("Formulaire du match illisible (balises à revoir).");
    const known = parseOpponents(html);
    const existing = [...known].find(([n]) => n.toLowerCase() === name.toLowerCase())?.[1];
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (k !== MCS_FIELDS.game.opponentId && k !== MCS_FIELDS.game.opponentName) f.append(k, v);
    // MCS a deux champs « durée », dont un vide : garder la vraie valeur, sinon le match perdrait sa durée.
    const duration = fields.find(([k, v]) => k === "game[duration_minutes]" && v !== "")?.[1];
    if (duration) f.set("game[duration_minutes]", duration);
    f.set(MCS_FIELDS.game.opponentId, existing ?? MCS_FIELDS.game.newOpponent);
    if (!existing) f.set(MCS_FIELDS.game.opponentName, name);
    const res = await this.request(MCS_PATHS.game(team, season, gameId), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Adversaire refusé par MonClubSportif (${res.status}).`);
  }

  /** Crée une activité (pratique) assignée à toute l'équipe, sans courriel de MonClubSportif. Lieu : l'option dont le
   *  nom commence comme `location` (sinon `fallbackLocation`, sinon un nouveau lieu). */
  async createEvent(team: number, season: number, ev: { title: string; type?: string; date: string; start: string; end: string; location: string; fallbackLocation?: string | null; comments?: string }): Promise<void> {
    const path = MCS_PATHS.eventCreate(team, season);
    const html = await this.page(path);
    const action = `/team/${team}/seasons/${season}/calendar/events`;
    // Jamais les remplaçantes (« invite[] », « include_reserve ») : une remplaçante n'est mise sur une activité qu'à la main, par JP.
    const fields = formFields(html, action).filter(([k]) => !CREATE_EVENT_SKIPPED.includes(k));
    if (!fields.length) throw new McsRobotError("Formulaire de création d'activité illisible (balises à revoir).");
    const options = parse(html).querySelectorAll('select[name="happening[location_id]"] option').map((o) => ({ v: o.getAttribute("value") ?? "", t: o.text.trim() }));
    const pick = (name?: string | null) => (name ? options.find((o) => o.v && o.v !== "new" && o.t.toLowerCase().startsWith(name.toLowerCase().slice(0, 18))) : undefined);
    const loc = pick(ev.location) ?? pick(ev.fallbackLocation);
    const mins = (Date.parse(`${ev.date}T${ev.end}:00Z`) - Date.parse(`${ev.date}T${ev.start}:00Z`)) / 60000;
    const set: Record<string, string> = {
      "happening[title]": ev.title,
      "happening[event_type]": ev.type ?? "",
      "happening[starts_at]": `${ev.date}T${ev.start}`,
      "happening[ends_at]": `${ev.date}T${ev.end}`,
      "happening[arrival_time]": `${ev.date}T${ev.start}`,
      "happening[duration_minutes]": String(mins),
      "happening[location_id]": loc?.v ?? "new",
      "location[name]": loc ? "" : ev.location,
      "happening[comments]": ev.comments ?? ""
    };
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (!(k in set)) f.append(k, v);
    for (const [k, v] of Object.entries(set)) f.set(k, v);
    const res = await this.request(action, { method: "POST", body: f });
    if (/\/calendar\/events$/.test(res.url) || res.status >= 400) throw new McsRobotError(`Activité refusée par MonClubSportif (${ev.date} ${ev.start}).`);
  }

  /** Crée un match (adversaire existant ou nouveau, lieu existant ou nouveau), assigné à l'équipe, sans courriel de
   *  MonClubSportif. `reserves` : remplaçantes invitées à ce match seulement (ex. filles de l'avancé ajoutées à un
   *  match de l'intermédiaire, à la demande de JP). Type : « exhibition » (hors-concours, amical) par défaut. */
  async createGame(team: number, season: number, g: { opponent: string; date: string; start: string; end: string; location: string; type?: "regular" | "exhibition" | "playoff" | "tournament" | "other"; comments?: string; reserves?: number[] }): Promise<void> {
    const html = await this.page(MCS_PATHS.gameCreate(team, season));
    const action = `/team/${team}/seasons/${season}/calendar/games`;
    const fields = formFields(html, action).filter(([k]) => !CREATE_EVENT_SKIPPED.includes(k));
    if (!fields.length) throw new McsRobotError("Formulaire de création de match illisible (balises à revoir).");
    const root = parse(html);
    const options = (name: string) => root.querySelectorAll(`select[name="${name}"] option`).map((o) => ({ v: o.getAttribute("value") ?? "", t: o.text.trim() }));
    const loc = options("game[location_id]").find((o) => o.v && o.v !== "new" && o.t.toLowerCase().startsWith(g.location.toLowerCase().slice(0, 18)));
    const opp = options(MCS_FIELDS.game.opponentId).find((o) => o.v && o.v !== "new" && o.t.toLowerCase() === g.opponent.toLowerCase());
    const mins = (Date.parse(`${g.date}T${g.end}:00Z`) - Date.parse(`${g.date}T${g.start}:00Z`)) / 60000;
    const set: Record<string, string> = {
      "game[event_type]": g.type ?? "exhibition",
      [MCS_FIELDS.game.opponentId]: opp?.v ?? MCS_FIELDS.game.newOpponent,
      [MCS_FIELDS.game.opponentName]: opp ? "" : g.opponent,
      "game[starts_at]": `${g.date}T${g.start}`,
      "game[ends_at]": `${g.date}T${g.end}`,
      "game[arrival_time]": `${g.date}T${g.start}`,
      "game[duration_minutes]": String(mins),
      "game[location_id]": loc?.v ?? "new",
      "location[name]": loc ? "" : g.location,
      "game[comments]": g.comments ?? ""
    };
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (!(k in set)) f.append(k, v);
    for (const [k, v] of Object.entries(set)) f.set(k, v);
    if (g.reserves?.length) {
      f.set("include_reserve", "on");
      for (const id of g.reserves) f.append("invite[]", String(id));
    }
    const res = await this.request(action, { method: "POST", body: f });
    if (/\/calendar\/games$/.test(res.url) || res.status >= 400) throw new McsRobotError(`Match refusé par MonClubSportif (${g.date} ${g.start}).`);
  }

  /** Change le lieu (et au besoin les commentaires) d'un match existant, le reste inchangé, sans courriel de MonClubSportif. */
  async updateGame(team: number, season: number, gameId: number, patch: { location?: string; comments?: string }): Promise<void> {
    const html = await this.page(MCS_PATHS.gameEdit(team, season, gameId));
    const fields = formFields(html, MCS_PATHS.game(team, season, gameId)).filter(([k]) => k !== MCS_FIELDS.game.sendByEmail);
    if (!fields.length) throw new McsRobotError("Formulaire du match illisible (balises à revoir).");
    const options = parse(html).querySelectorAll('select[name="game[location_id]"] option').map((o) => ({ v: o.getAttribute("value") ?? "", t: o.text.trim() }));
    const set: Record<string, string> = {};
    if (patch.location) {
      const loc = options.find((o) => o.v && o.v !== "new" && o.t.toLowerCase().startsWith(patch.location!.toLowerCase().slice(0, 18)));
      set["game[location_id]"] = loc?.v ?? "new";
      set["location[name]"] = loc ? "" : patch.location;
    }
    if (patch.comments !== undefined) set["game[comments]"] = patch.comments;
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (!(k in set)) f.append(k, v);
    // MCS a deux champs « durée », dont un vide : garder la vraie valeur, sinon le match perdrait sa durée.
    const duration = fields.find(([k, v]) => k === "game[duration_minutes]" && v !== "")?.[1];
    if (duration) f.set("game[duration_minutes]", duration);
    for (const [k, v] of Object.entries(set)) f.set(k, v);
    const res = await this.request(MCS_PATHS.game(team, season, gameId), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Changement du match refusé par MonClubSportif (${res.status}).`);
  }

  /** Change l'heure d'une activité existante (le reste inchangé, sans courriel de MonClubSportif). */
  async retimeEvent(team: number, season: number, id: number, date: string, start: string, end: string): Promise<void> {
    const html = await this.page(MCS_PATHS.eventEdit(team, season, id));
    const fields = formFields(html, MCS_PATHS.event(team, season, id)).filter(([k]) => k !== "send_by_email");
    if (!fields.length) throw new McsRobotError("Formulaire de l'activité illisible (balises à revoir).");
    const mins = (Date.parse(`${date}T${end}:00Z`) - Date.parse(`${date}T${start}:00Z`)) / 60000;
    const set: Record<string, string> = { "happening[starts_at]": `${date}T${start}`, "happening[ends_at]": `${date}T${end}`, "happening[arrival_time]": `${date}T${start}`, "happening[duration_minutes]": String(mins) };
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (!(k in set)) f.append(k, v);
    for (const [k, v] of Object.entries(set)) f.set(k, v);
    const res = await this.request(MCS_PATHS.event(team, season, id), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Heure refusée par MonClubSportif (${date}).`);
  }

  /** Change le lieu d'une activité existante (le reste inchangé, sans courriel de MonClubSportif) ;
   *  le lieu est choisi parmi ceux déjà connus de MCS dont le nom commence comme `location`, sinon créé. */
  async relocateEvent(team: number, season: number, id: number, location: string): Promise<void> {
    const html = await this.page(MCS_PATHS.eventEdit(team, season, id));
    const fields = formFields(html, MCS_PATHS.event(team, season, id)).filter(([k]) => k !== "send_by_email");
    if (!fields.length) throw new McsRobotError("Formulaire de l'activité illisible (balises à revoir).");
    const options = parse(html).querySelectorAll('select[name="happening[location_id]"] option').map((o) => ({ v: o.getAttribute("value") ?? "", t: o.text.trim() }));
    const loc = options.find((o) => o.v && o.v !== "new" && o.t.toLowerCase().startsWith(location.toLowerCase().slice(0, 18)));
    const set: Record<string, string> = { "happening[location_id]": loc?.v ?? "new", "location[name]": loc ? "" : location };
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (!(k in set)) f.append(k, v);
    const duration = fields.find(([k, v]) => k === "happening[duration_minutes]" && v !== "")?.[1];
    if (duration) f.set("happening[duration_minutes]", duration);
    for (const [k, v] of Object.entries(set)) f.set(k, v);
    const res = await this.request(MCS_PATHS.event(team, season, id), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Lieu refusé par MonClubSportif (${res.status}).`);
  }

  /** Publie un message dans l'équipe (toute l'équipe ou des membres précis) ; rend le numéro de la publication. */
  async createPost(team: number, season: number, post: McsPostInput): Promise<number> {
    const html = await this.page(MCS_PATHS.postCreate(team, season));
    const token = formFields(html, MCS_PATHS.posts(team, season)).find(([k]) => k === MCS_FIELDS.csrf)?.[1];
    if (!token) throw new McsRobotError("Formulaire de publication illisible (balises à revoir).");
    const f = new FormData();
    for (const [k, v] of buildPostForm(token, post)) f.append(k, v);
    const res = await this.request(MCS_PATHS.posts(team, season), { method: "POST", body: f });
    const id = res.url.match(/\/posts\/(\d+)$/)?.[1];
    if (!id || res.status >= 400) throw new McsRobotError(`Publication refusée par MonClubSportif (${res.status}).`);
    return Number(id);
  }

  /** Marque une activité « ANNULÉE » (titre + raison en commentaire), sans la supprimer ni envoyer de courriel MCS. */
  async markEventCancelled(team: number, season: number, id: number, reason: string): Promise<void> {
    const html = await this.page(MCS_PATHS.eventEdit(team, season, id));
    const fields = formFields(html, MCS_PATHS.event(team, season, id)).filter(([k]) => k !== "send_by_email");
    if (!fields.length) throw new McsRobotError("Formulaire de l'activité illisible (balises à revoir).");
    const E = MCS_FIELDS.event;
    const get = (k: string) => fields.find(([n, v]) => n === k && v !== "")?.[1] ?? "";
    const f = new URLSearchParams();
    for (const [k, v] of fields) f.append(k, v);
    f.set(E.duration, get(E.duration)); // MCS a deux champs « durée », dont un vide : garder la vraie valeur
    f.set(E.title, cancelledTitle(get(E.title)));
    f.set(E.comments, reason);
    const res = await this.request(MCS_PATHS.event(team, season, id), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Annulation refusée par MonClubSportif (${res.status}).`);
  }

  /** Annule un match ou une activité avec le vrai bouton « Annuler » de MonClubSportif (l'événement reste, marqué
   *  annulé, avec la raison), sans « Notifier les membres de l'équipe » (JP : jamais de notification). */
  async cancelActivity(team: number, season: number, kind: "games" | "events", id: number, reason: string): Promise<void> {
    const path = `/team/${team}/seasons/${season}/calendar/${kind}/${id}/cancel`;
    const html = await this.page(path);
    const fields = formFields(html, path).filter(([k]) => k !== "send_by_email" && k !== "button");
    if (!fields.some(([k]) => k === MCS_FIELDS.csrf)) throw new McsRobotError("Formulaire d'annulation illisible (balises à revoir).");
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (!/\[canceled_reason\]$/.test(k)) f.append(k, v);
    f.set(kind === "games" ? "game[canceled_reason]" : "happening[canceled_reason]", reason);
    const res = await this.request(path, { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Annulation refusée par MonClubSportif (${res.status}).`);
  }

  /** Supprime un match ou une activité (bouton « Supprimer » de MonClubSportif), sans « Notifier les membres de
   *  l'équipe ». Seulement à la demande de JP (JP, 27 nov. 2026 : événements lointains, on supprime sans alerter). */
  async deleteActivity(team: number, season: number, kind: "games" | "events", id: number): Promise<void> {
    const path = `/team/${team}/seasons/${season}/calendar/${kind}/${id}`;
    const html = await this.page(path);
    const token = html.match(/<meta[^>]+name="csrf-token"[^>]+content="([^"]+)"/)?.[1] ?? html.match(/content="([^"]+)"[^>]+name="csrf-token"/)?.[1];
    if (!token) throw new McsRobotError("Jeton de sécurité introuvable (balises à revoir).");
    const f = new URLSearchParams({ _method: "delete", [MCS_FIELDS.csrf]: token });
    const res = await this.request(path, { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Suppression refusée par MonClubSportif (${res.status}).`);
  }

  /** Activités où ce membre n'est pas encore assigné. */
  async missingAssignments(team: number, season: number, member: number): Promise<string[]> {
    return parseMemberAssignments(await this.page(MCS_PATHS.memberAssignments(team, season, member))).missing;
  }

  /** Assigne ces membres à toutes les activités à venir de l'équipe, sans retirer personne ni marquer présent. */
  async assignToAllEvents(team: number, season: number, memberIds: number[]): Promise<number> {
    const path = MCS_PATHS.calendarAssignments(team, season);
    const html = await this.page(path);
    const events = parseAssignmentEvents(html);
    const token = csrfOf(html);
    if (!events.length) return 0;
    if (!token) throw new McsRobotError("Page d'assignation illisible (balises à revoir).");
    const A = MCS_FIELDS.assignments;
    const f = new URLSearchParams();
    f.set(MCS_FIELDS.csrf, token);
    for (const e of events) f.append(A.events, e);
    f.set(A.unassign, "0");
    for (const m of memberIds) f.append(A.members, String(m));
    f.set("button", "");
    const res = await this.request(path, { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Assignation refusée par MonClubSportif (${res.status}).`);
    return events.length;
  }

  /** Retire un membre d'une équipe (bouton « Supprimer » de la liste). Réservé aux corrections validées par JP
   *  (ex. un doublon créé par erreur) : le robot ne retire jamais personne de lui-même. */
  async removeMember(team: number, season: number, memberId: number): Promise<void> {
    const html = await this.page(MCS_PATHS.roster(team, season));
    if (!html.includes(`id="m_${memberId}"`)) throw new McsRobotError(`Membre ${memberId} introuvable dans l'équipe.`);
    const token = csrfOf(html);
    if (!token) throw new McsRobotError("Jeton de sécurité introuvable (balises à revoir).");
    const f = new URLSearchParams();
    f.set(MCS_FIELDS.csrf, token);
    f.set("_method", "delete");
    const res = await this.request(MCS_PATHS.member(team, season, memberId), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Retrait refusé par MonClubSportif (${res.status}).`);
    const after = await this.page(MCS_PATHS.roster(team, season));
    if (after.includes(`id="m_${memberId}"`)) throw new McsRobotError(`Le membre ${memberId} est encore dans l'équipe.`);
  }

  /** Activités assignées à un membre (cases cochées), avec leur date (page « Assigner » du membre). */
  async memberAssignmentList(team: number, season: number, member: number): Promise<AssignmentItem[]> {
    return parseAssignmentList(await this.page(MCS_PATHS.memberAssignments(team, season, member)));
  }

  /** Remplace exactement la liste des activités assignées à ce membre (les autres ne sont pas touchés). */
  async setMemberAssignments(team: number, season: number, member: number, eventIds: string[]): Promise<void> {
    const html = await this.page(MCS_PATHS.memberAssignments(team, season, member));
    const action = `${MCS_PATHS.member(team, season, member)}/assign`;
    const fields = formFields(html, action).filter(([k]) => k !== MCS_FIELDS.member.assign);
    if (!fields.length) throw new McsRobotError("Page d'assignation du membre illisible (balises à revoir).");
    const f = new URLSearchParams();
    for (const [k, v] of fields) f.append(k, v);
    for (const id of eventIds) f.append(MCS_FIELDS.member.assign, id);
    const res = await this.request(action, { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Assignations refusées par MonClubSportif (${res.status}).`);
  }

  /** Type du membre (section de la liste) et droit de gestionnaire de l'équipe. */
  async memberProfile(team: number, season: number, member: number): Promise<{ type: string; manager: boolean }> {
    const fields = formFields(await this.page(MCS_PATHS.memberModify(team, season, member)), MCS_PATHS.member(team, season, member));
    return { type: fields.find(([k]) => k === MCS_FIELDS.member.type)?.[1] ?? "", manager: fields.some(([k, v]) => k === MCS_FIELDS.member.manager && v === "1") };
  }

  /** Change la section (joueur, entraîneur, remplaçant, autre personnel) et/ou le droit de gestionnaire, le reste inchangé.
   *  Retourne false si rien n'avait à changer. */
  async updateMember(team: number, season: number, member: number, patch: { type?: "player" | "coach" | "reserve" | "staff"; manager?: boolean }): Promise<boolean> {
    const action = MCS_PATHS.member(team, season, member);
    const fields = formFields(await this.page(MCS_PATHS.memberModify(team, season, member)), action);
    if (!fields.length) throw new McsRobotError("Fiche du membre illisible (balises à revoir).");
    const M = MCS_FIELDS.member;
    const curType = fields.find(([k]) => k === M.type)?.[1] ?? "";
    const curManager = fields.some(([k, v]) => k === M.manager && v === "1");
    const type = patch.type ?? curType;
    const manager = patch.manager ?? curManager;
    if (type === curType && manager === curManager) return false;
    const f = new URLSearchParams();
    for (const [k, v] of fields) if (k !== M.manager && k !== M.type) f.append(k, v);
    f.append(M.manager, manager ? "1" : "0");
    if (type) f.append(M.type, type);
    const res = await this.request(action, { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Fiche du membre refusée par MonClubSportif (${res.status}).`);
    const after = await this.memberProfile(team, season, member);
    if (after.type !== type || after.manager !== manager) throw new McsRobotError("La fiche du membre n'a pas été modifiée.");
    return true;
  }

  /** Indique la présence d'un membre à une activité (présent, retard, incertain, absent). */
  async setPresence(team: number, season: number, eventId: number, member: number, status: Exclude<McsPresenceState, "unknown">): Promise<void> {
    const html = await this.page(MCS_PATHS.presences(team, season, 2));
    const token = csrfOf(html);
    if (!token) throw new McsRobotError("Jeton de sécurité introuvable (balises à revoir).");
    const f = new URLSearchParams();
    f.set(MCS_FIELDS.csrf, token);
    f.set("event_id", String(eventId));
    f.set("member_id", String(member));
    f.set("status", status);
    const res = await this.request(`/team/${team}/seasons/${season}/presences/set`, { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Présence refusée par MonClubSportif (${res.status}).`);
  }

  /** Toutes les pages de la grille des présences, de la page 1 jusqu'à la dernière (au plus `max`). */
  async presencesAll(team: number, season: number, max = 12): Promise<PresenceGrid> {
    const out: PresenceGrid = { events: [], rows: [] };
    for (let p = 1; p <= max; p++) {
      const grid = parsePresences(await this.page(MCS_PATHS.presences(team, season, p)));
      const fresh = grid.events.filter((e) => !out.events.some((x) => x.id === e.id));
      if (!fresh.length) break;
      out.events.push(...fresh);
      for (const r of grid.rows) {
        const row = out.rows.find((x) => x.memberId === r.memberId);
        if (row) Object.assign(row.states, r.states);
        else out.rows.push({ ...r, states: { ...r.states } });
      }
    }
    return out;
  }

  async unlockPresences(team: number): Promise<boolean> {
    const html = await this.page(MCS_PATHS.settings(team));
    const fields = formFields(html, MCS_PATHS.teamUpdate(team));
    if (!fields.length) throw new McsRobotError("Paramètres de l'équipe illisibles (balises à revoir).");
    const T = MCS_FIELDS.team;
    const before = fields.filter(([k]) => k === T.lockHoursGame || k === T.lockHoursEvent).map(([, v]) => Number(v) || 0);
    if (before.every((h) => h === 0)) return false;
    const f = new URLSearchParams();
    for (const [k, v] of fields) f.append(k, k === T.lockHoursGame || k === T.lockHoursEvent ? "0" : v);
    const res = await this.request(MCS_PATHS.teamUpdate(team), { method: "POST", body: f });
    if (res.status >= 400) throw new McsRobotError(`Paramètres refusés par MonClubSportif (${res.status}).`);
    return true;
  }

  /** Pages 1 à `pages` de la grille (page 1 = les derniers événements passés, 2 = le bloc en cours, 3 = la suite). */
  /** La grille des activités à venir (dont celles du jour) : page 0 de MonClubSportif. */
  async upcomingPresences(team: number, season: number): Promise<PresenceGrid> {
    return parsePresences(await this.page(MCS_PATHS.presences(team, season, 0)));
  }

  /** Les présences des événements entre deux dates (AAAA-MM-JJ). Les pages de la grille vont du début de la saison
   *  (page 1) vers la fin : on lit jusqu'à la première page qui commence après `until`. */
  async presencesBetween(team: number, season: number, since: string, until: string, max = 14): Promise<PresenceGrid> {
    const out: PresenceGrid = { events: [], rows: [], cancelled: [] };
    const inside = (d: string | null | undefined) => !!d && d >= since && d <= until;
    for (let p = 1; p <= max; p++) {
      const g = parsePresences(await this.page(MCS_PATHS.presences(team, season, p)));
      if (!g.events.length && !(g.cancelled ?? []).length) break;
      const keep = g.events.filter((e) => inside(e.date) && !out.events.some((x) => x.id === e.id));
      out.events.push(...keep);
      out.cancelled!.push(...(g.cancelled ?? []).filter((c) => inside(c.date)));
      for (const r of g.rows) {
        const states = Object.fromEntries(Object.entries(r.states).filter(([id]) => keep.some((e) => e.id === Number(id))));
        const row = out.rows.find((x) => x.memberId === r.memberId);
        if (row) Object.assign(row.states, states);
        else out.rows.push({ ...r, states });
      }
      const dated = [...g.events.map((e) => e.date), ...(g.cancelled ?? []).map((c) => c.date)].filter(Boolean) as string[];
      if (dated.length && dated.every((d) => d > until)) break;
    }
    return out;
  }

  async presences(team: number, season: number, pages = 3): Promise<PresenceGrid> {
    const grid: PresenceGrid = { events: [], rows: [] };
    for (let p = 1; p <= pages; p++) {
      const g = parsePresences(await this.page(MCS_PATHS.presences(team, season, p)));
      if (!g.events.length) break;
      grid.events.push(...g.events.filter((e) => !grid.events.some((x) => x.id === e.id)));
      for (const r of g.rows) {
        const row = grid.rows.find((x) => x.memberId === r.memberId);
        if (row) Object.assign(row.states, r.states);
        else grid.rows.push(r);
      }
    }
    return grid;
  }
}

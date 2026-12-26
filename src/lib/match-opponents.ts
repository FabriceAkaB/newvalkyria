/** Adversaires (JP, 27 nov. 2026) : chaque club qui joue (ou veut jouer) contre nous, avec ses équipes (catégorie,
 *  calibre, combien d'équipes de cette catégorie), ses matchs et ce qu'il a payé ; actif ou archivé. Une équipe vient du
 *  formulaire du club (/prive/matchs) ou est ajoutée à la main par JP. Règles pures, testées (match-opponents.test.ts). */

import { KNOWN_PLACES, type ClubKind, type GirlsLevel, type MapClubInput } from "@/lib/club-map-core";
import { resolveClubKey } from "@/lib/match-faces-core";
import { orgKey } from "@/lib/match-slots-core";

export interface OpponentTeamRow {
  id: string;
  org_name: string;
  org_key: string;
  team_label: string;
  team_gender: string | null;
  team_birth_year: number | null;
  team_birth_year_to: number | null;
  team_level: string;
  team_players: number | null;
  team_count?: number | null;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  notes: string | null;
  logo_url?: string | null;
  archived_at?: string | null;
  source?: string | null;
  /** Lien personnel de l'équipe : /prive/matchs?equipe=<access_token>. */
  access_token?: string | null;
  created_at: string;
}

export interface OpponentBookingRow {
  org_key: string | null;
  org_name: string;
  status: string;
  price_cents: number | null;
  balance_due_cents?: number | null;
  balance_paid_at?: string | null;
  slot_date: string | null;
}

export interface Opponent {
  key: string;
  name: string;
  logo: string | null;
  archived: boolean;
  teams: OpponentTeamRow[];
  /** Nombre d'équipes en tout (une ligne peut dire « 2 équipes de cette catégorie »). */
  teamTotal: number;
  contacts: { name: string; email: string; phone: string }[];
  matchesPaid: number;
  paidCents: number;
  lastMatch: string | null;
  nextMatch: string | null;
}

export const GENDER_WORD: Record<string, string> = { filles: "Filles", garcons: "Garçons", mixte: "Mixte", tous: "Tous" };

/** « Filles 2015 · AA » ou « Garçons 2014-2015 · Compétitif ». */
export function categoryLabel(t: Pick<OpponentTeamRow, "team_gender" | "team_birth_year" | "team_birth_year_to" | "team_level">): string {
  if (!t.team_birth_year) return "Catégorie à préciser";
  const years = t.team_birth_year_to && t.team_birth_year_to !== t.team_birth_year ? `${Math.min(t.team_birth_year, t.team_birth_year_to)}-${Math.max(t.team_birth_year, t.team_birth_year_to)}` : String(t.team_birth_year);
  return [t.team_gender ? GENDER_WORD[t.team_gender] ?? t.team_gender : null, years, t.team_level === "À préciser" ? null : t.team_level].filter(Boolean).join(" · ");
}

/** Regroupe les équipes et les réservations par club ; un club est archivé quand toutes ses équipes le sont. */
export function groupOpponents(teams: OpponentTeamRow[], bookings: OpponentBookingRow[], today: string): Opponent[] {
  const by = new Map<string, Opponent>();
  const get = (key: string, name: string) => {
    let o = by.get(key);
    if (!o) {
      o = { key, name, logo: null, archived: false, teams: [], teamTotal: 0, contacts: [], matchesPaid: 0, paidCents: 0, lastMatch: null, nextMatch: null };
      by.set(key, o);
    }
    return o;
  };
  for (const t of teams) {
    const o = get(t.org_key || t.org_name.toLowerCase(), t.org_name);
    o.teams.push(t);
    o.teamTotal += Math.max(1, Number(t.team_count) || 1);
    if (!o.logo && t.logo_url) o.logo = t.logo_url;
    const email = t.contact_email.trim().toLowerCase();
    if (email && !o.contacts.some((c) => c.email.toLowerCase() === email)) o.contacts.push({ name: t.contact_name, email: t.contact_email.trim(), phone: t.contact_phone });
    else if (!email && t.contact_name && !o.contacts.some((c) => c.name === t.contact_name)) o.contacts.push({ name: t.contact_name, email: "", phone: t.contact_phone });
  }
  for (const b of bookings) {
    if (b.status !== "paid") continue;
    const o = get(b.org_key || b.org_name.toLowerCase(), b.org_name);
    o.matchesPaid++;
    o.paidCents += (b.price_cents ?? 0) + (b.balance_paid_at ? b.balance_due_cents ?? 0 : 0);
    const d = b.slot_date ? String(b.slot_date).slice(0, 10) : null;
    if (d && d < today && (!o.lastMatch || d > o.lastMatch)) o.lastMatch = d;
    if (d && d >= today && (!o.nextMatch || d < o.nextMatch)) o.nextMatch = d;
  }
  for (const o of by.values()) o.archived = o.teams.length > 0 && o.teams.every((t) => t.archived_at);
  return [...by.values()].sort((a, b) => Number(Boolean(b.nextMatch)) - Number(Boolean(a.nextMatch)) || b.matchesPaid - a.matchesPaid || a.name.localeCompare(b.name, "fr"));
}

/* ── Matchs à l'extérieur ─────────────────────────────────────────── */

export interface McsGame {
  date: string;
  start: string | null;
  end: string | null;
  team: string;
  title: string;
  location: string | null;
  type: string | null;
}

export interface SlotTime {
  slot_date: string;
  start_time: string;
}

const toMin = (t: string | null | undefined) => (t && /^\d{1,2}:\d{2}/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

/** Les matchs de nos équipes dans MonClubSportif qui ne sont sur aucune de nos plages (même jour, ± 15 min) :
 *  matchs à l'extérieur ou ajoutés directement dans MonClubSportif. Les annulés ne comptent pas. */
export function awayMatches(games: McsGame[], slots: SlotTime[], today: string): McsGame[] {
  return games
    .filter((g) => (g.type === "Match" || g.type === "Tournoi") && g.date >= today && !/annul/i.test(g.title))
    .filter((g) => !slots.some((s) => String(s.slot_date).slice(0, 10) === g.date && Math.abs((toMin(s.start_time) ?? -999) - (toMin(g.start) ?? 999)) <= 15))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.start ?? "").localeCompare(String(b.start ?? "")));
}

/** « Équipe 2015 AV c. JF Prépa » à partir du titre MonClubSportif (« Hors-concours Équipe 2015 AV c. JF Prépa »). */
export const gameLabel = (title: string) => title.replace(/^(Other|Autre|Event|Événement|Hors-concours|Pre-season|Exhibition|Regular|Régulier)\s+/i, "").trim();

/* ── Catégories d'un club en un coup d'œil (JP, 8 déc. 2026) ───────── */

/** Calibre ramené à nos mots : AV (avancé), INT (intermédiaire), REC (récréatif) ; sinon le calibre tel quel. */
export function tierOf(level: string | null | undefined): string | null {
  const l = String(level ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!l || l === "a preciser") return null;
  if (/^(av|avance|competitif|elite|aaa|aa|d1|p1|ligue 1|premiere)/.test(l)) return "AV";
  if (/^(int|intermediaire|d2|d3|a$|b$)/.test(l)) return "INT";
  if (/^(rec|recreatif|loisir)/.test(l)) return "REC";
  return String(level).trim();
}

export interface CategoryChip {
  gender: "filles" | "garcons" | "mixte" | null;
  /** « 2015 AV », « 2014-2015 INT », « 2016 » ; « À préciser » sans année. */
  label: string;
  /** Équipes de cette catégorie (lignes fusionnées). */
  count: number;
  sort: number;
}

/** Une pastille par catégorie (genre + années + calibre), les doublons fusionnés et comptés, filles d'abord puis par année. */
export function categoryChips(teams: Pick<OpponentTeamRow, "team_gender" | "team_birth_year" | "team_birth_year_to" | "team_level" | "team_count">[]): CategoryChip[] {
  const by = new Map<string, CategoryChip>();
  for (const t of teams) {
    const g = t.team_gender === "filles" || t.team_gender === "garcons" || t.team_gender === "mixte" ? t.team_gender : null;
    const y1 = t.team_birth_year;
    const y2 = t.team_birth_year_to && t.team_birth_year_to !== y1 ? t.team_birth_year_to : null;
    const years = y1 ? (y2 ? `${Math.min(y1, y2)}-${Math.max(y1, y2)}` : String(y1)) : null;
    const tier = tierOf(t.team_level);
    const label = years ? [years, tier].filter(Boolean).join(" ") : tier ? `Année à préciser ${tier}` : "À préciser";
    const key = `${g ?? "?"}|${label}`;
    const n = Math.max(1, Number(t.team_count) || 1);
    const c = by.get(key);
    if (c) c.count += n;
    else by.set(key, { gender: g, label, count: n, sort: (g === "filles" ? 0 : g === "garcons" ? 1 : 2) * 10000 + (y1 ?? 9999) });
  }
  return [...by.values()].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label, "fr"));
}

/* ── Carnet des clubs (JP et Christine, 16 déc. 2026) ──────────────── */

/** Le lien avec le club : « en discussion », « a déjà joué » ou « ne plus inviter ». */
export type ClubStatus = "discussion" | "a-joue" | "ne-plus-inviter";
export const CLUB_STATUSES: ClubStatus[] = ["discussion", "a-joue", "ne-plus-inviter"];
export const CLUB_STATUS_LABEL: Record<ClubStatus, string> = { discussion: "En discussion", "a-joue": "A déjà joué", "ne-plus-inviter": "Ne plus inviter" };

/** Une note d'échange : qui de chez nous a parlé à qui, quand, et ce qui a été dit. */
export interface ClubNote {
  id: string;
  /** Jour de l'échange (AAAA-MM-JJ). */
  on: string;
  /** Qui de chez nous (Christine, JP…). */
  by: string;
  /** À qui on a parlé au club. */
  withWho: string | null;
  text: string;
  /** Quand la note a été écrite. */
  at: string;
}

/** Une ligne du carnet (table match_clubs). */
export interface ClubBookRow {
  org_key: string;
  org_name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  status: ClubStatus | null;
  notes: ClubNote[] | null;
  created_at: string;
  /** Logo du club noté au carnet (une fiche d'équipe peut aussi en avoir un). */
  logo_url?: string | null;
  /** Entente « académie partenaire » (club-partners.ts). */
  partner?: { status?: string; partnerOnly?: boolean } | null;
  /** Place sur la carte des clubs (club-map-core.ts). */
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** A-t-il des filles ? Et ce qu'il est bon de savoir de lui (jamais un nom d'enfant). */
  girls?: GirlsLevel | null;
  info?: string | null;
  /** Académie privée (vide) ou club de la fédération. */
  kind?: ClubKind | null;
}

export interface ClubContact {
  name: string;
  email: string;
  phone: string;
  website: string;
}

/** Le club tel que le carnet le montre : l'adversaire + son contact, son statut et ses notes. */
export interface Club extends Opponent {
  /** Contact du carnet d'abord, sinon celui de la fiche remplie par le club. */
  contact: ClubContact;
  /** Statut affiché (calculé). */
  status: ClubStatus;
  /** Statut choisi à la main (null = jamais choisi). */
  statusSet: ClubStatus | null;
  /** Notes des échanges, la plus récente d'abord. */
  notes: ClubNote[];
  /** Le club est noté dans le carnet. */
  inBook: boolean;
  /** Le club a rempli sa fiche (au moins une équipe venue du formulaire). */
  filledForm: boolean;
  /** Ajouté pour nous référer des filles, pas pour un match : jamais dans les clubs à relancer pour un match. */
  partnerOnly: boolean;
  /** Où en est l'offre de partenariat (club-partners.ts) ; null = aucune. */
  partnerStatus: string | null;
  /** Sa place : choisie par nous, sinon connue par son site (KNOWN_PLACES). Sans lat/lng = pas encore sur la carte. */
  city: string | null;
  lat: number | null;
  lng: number | null;
  girls: GirlsLevel | null;
  info: string | null;
  /** Club de la fédération noté seulement pour la carte : ni match, ni discussion, ni partenariat. */
  federationOnly: boolean;
}

export interface RemovalFacts {
  bookings: number;
  reserved: boolean;
  openInvites: number;
  filledForm: boolean;
  partnerAccepted: boolean;
  partnerGirls: number;
}
/** Pourquoi un club ne peut pas être supprimé (JP, 26 déc. 2026) ; null = il peut l'être. Ce qui touche un paiement, un match
 *  ou une entente reste toujours : on archive, ou on met « Ne plus inviter ». */
export function removalBlock(f: RemovalFacts): string | null {
  if (f.bookings) return "Ce club a déjà réservé un match avec nous : son historique reste. Mets « Ne plus inviter », ou archive-le.";
  if (f.partnerAccepted || f.partnerGirls) return "Ce club est un partenaire, ou il nous a envoyé une fille : termine d'abord le partenariat dans Académies partenaires.";
  if (f.reserved) return "Une plage de match est réservée pour ce club : libère-la d'abord dans Plages et réservations.";
  if (f.openInvites) return "Une invitation de match est en cours avec ce club : arrête-la d'abord dans À faire aujourd'hui.";
  if (f.filledForm) return "Ce club a rempli sa propre fiche : archive-le plutôt, il sortira de la liste.";
  return null;
}

const blank = (v: string | null | undefined) => !String(v ?? "").trim();

/** « Ne plus inviter » l'emporte ; un club qui a joué contre nous (ou noté ainsi) « a déjà joué » ; sinon en discussion. */
export function clubStatus(stored: ClubStatus | null | undefined, played: boolean): ClubStatus {
  if (stored === "ne-plus-inviter") return stored;
  if (played || stored === "a-joue") return "a-joue";
  return "discussion";
}

/** Ce que la fiche remplie par le club ajoute au carnet : seulement les champs vides, jamais un champ déjà écrit. */
export function completeFromForm(row: Pick<ClubBookRow, "contact_name" | "contact_email" | "contact_phone">, form: { name?: string | null; email?: string | null; phone?: string | null }): Partial<Pick<ClubBookRow, "contact_name" | "contact_email" | "contact_phone">> {
  const patch: Partial<Pick<ClubBookRow, "contact_name" | "contact_email" | "contact_phone">> = {};
  if (blank(row.contact_name) && !blank(form.name)) patch.contact_name = String(form.name).trim();
  if (blank(row.contact_email) && String(form.email ?? "").includes("@")) patch.contact_email = String(form.email).trim();
  if (blank(row.contact_phone) && !blank(form.phone)) patch.contact_phone = String(form.phone).trim();
  return patch;
}

const sortNotes = (notes: ClubNote[] | null | undefined) => [...(notes ?? [])].sort((a, b) => (b.on + b.at).localeCompare(a.on + a.at));

/** Les adversaires + le carnet : un seul club par clé ; un club noté dans le carnet sans fiche apparaît quand même. */
export function mergeClubBook(opponents: Opponent[], book: ClubBookRow[]): Club[] {
  const byKey = new Map(book.map((r) => [r.org_key, r]));
  const out: Club[] = opponents.map((o) => toClub(o, byKey.get(o.key) ?? null));
  for (const r of book) {
    if (opponents.some((o) => o.key === r.org_key)) continue;
    const empty: Opponent = { key: r.org_key, name: r.org_name, logo: null, archived: false, teams: [], teamTotal: 0, contacts: [], matchesPaid: 0, paidCents: 0, lastMatch: null, nextMatch: null };
    out.push(toClub(empty, r));
  }
  return out.sort((a, b) => Number(Boolean(b.nextMatch)) - Number(Boolean(a.nextMatch)) || b.matchesPaid - a.matchesPaid || a.name.localeCompare(b.name, "fr"));
}

function toClub(o: Opponent, r: ClubBookRow | null): Club {
  const form = o.contacts.find((c) => c.email) ?? o.contacts[0] ?? { name: "", email: "", phone: "" };
  const contact: ClubContact = {
    name: String(r?.contact_name ?? "").trim() || form.name || "",
    email: String(r?.contact_email ?? "").trim() || form.email || "",
    phone: String(r?.contact_phone ?? "").trim() || form.phone || "",
    website: String(r?.website ?? "").trim()
  };
  const contacts = [...o.contacts];
  const known = r?.city || typeof r?.lat === "number" ? null : KNOWN_PLACES[o.key] ?? null;
  if (contact.email && !contacts.some((c) => c.email.toLowerCase() === contact.email.toLowerCase())) contacts.unshift({ name: contact.name, email: contact.email, phone: contact.phone });
  return {
    ...o,
    // Le nom écrit au carnet passe d'abord (c'est celui que Christine utilise).
    name: String(r?.org_name ?? "").trim() || o.name,
    logo: o.logo ?? r?.logo_url ?? null,
    contacts,
    contact,
    status: clubStatus(r?.status ?? null, Boolean(o.lastMatch)),
    statusSet: r?.status ?? null,
    notes: sortNotes(r?.notes),
    inBook: Boolean(r),
    filledForm: o.teams.some((t) => t.source !== "manuel"),
    // Noter ses catégories à la main n'en fait pas un adversaire ; remplir la fiche de match ou jouer, oui.
    partnerOnly: r?.partner?.partnerOnly === true && !o.teams.some((t) => t.source !== "manuel") && !o.matchesPaid && !o.nextMatch,
    partnerStatus: r?.partner ? r.partner.status ?? "a-proposer" : null,
    city: r?.city ?? known?.name ?? null,
    lat: r?.lat ?? known?.lat ?? null,
    lng: r?.lng ?? known?.lng ?? null,
    girls: r?.girls ?? null,
    info: String(r?.info ?? "").trim() || null,
    federationOnly: r?.kind === "federation" && !r.status && !r.partner && !o.teams.some((t) => t.source !== "manuel") && !o.matchesPaid && !o.nextMatch && !o.lastMatch
  };
}

/** Le club tel que la carte le montre : la même fiche que le carnet, rien de recopié. */
export function toMapInput(c: Club): MapClubInput {
  const note = c.notes[0];
  return {
    key: c.key,
    name: c.name,
    logo: c.logo,
    played: c.status === "a-joue",
    blocked: c.status === "ne-plus-inviter",
    partnerStatus: c.partnerStatus,
    partnerOnly: c.partnerOnly,
    federationOnly: c.federationOnly,
    lastMatch: c.lastMatch,
    nextMatch: c.nextMatch,
    city: c.city,
    lat: c.lat,
    lng: c.lng,
    teams: c.teams
      .filter((t) => !t.archived_at)
      .map((t) => ({ gender: t.team_gender === "filles" || t.team_gender === "garcons" || t.team_gender === "mixte" ? t.team_gender : null, from: t.team_birth_year, to: t.team_birth_year_to, tier: tierOf(t.team_level) })),
    chips: categoryChips(c.teams.filter((t) => !t.archived_at)).map((x) => `${x.gender ? `${GENDER_WORD[x.gender]} · ` : ""}${x.label}${x.count > 1 ? ` × ${x.count}` : ""}`),
    girls: c.girls,
    info: c.info,
    lastNote: note ? `${note.on.split("-").reverse().join("/")}, ${note.by} : ${note.text}` : null
  };
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T12:00:00Z`) - Date.parse(`${from.slice(0, 10)}T12:00:00Z`)) / 86400000);

export interface FollowUp {
  club: Club;
  /** Pourquoi le relancer, en mots simples. */
  reason: string;
  /** Dernier échange noté (AAAA-MM-JJ), ou null. */
  lastOn: string | null;
}

/** Les clubs à relancer : en discussion, sans match à venir, et sans échange noté depuis `days` jours (le plus vieux
 *  d'abord). Jamais un club archivé ou « ne plus inviter ». */
export function clubsToFollowUp(clubs: Club[], today: string, days = 7): FollowUp[] {
  const out: FollowUp[] = [];
  for (const c of clubs) {
    if (c.archived || c.partnerOnly || c.federationOnly || c.status !== "discussion" || c.nextMatch || c.name.startsWith("DÉMO")) continue;
    const lastOn = c.notes[0]?.on ?? null;
    if (lastOn && daysBetween(lastOn, today) < days) continue;
    const reason = lastOn
      ? `Dernier échange il y a ${daysBetween(lastOn, today)} jours`
      : c.filledForm
        ? "A rempli sa fiche, n'a pas encore réservé"
        : "Aucun échange noté";
    out.push({ club: c, reason, lastOn });
  }
  return out.sort((a, b) => (a.lastOn ?? "").localeCompare(b.lastOn ?? "") || a.club.name.localeCompare(b.club.name, "fr"));
}

/** Ajoute une note au fil, une seule fois : le même envoi reçu deux fois (site lent, deuxième essai) ne la double pas. */
export function appendNote(notes: ClubNote[] | null | undefined, note: ClubNote): ClubNote[] {
  const list = notes ?? [];
  return list.some((n) => n.id === note.id) ? list : [...list, note];
}

/** Les clubs en attente d'un retour (Christine, 23 déc. 2026 : « je me fais une liste à la main pour ne pas ajouter les
 *  mêmes deux fois ») : en discussion, sans match prévu. À faire d'abord, le plus vieil échange en premier ; ceux déjà
 *  notés aujourd'hui à la fin. */
export function awaitingReply(clubs: Club[], today: string): { club: Club; reason: string; doneToday: boolean }[] {
  return clubsToFollowUp(clubs, today, 0)
    .map(({ club, reason, lastOn }) => {
      const days = lastOn ? daysBetween(lastOn, today) : null;
      return { club, doneToday: days === 0, reason: days === 0 ? "Échange noté aujourd'hui" : days === 1 ? "Dernier échange hier" : reason };
    })
    .sort((a, b) => Number(a.doneToday) - Number(b.doneToday));
}

const foldName = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Pendant qu'on tape le nom d'un club : ceux déjà au carnet qui lui ressemblent. `same` = celui auquel le site
 *  rattacherait ce nom (même règle que l'enregistrement, `resolveClubKey`). */
export function lookAlikes<T extends { key: string; name: string }>(name: string, clubs: T[]): { same: T | null; others: T[] } {
  const typed = foldName(name);
  if (typed.length < 3) return { same: null, others: [] };
  const key = resolveClubKey(orgKey(name), name, clubs);
  const same = clubs.find((c) => c.key === key) ?? null;
  const tight = typed.replace(/ /g, "");
  const others = clubs.filter((c) => c !== same && foldName(c.name).replace(/ /g, "").includes(tight)).slice(0, 4);
  return { same, others };
}

/** Une note propre : texte obligatoire, jour valide (aujourd'hui sinon), noms coupés. */
export function normalizeNote(input: { on?: string | null; by?: string | null; withWho?: string | null; text?: string | null }, today: string, id: string, now: string): ClubNote | null {
  const text = String(input.text ?? "").trim().slice(0, 2000);
  if (!text) return null;
  const on = /^\d{4}-\d{2}-\d{2}$/.test(String(input.on ?? "")) && String(input.on) <= today ? String(input.on) : today;
  return { id, on, by: String(input.by ?? "").trim().slice(0, 60) || "Nous", withWho: String(input.withWho ?? "").trim().slice(0, 80) || null, text, at: now };
}

/** Site du club : ajoute https:// au besoin ; vide si ce n'est pas une adresse. */
export function cleanWebsite(v: string | null | undefined): string {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  return /^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(url) ? url : "";
}

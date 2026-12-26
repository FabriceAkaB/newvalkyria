import { randomBytes, randomUUID } from "node:crypto";

import { cityByName, nearestCity, type ClubKind, type GirlsLevel } from "@/lib/club-map-core";
import {
  appendNote,
  awayMatches,
  cleanWebsite,
  completeFromForm,
  groupOpponents,
  mergeClubBook,
  normalizeNote,
  removalBlock,
  type Club,
  type ClubBookRow,
  type ClubStatus,
  type McsGame,
  type Opponent
} from "@/lib/match-opponents";
import { logAudit } from "@/lib/audit-repo";
import { resolveOrgKey } from "@/lib/match-slots-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Adversaires et matchs à l'extérieur (JP, 27 nov. 2026). Règles : match-opponents.ts. */

function db() {
  return getSupabaseAdminClient() as any;
}

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

export async function getOpponents(): Promise<Opponent[]> {
  const [{ data: teams, error }, { data: bookings }, { data: planned }] = await Promise.all([
    db().from("match_team_profiles").select("*").order("created_at"),
    db().from("match_slot_bookings").select("org_key, org_name, status, price_cents, balance_due_cents, balance_paid_at, slot:match_slots(slot_date)"),
    db().from("match_slots").select("slot_date, planned_org_key").not("planned_org_key", "is", null).gte("slot_date", todayIso())
  ]);
  if (error) throw new Error(error.message);
  const list = groupOpponents(
    (teams ?? []) as any[],
    ((bookings ?? []) as any[]).map((b) => ({ ...b, slot_date: b.slot?.slot_date ?? null })),
    todayIso()
  );
  // Le club qui a confirmé sans avoir payé : son prochain match s'affiche aussi.
  for (const o of list) {
    const next = ((planned ?? []) as any[]).filter((s) => s.planned_org_key === o.key).map((s) => String(s.slot_date).slice(0, 10)).sort()[0];
    if (next && (!o.nextMatch || next < o.nextMatch)) o.nextMatch = next;
  }
  return list;
}

export interface ManualTeamInput {
  orgName: string;
  teamLabel: string;
  gender: "filles" | "garcons" | "mixte" | null;
  /** Null : club ajouté sans catégorie connue (« à préciser »). */
  birthYear: number | null;
  birthYearTo: number | null;
  level: string;
  players: number | null;
  count: number;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string | null;
}

/** Ajoute à la main une équipe d'un club (nouveau ou existant) : sa catégorie et combien d'équipes de cette catégorie. */
export async function addManualTeam(input: ManualTeamInput): Promise<void> {
  const { key } = await resolveOrgKey(input.orgName);
  if (!key) throw new Error("Nom du club invalide.");
  // Le contact du club, s'il n'est pas donné : celui déjà connu.
  const { data: known } = await db().from("match_team_profiles").select("contact_name, contact_email, contact_phone, logo_url").eq("org_key", key).order("created_at").limit(1);
  const book = await bookRow(key).catch(() => null);
  const k = (known ?? [])[0] ?? { contact_name: book?.contact_name, contact_email: book?.contact_email, contact_phone: book?.contact_phone };
  const { error } = await db()
    .from("match_team_profiles")
    .insert({
      org_name: input.orgName.trim(),
      org_key: key,
      team_label: input.teamLabel.trim() || (input.birthYear ? `${input.gender === "garcons" ? "G" : "F"}${input.birthYear}` : "Équipes à préciser"),
      team_gender: input.gender,
      team_birth_year: input.birthYear,
      team_birth_year_to: input.birthYear ? input.birthYearTo ?? input.birthYear : null,
      team_level: input.level.trim() || "À préciser",
      team_players: input.players,
      team_count: Math.max(1, Math.min(20, Math.round(input.count) || 1)),
      contact_name: input.contactName.trim() || k.contact_name || "",
      contact_email: input.contactEmail.trim() || k.contact_email || "",
      contact_phone: input.contactPhone.trim() || k.contact_phone || "",
      notes: input.notes?.trim() || null,
      logo_url: k.logo_url ?? null,
      source: "manuel",
      access_token: randomBytes(24).toString("hex")
    });
  if (error) throw new Error(error.message);
}

/** Change le nombre d'équipes d'une catégorie, ses joueurs ou son calibre. */
export async function updateTeam(id: string, patch: { count?: number; players?: number | null; level?: string; notes?: string | null }): Promise<void> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.count !== undefined) row.team_count = Math.max(1, Math.min(20, Math.round(patch.count) || 1));
  if (patch.players !== undefined) row.team_players = patch.players;
  if (patch.level !== undefined) row.team_level = patch.level.trim() || "À préciser";
  if (patch.notes !== undefined) row.notes = patch.notes?.trim() || null;
  const { error } = await db().from("match_team_profiles").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Retire une équipe ajoutée à la main (jamais une équipe qui a rempli le formulaire ou réservé). */
export async function removeManualTeam(id: string): Promise<void> {
  const { data: t } = await db().from("match_team_profiles").select("source").eq("id", id).maybeSingle();
  if (!t) throw new Error("Équipe introuvable.");
  if (t.source !== "manuel") throw new Error("Cette équipe a rempli le formulaire : archivez le club plutôt.");
  const { data: used } = await db().from("match_slot_bookings").select("id").eq("team_profile_id", id).limit(1);
  if ((used ?? []).length) throw new Error("Cette équipe a déjà réservé : archivez le club plutôt.");
  const { error } = await db().from("match_team_profiles").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Archive (ou ressort des archives) toutes les équipes d'un club. */
export async function setOpponentArchived(key: string, archived: boolean): Promise<void> {
  const { error } = await db().from("match_team_profiles").update({ archived_at: archived ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("org_key", key);
  if (error) throw new Error(error.message);
}

/** Supprime un club ajouté par nous : sa ligne du carnet, ses équipes entrées à la main, sa place sur la carte (JP, 26 déc. 2026).
 *  Une copie complète reste d'abord dans le journal d'audit pour pouvoir le remettre. Refaire l'envoi ne change rien. */
export async function removeClub(key: string, actor: { role: string; label: string }): Promise<void> {
  const read = async (q: PromiseLike<{ data: any[] | null; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data ?? [];
  };
  const [book, teams, bookings, slots, invites] = await Promise.all([
    read(db().from("match_clubs").select("*").eq("org_key", key)),
    read(db().from("match_team_profiles").select("*").eq("org_key", key)),
    read(db().from("match_slot_bookings").select("id").eq("org_key", key).limit(1)),
    read(db().from("match_slots").select("id").eq("planned_org_key", key).limit(1)),
    read(db().from("match_slot_invites").select("id, status").eq("org_key", key))
  ]);
  if (!book.length && !teams.length) return;
  const ids = teams.map((t) => t.id);
  const code = book[0]?.partner_code as string | null | undefined;
  const [byTeam, girls, leads] = await Promise.all([
    ids.length ? read(db().from("match_slot_bookings").select("id").in("team_profile_id", ids).limit(1)) : [],
    code ? read(db().from("registrations").select("id").eq("partner_code", code).limit(1)) : [],
    code ? read(db().from("trial_prospects").select("id").eq("partner_code", code).limit(1)) : []
  ]);
  const why = removalBlock({
    bookings: bookings.length + byTeam.length,
    reserved: slots.length > 0,
    openInvites: invites.filter((i) => ["envoyee", "en-attente"].includes(i.status)).length,
    filledForm: teams.some((t) => t.source !== "manuel"),
    partnerAccepted: book[0]?.partner?.status === "accepte",
    partnerGirls: girls.length + leads.length
  });
  if (why) throw new Error(why);
  await logAudit({ actorRole: actor.role, actorLabel: actor.label, action: "match_club_remove", entityType: "match_club", entityId: key, entityLabel: book[0]?.org_name ?? teams[0]?.org_name ?? key, before: { club: book[0] ?? null, teams }, after: null });
  const run = async (q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q;
    if (error) throw new Error(error.message);
  };
  // Une vieille invitation ne relance jamais un club supprimé.
  await run(db().from("match_slot_invites").update({ status: "annulee" }).eq("org_key", key).eq("status", "expiree"));
  if (ids.length) await run(db().from("match_team_profiles").delete().in("id", ids).eq("source", "manuel"));
  await run(db().from("match_clubs").delete().eq("org_key", key));
  await run(db().from("team_tasks").update({ status: "fait", done_at: new Date().toISOString(), done_note: "Club supprimé du carnet" }).in("ref", ["reponse", "part", "suivi", "relance", "message", "garantie"].map((k) => `partenariat-${k}:${key}`)).in("status", ["a_faire", "en_cours"]));
}

/** Les matchs de nos équipes dans MonClubSportif qui ne sont sur aucune plage du site (à l'extérieur, ou ajoutés
 *  directement dans MonClubSportif), à venir. */
export async function getAwayMatches(): Promise<McsGame[]> {
  const today = todayIso();
  const [{ data: events }, { data: teams }, { data: slots }] = await Promise.all([
    db().from("mcs_events").select("team_id, event_date, start_time, end_time, title, location, type").gte("event_date", today).in("type", ["Match", "Tournoi"]),
    db().from("mcs_teams").select("id, name"),
    db().from("match_slots").select("slot_date, start_time").gte("slot_date", today)
  ]);
  const name = new Map(((teams ?? []) as any[]).map((t) => [t.id, t.name as string]));
  // « Vendredi Solo » est l'horaire personnel de JP (futsal à St-Gabriel, FC Elevate) : pas des matchs de l'académie.
  const personal = new Set(((teams ?? []) as any[]).filter((t) => /solo/i.test(String(t.name))).map((t) => t.id));
  const games: McsGame[] = ((events ?? []) as any[]).filter((e) => !personal.has(e.team_id)).map((e) => ({ date: String(e.event_date).slice(0, 10), start: e.start_time ?? null, end: e.end_time ?? null, team: name.get(e.team_id) ?? "", title: String(e.title ?? ""), location: e.location ?? null, type: e.type ?? null }));
  // Un même match peut être dans deux calendriers (ex. JP assigné partout) : une ligne par équipe, jour et heure.
  const seen = new Set<string>();
  return awayMatches(games, (slots ?? []) as any[], today).filter((g) => {
    const k = `${g.team}|${g.date}|${g.start}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/* ── Carnet des clubs (JP et Christine, 16 déc. 2026) ──────────────── */

/** Le carnet tel qu'écrit (vide si la table n'existe pas encore). */
export async function getClubBook(): Promise<ClubBookRow[]> {
  const { data, error } = await db().from("match_clubs").select("*");
  if (error) return [];
  return (data ?? []) as ClubBookRow[];
}

/** Chaque club adverse (fiche remplie, équipes ajoutées à la main, réservations, carnet) : un seul par clé. */
export async function getClubs(): Promise<Club[]> {
  const [opponents, book] = await Promise.all([getOpponents(), getClubBook()]);
  return mergeClubBook(opponents, book);
}

/** Le nom du club pour une clé : carnet, sinon fiche, sinon réservation. */
async function nameOf(key: string): Promise<string | null> {
  const [{ data: b }, { data: t }, { data: k }] = await Promise.all([
    db().from("match_clubs").select("org_name").eq("org_key", key).maybeSingle(),
    db().from("match_team_profiles").select("org_name").eq("org_key", key).order("created_at").limit(1),
    db().from("match_slot_bookings").select("org_name").eq("org_key", key).limit(1)
  ]);
  return b?.org_name ?? (t ?? [])[0]?.org_name ?? (k ?? [])[0]?.org_name ?? null;
}

async function bookRow(key: string): Promise<ClubBookRow | null> {
  const { data } = await db().from("match_clubs").select("*").eq("org_key", key).maybeSingle();
  return (data as ClubBookRow | null) ?? null;
}

const todayMtl = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

export interface ClubInput {
  orgName: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  status?: ClubStatus | null;
  note?: string;
  /** Identifiant de la note choisi par l'écran : le même envoi reçu deux fois ne la double pas. */
  noteId?: string;
  actor: string;
}

/** Ajoute un club au carnet. Un club déjà connu (même écrit autrement : « ESM » = « Académie E.S.M. Canada ») n'est
 *  jamais créé en double : ses champs vides sont complétés et la note s'ajoute à son fil. */
export async function addClub(input: ClubInput): Promise<{ key: string; name: string; existed: boolean }> {
  const { key } = await resolveOrgKey(input.orgName);
  if (!key) throw new Error("Nom du club invalide.");
  const known = await nameOf(key);
  const row = await bookRow(key);
  const email = String(input.contactEmail ?? "").trim();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Courriel invalide.");
  const now = new Date().toISOString();
  const note = input.note ? normalizeNote({ text: input.note, by: input.actor }, todayMtl(), input.noteId ?? randomUUID(), now) : null;
  const fresh = {
    contact_name: String(input.contactName ?? "").trim() || null,
    contact_email: email || null,
    contact_phone: String(input.contactPhone ?? "").trim() || null,
    website: cleanWebsite(input.website) || null
  };
  if (row) {
    const patch: Record<string, unknown> = { updated_at: now };
    for (const [k, v] of Object.entries(fresh)) if (v && !String((row as any)[k] ?? "").trim()) patch[k] = v;
    if (input.status && !row.status) patch.status = input.status;
    // Une académie connue pour le partenariat qu'on ajoute aussi comme adversaire : on peut maintenant l'inviter.
    if (input.status && row.partner?.partnerOnly) patch.partner = { ...row.partner, partnerOnly: false };
    if (note) patch.notes = appendNote(row.notes, note);
    const { error } = await db().from("match_clubs").update(patch).eq("org_key", key);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await db().from("match_clubs").insert({ org_key: key, org_name: known ?? input.orgName.trim(), ...fresh, status: input.status ?? null, notes: note ? [note] : [], created_by: input.actor });
    if (error) throw new Error(error.message);
  }
  return { key, name: known ?? input.orgName.trim(), existed: Boolean(known) };
}

/** Change le contact du club (ce que Christine écrit remplace l'ancien contact du carnet). */
export async function updateClubContact(key: string, patch: { contactName: string; contactEmail: string; contactPhone: string; website: string }, actor: string): Promise<void> {
  const email = patch.contactEmail.trim();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Courriel invalide.");
  const site = patch.website.trim();
  if (site && !cleanWebsite(site)) throw new Error("Adresse du site invalide (ex. esmcanada.ca).");
  const fields = { contact_name: patch.contactName.trim() || null, contact_email: email || null, contact_phone: patch.contactPhone.trim() || null, website: cleanWebsite(site) || null, updated_at: new Date().toISOString() };
  await upsertRow(key, fields, actor);
}

async function upsertRow(key: string, fields: Record<string, unknown>, actor: string): Promise<void> {
  if (await bookRow(key)) {
    const { error } = await db().from("match_clubs").update(fields).eq("org_key", key);
    if (error) throw new Error(error.message);
    return;
  }
  const name = await nameOf(key);
  if (!name) throw new Error("Club introuvable.");
  const { error } = await db().from("match_clubs").insert({ org_key: key, org_name: name, notes: [], created_by: actor, ...fields });
  if (error) throw new Error(error.message);
}

/** Place le club sur la carte : une ville de la liste donne sa position ; un endroit touché sur la carte prend le nom de
 *  la ville la plus proche. Une ville inconnue est gardée en mots, et le club attend dans « À placer ». */
export async function setClubPlace(key: string, place: { city: string; lat: number | null; lng: number | null }, actor: string): Promise<void> {
  const touched = place.lat !== null && place.lng !== null;
  const found = touched ? null : cityByName(place.city);
  const city = place.city.trim() || (touched ? nearestCity({ lat: place.lat!, lng: place.lng! })?.name ?? null : null);
  if (!city && !touched) throw new Error("Choisissez une ville ou touchez la carte.");
  await upsertRow(key, { city: found?.name ?? city, lat: touched ? place.lat : found?.lat ?? null, lng: touched ? place.lng : found?.lng ?? null, updated_at: new Date().toISOString() }, actor);
}

/** A-t-il des filles, et ce qu'il est bon de savoir : la même info au carnet, sur la carte et chez les partenaires. */
export async function setClubInfo(key: string, input: { girls: GirlsLevel | null; info: string }, actor: string): Promise<void> {
  await upsertRow(key, { girls: input.girls, info: input.info.trim().slice(0, 500) || null, updated_at: new Date().toISOString() }, actor);
}

/** Académie privée ou club de la fédération. */
export async function setClubKind(key: string, kind: ClubKind, actor: string): Promise<void> {
  await upsertRow(key, { kind, updated_at: new Date().toISOString() }, actor);
}

/** Le statut du lien avec le club (null = calculé : « a déjà joué » s'il a joué, sinon en discussion). */
export async function setClubStatus(key: string, status: ClubStatus | null, actor: string): Promise<void> {
  await upsertRow(key, { status, updated_at: new Date().toISOString() }, actor);
}

/** Ajoute une note d'échange datée au fil du club. */
export async function addClubNote(key: string, input: { on?: string; withWho?: string; text: string; noteId?: string }, actor: string): Promise<void> {
  const note = normalizeNote({ ...input, by: actor }, todayMtl(), input.noteId ?? randomUUID(), new Date().toISOString());
  if (!note) throw new Error("Écrivez ce qui a été dit.");
  const row = await bookRow(key);
  await upsertRow(key, { notes: appendNote(row?.notes, note), updated_at: new Date().toISOString() }, actor);
}

/** Retire une note (erreur de saisie). */
export async function removeClubNote(key: string, id: string): Promise<void> {
  const row = await bookRow(key);
  if (!row) return;
  const { error } = await db().from("match_clubs").update({ notes: (row.notes ?? []).filter((n) => n.id !== id), updated_at: new Date().toISOString() }).eq("org_key", key);
  if (error) throw new Error(error.message);
}

/** Le club remplit sa fiche : les champs vides de son carnet se complètent (rien n'est écrasé). */
export async function completeClubFromForm(key: string, form: { name?: string | null; email?: string | null; phone?: string | null }): Promise<void> {
  const row = await bookRow(key);
  if (!row) return;
  const patch = completeFromForm(row, form);
  if (!Object.keys(patch).length) return;
  await db().from("match_clubs").update({ ...patch, updated_at: new Date().toISOString() }).eq("org_key", key);
}

import { resolveClubKey } from "@/lib/match-faces-core";
import { canPaySlots, checkEligibility, expandDoubles, reservationLabel, reservationReminderDue, reservedFor, type CategoryRule, type SlotGender, type TeamGender } from "@/lib/match-slots-core";
import { getSlotConflicts } from "@/lib/mcs-teams-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

/** Nombre maximal de plages qu'une même équipe peut réserver (règle automatique). */
export const MAX_SLOTS_PER_TEAM = 2;
export const MATCH_RESERVATION_MINUTES = 30;

export interface MatchSlot {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  location: string;
  field_label: string | null;
  /** Acompte payé en ligne pour réserver la plage. */
  price_cents: number;
  /** Solde payable le jour du match. */
  balance_due_cents: number;
  match_format: string | null;
  /** Adversaire annoncé (ex. « New Valkyria U12 féminin (2014) »). */
  opponent: string | null;
  allowed_gender: SlotGender;
  birth_year_min: number | null;
  birth_year_max: number | null;
  restriction_note: string | null;
  /** Catégories admises (genre + années) ; remplace les colonnes simples quand elle est remplie. */
  allowed_categories: CategoryRule[] | null;
  /** Précision positive (p. ex. « Équipe 2014 recherchée »). */
  preferred_note: string | null;
  /** Les équipes non admissibles d'office peuvent faire une demande à approuver. */
  allow_requests: boolean;
  /** Deux plages (ou plus) partageant ce code forment une double cédule, réservée en bloc. */
  double_group: string | null;
  active: boolean;
  notes: string | null;
  /** En attente (JP, 27 nov. 2026) : retenue (discussion avec un club), plus offerte sur la page des clubs ; seul le
   *  lien de paiement direct la vend encore. */
  on_hold?: boolean;
  hold_note?: string | null;
  /** Club confirmé sans avoir payé, ou invité en ce moment (sa clé au carnet). */
  planned_org_key?: string | null;
  /** « Réservée pour un club » (JP, 16 déc. 2026) : avec planned_org_key, seul ce club peut payer. */
  reserved_at?: string | null;
  reserved_by?: string | null;
  reserved_until?: string | null;
  reserved_reminder_at?: string | null;
}

export interface MatchBooking {
  id: string;
  slot_id: string;
  org_name: string;
  org_key: string;
  team_label: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  notes: string | null;
  status: "pending" | "paid" | "cancelled";
  price_cents: number;
  balance_due_cents: number;
  balance_paid_at: string | null;
  team_gender: TeamGender | null;
  team_birth_year: number | null;
  team_birth_year_to: number | null;
  team_level: string | null;
  team_players: number | null;
  team_profile_id: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  reservation_expires_at: string | null;
  confirmation_sent_at: string | null;
  cancelled_reason: string | null;
  created_at: string;
}

export { TEAM_LEVELS } from "@/lib/match-slots-core";

export interface MatchTeamProfile {
  id: string;
  org_name: string;
  org_key: string;
  team_label: string;
  team_gender: TeamGender;
  team_birth_year: number;
  /** Groupe de deux années (ex. 2014-2015) : année la plus récente ; nul = une seule année. */
  team_birth_year_to: number | null;
  team_level: string;
  team_players: number | null;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  notes: string | null;
  /** Lien personnel : /prive/matchs?equipe=<access_token> — l'équipe n'a pas à refaire le formulaire. */
  access_token: string;
  /** Logo du club (le même pour toutes ses équipes), ajouté par JP dans l'admin. */
  logo_url?: string | null;
  created_at: string;
}

export interface TeamProfileInput {
  orgName: string;
  teamLabel: string;
  teamGender: TeamGender;
  teamBirthYear: number;
  teamBirthYearTo: number | null;
  teamLevel: string;
  teamPlayers: number | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string | null;
}

/** La clé du club qu'un nom désigne : celle d'un club déjà connu (même écrit autrement : « ESM » = « E.S.M. Canada »,
 *  `resolveClubKey`), sinon une nouvelle. Le logo déjà connu du club suit. JP, 8 déc. 2026. */
export async function resolveOrgKey(name: string): Promise<{ key: string; logo: string | null }> {
  const raw = orgKey(name);
  if (!raw) return { key: "", logo: null };
  const [{ data }, { data: book }] = await Promise.all([
    db().from("match_team_profiles").select("org_key, org_name, logo_url").order("created_at"),
    // Les clubs notés au carnet avant d'avoir rempli leur fiche (Christine, 16 déc. 2026) : la fiche s'y rattache.
    db().from("match_clubs").select("org_key, org_name").then((r: any) => r, () => ({ data: [] }))
  ]);
  const rows = (data ?? []) as { org_key: string; org_name: string; logo_url: string | null }[];
  const known = [...rows.map((r) => ({ key: r.org_key, name: r.org_name })), ...((book ?? []) as { org_key: string; org_name: string }[]).map((r) => ({ key: r.org_key, name: r.org_name }))];
  const key = resolveClubKey(raw, name, known) ?? raw;
  return { key, logo: rows.find((r) => r.org_key === key && r.logo_url)?.logo_url ?? null };
}

/** Enregistre (ou met à jour) le formulaire « Votre équipe » : étape obligatoire avant de choisir une plage. */
export async function saveTeamProfile(input: TeamProfileInput): Promise<MatchTeamProfile> {
  const { key, logo } = await resolveOrgKey(input.orgName);
  if (!key) throw new MatchConflictError("Nom d'organisation invalide.");
  const email = input.contactEmail.trim();
  const { data: existing } = await db()
    .from("match_team_profiles")
    .select("id")
    .ilike("contact_email", email)
    .eq("org_key", key)
    .eq("team_gender", input.teamGender)
    .eq("team_birth_year", input.teamBirthYear)
    .eq("team_birth_year_to", input.teamBirthYearTo ?? input.teamBirthYear)
    .ilike("team_label", input.teamLabel.trim())
    .maybeSingle();
  const row = {
    org_name: input.orgName,
    org_key: key,
    team_label: input.teamLabel,
    team_gender: input.teamGender,
    team_birth_year: input.teamBirthYear,
    team_birth_year_to: input.teamBirthYearTo ?? input.teamBirthYear,
    team_level: input.teamLevel,
    team_players: input.teamPlayers,
    contact_name: input.contactName,
    contact_email: email,
    contact_phone: input.contactPhone,
    notes: input.notes,
    ...(logo ? { logo_url: logo } : {}),
    updated_at: new Date().toISOString()
  };
  const q = existing?.id ? db().from("match_team_profiles").update(row).eq("id", existing.id) : db().from("match_team_profiles").insert(row);
  const { data, error } = await q.select("*").single();
  if (error) throw new Error(error.message);
  // Le club était noté au carnet : sa fiche complète les champs vides du carnet, sans rien écraser.
  await import("@/lib/match-opponents-repo").then((m) => m.completeClubFromForm(key, { name: input.contactName, email: email, phone: input.contactPhone })).catch(() => null);
  return data as MatchTeamProfile;
}

export async function getTeamProfileByToken(token: string): Promise<MatchTeamProfile | null> {
  if (!/^[a-f0-9]{30,64}$/i.test(token)) return null;
  const { data } = await db().from("match_team_profiles").select("*").eq("access_token", token).maybeSingle();
  return (data as MatchTeamProfile | null) ?? null;
}

export async function getTeamProfile(id: string): Promise<MatchTeamProfile | null> {
  const { data } = await db().from("match_team_profiles").select("*").eq("id", id).maybeSingle();
  return (data as MatchTeamProfile | null) ?? null;
}

export async function getAllTeamProfiles(): Promise<MatchTeamProfile[]> {
  const { data, error } = await db().from("match_team_profiles").select("*").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as MatchTeamProfile[];
}

export function orgKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(academie|academy|club|soccer|football|fc|de|du|des|la|le|les|u\d+)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");
}

/** Libère les réservations dont le délai de paiement est dépassé. */
async function expireStale(): Promise<void> {
  await db()
    .from("match_slot_bookings")
    .update({ status: "cancelled", cancelled_reason: "Paiement non complété (délai dépassé)", reservation_expires_at: null, updated_at: new Date().toISOString() })
    .eq("status", "pending")
    .lt("reservation_expires_at", new Date().toISOString());
}

/** Plages de match avec leur disponibilité. Une plage où l'équipe Valkyria du même âge a déjà un événement dans
 *  MonClubSportif n'est pas disponible (`mcsConflict` dit pourquoi) : on ne vend jamais un match impossible à jouer. */
export async function getSlotsWithAvailability(options: { includeInactive?: boolean; includePast?: boolean } = {}): Promise<(MatchSlot & { available: boolean; mcsConflict: string | null; openForDirect: boolean })[]> {
  await expireStale();
  const supabase = db();
  const today = new Date().toISOString().slice(0, 10);
  let q = supabase.from("match_slots").select("*").order("slot_date").order("start_time");
  if (!options.includeInactive) q = q.eq("active", true);
  if (!options.includePast) q = q.gte("slot_date", today);
  const { data: slots, error } = await q;
  if (error) throw new Error(error.message);
  const { data: taken } = await supabase.from("match_slot_bookings").select("slot_id").in("status", ["pending", "paid"]);
  const takenSet = new Set((taken ?? []).map((t: any) => t.slot_id));
  const free = ((slots ?? []) as MatchSlot[]).filter((s) => !takenSet.has(s.id));
  const conflicts = await getSlotConflicts(free as any[]).catch(() => new Map());
  return ((slots ?? []) as MatchSlot[]).map((s) => {
    const c = conflicts.get(s.id);
    const mcsConflict = c ? `${c.team} a déjà « ${c.event.title} » (${c.event.start ?? "toute la journée"}) dans MonClubSportif` : null;
    // `openForDirect` : libre pour le lien de paiement direct, même « en attente ».
    return { ...s, available: !takenSet.has(s.id) && !c && !s.on_hold, openForDirect: !takenSet.has(s.id) && !c, mcsConflict };
  });
}

/** Plages déjà actives (payées ou en cours de paiement) pour une équipe : même nom
 *  d'organisation OU même courriel de contact — impossible de contourner la règle. */
export async function countActiveForTeam(key: string, email: string): Promise<number> {
  await expireStale();
  const { data, error } = await db()
    .from("match_slot_bookings")
    .select("id, slot_id, org_key, contact_email")
    .in("status", ["pending", "paid"])
    .or(`org_key.eq.${key},contact_email.ilike.${email.trim()}`);
  if (error) throw new Error(error.message);
  // Seuls les matchs à venir comptent : un club qui a déjà joué chez nous peut réserver ses prochains
  // (déc. 2026 : Atlhetic club Montréal bloqué par ses 2 matchs de novembre).
  const slotIds = Array.from(new Set((data ?? []).map((b: any) => b.slot_id).filter(Boolean)));
  if (slotIds.length === 0) return 0;
  const today = new Date().toISOString().slice(0, 10);
  const { data: upcoming, error: e2 } = await db().from("match_slots").select("id").in("id", slotIds).gte("slot_date", today);
  if (e2) throw new Error(e2.message);
  const live = new Set((upcoming ?? []).map((s: any) => s.id));
  return (data ?? []).filter((b: any) => live.has(b.slot_id)).length;
}

export class MatchConflictError extends Error {}

export interface ReserveInput {
  slotIds: string[];
  orgName: string;
  teamLabel: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  teamGender: TeamGender;
  teamBirthYear: number;
  teamBirthYearTo?: number | null;
  /** Formulaire « Votre équipe » rempli au préalable (obligatoire). */
  profileId: string;
  notes: string | null;
  /** Lien de paiement direct de l'académie (clé vérifiée par l'appelant) : cette plage et sa double cédule
   *  peuvent être payées même hors de la catégorie d'âge prévue. */
  directSlotId?: string | null;
}

/** Réserve 1 ou 2 plages d'un coup (une double cédule se réserve toujours en bloc).
 *  Toutes les règles sont vérifiées côté serveur : plage existante/active/libre,
 *  admissibilité de la catégorie de l'équipe, 2 plages maximum par équipe, jamais de doublon. */
export async function reserveSlots(input: ReserveInput): Promise<{ bookings: MatchBooking[]; slots: MatchSlot[]; totalCents: number; depositCents: number; balanceCents: number }> {
  let slotIds = Array.from(new Set(input.slotIds));
  if (slotIds.length === 0) throw new MatchConflictError("Choisissez au moins une plage.");

  // Le formulaire de l'équipe doit exister et correspondre à la catégorie/au contact de la demande.
  const profile = await getTeamProfile(input.profileId);
  if (
    !profile ||
    profile.team_gender !== input.teamGender ||
    profile.team_birth_year !== input.teamBirthYear ||
    (profile.team_birth_year_to ?? profile.team_birth_year) !== (input.teamBirthYearTo ?? input.teamBirthYear) ||
    profile.contact_email.trim().toLowerCase() !== input.contactEmail.trim().toLowerCase()
  ) {
    throw new MatchConflictError("Remplissez d'abord le formulaire de votre équipe avant de choisir une plage.");
  }

  // Double cédule : on ajoute automatiquement l'autre moitié du bloc.
  {
    const { data: picked, error: pickErr } = await db().from("match_slots").select("id, double_group").in("id", slotIds);
    if (pickErr) throw new Error(pickErr.message);
    const groups = Array.from(new Set((picked ?? []).map((p: any) => p.double_group).filter(Boolean)));
    if (groups.length > 0) {
      const { data: siblings } = await db().from("match_slots").select("id, double_group").in("double_group", groups);
      slotIds = expandDoubles(slotIds, [...(picked ?? []), ...(siblings ?? [])]);
    }
  }
  if (slotIds.length > MAX_SLOTS_PER_TEAM) throw new MatchConflictError(`Une équipe ne peut réserver que ${MAX_SLOTS_PER_TEAM} plages (une double cédule compte pour 2).`);

  const key = profile.org_key || orgKey(input.orgName);
  if (!key) throw new MatchConflictError("Nom d'organisation invalide.");
  const already = await countActiveForTeam(key, input.contactEmail);
  if (already + slotIds.length > MAX_SLOTS_PER_TEAM) {
    throw new MatchConflictError(
      already === 0
        ? `Une équipe ne peut réserver que ${MAX_SLOTS_PER_TEAM} plages.`
        : `Votre équipe a déjà ${already} plage${already > 1 ? "s" : ""} réservée${already > 1 ? "s" : ""} : la limite est de ${MAX_SLOTS_PER_TEAM} par équipe.`
    );
  }

  const { data: approvedReqs } = await db().from("match_slot_requests").select("slot_id").eq("profile_id", profile.id).eq("status", "approved");
  const approvedSlotIds = new Set<string>((approvedReqs ?? []).map((r: any) => r.slot_id));
  const { data: slots, error } = await db().from("match_slots").select("*").in("id", slotIds);
  const directIds = new Set<string>();
  if (input.directSlotId) {
    const direct = (slots ?? []).find((s: any) => s.id === input.directSlotId);
    for (const s of (slots ?? []) as MatchSlot[]) if (s.id === input.directSlotId || (direct?.double_group && s.double_group === direct.double_group)) directIds.add(s.id);
    for (const id of directIds) approvedSlotIds.add(id);
  }
  if (error) throw new Error(error.message);
  const today = new Date().toISOString().slice(0, 10);
  if ((slots ?? []).length !== slotIds.length) throw new MatchConflictError("Une des plages n'existe plus.");
  // Plage « réservée pour un club » : seul ce club peut la payer, par n'importe quel chemin (JP, 16 déc. 2026).
  // Pour lui, la réservation vaut le lien direct (plage en attente, catégorie approuvée).
  {
    const reservedKeys = Array.from(new Set((slots as MatchSlot[]).map((s) => reservedFor(s as any)).filter((k): k is string => Boolean(k))));
    if (reservedKeys.length) {
      const allowed = canPaySlots(slots as any[], { orgKey: key, email: input.contactEmail }, await clubEmails(reservedKeys));
      if (!allowed.ok) throw new MatchConflictError(allowed.reason);
      for (const s of slots as MatchSlot[]) if (reservedFor(s as any)) {
        directIds.add(s.id);
        approvedSlotIds.add(s.id);
      }
    }
  }
  for (const s of slots as MatchSlot[]) {
    // Une plage masquée ne se paie que par le lien direct de l'académie.
    if (((!s.active || s.on_hold) && !directIds.has(s.id)) || s.slot_date < today) throw new MatchConflictError("Une des plages n'est plus offerte.");
    const elig = checkEligibility(s, { gender: input.teamGender, birthYear: input.teamBirthYear, birthYearTo: input.teamBirthYearTo ?? input.teamBirthYear, level: profile.team_level });
    // Une équipe non admissible d'office peut réserver si sa demande pour cette plage a été approuvée.
    if (!elig.ok && approvedSlotIds.has(s.id)) continue;
    if (!elig.ok) throw new MatchConflictError(`${new Date(s.slot_date + "T12:00:00").toLocaleDateString("fr-CA", { day: "numeric", month: "long" })}, ${s.start_time} : ${elig.reason}`);
  }

  const created: MatchBooking[] = [];
  const expires = new Date(Date.now() + MATCH_RESERVATION_MINUTES * 60_000).toISOString();
  for (const s of slots as MatchSlot[]) {
    const { data, error: insErr } = await db()
      .from("match_slot_bookings")
      .insert({
        slot_id: s.id,
        org_name: input.orgName,
        org_key: key,
        team_label: input.teamLabel,
        contact_name: input.contactName,
        contact_email: input.contactEmail,
        contact_phone: input.contactPhone,
        notes: input.notes,
        status: "pending",
        price_cents: s.price_cents,
        balance_due_cents: s.balance_due_cents,
        team_gender: input.teamGender,
        team_birth_year: input.teamBirthYear,
        team_birth_year_to: input.teamBirthYearTo ?? input.teamBirthYear,
        team_level: profile.team_level,
        team_players: profile.team_players,
        team_profile_id: profile.id,
        reservation_expires_at: expires
      })
      .select("*")
      .single();
    if (insErr) {
      // Conflit : quelqu'un vient de prendre la plage — on libère celles déjà prises dans ce lot.
      if (created.length) await db().from("match_slot_bookings").update({ status: "cancelled", cancelled_reason: "Lot annulé (conflit)" }).in("id", created.map((b) => b.id));
      if (insErr.code === "23505") throw new MatchConflictError("Une des plages vient d'être réservée par une autre équipe.");
      throw new Error(insErr.message);
    }
    created.push(data as MatchBooking);
  }

  // Course entre deux demandes de la même équipe : on revérifie après insertion.
  const after = await countActiveForTeam(key, input.contactEmail);
  if (after > MAX_SLOTS_PER_TEAM) {
    await db().from("match_slot_bookings").update({ status: "cancelled", cancelled_reason: "Limite de plages par équipe dépassée" }).in("id", created.map((b) => b.id));
    throw new MatchConflictError(`Une équipe ne peut réserver que ${MAX_SLOTS_PER_TEAM} plages.`);
  }

  const depositCents = created.reduce((n, b) => n + b.price_cents, 0);
  const balanceCents = created.reduce((n, b) => n + b.balance_due_cents, 0);
  return { bookings: created, slots: slots as MatchSlot[], totalCents: depositCents, depositCents, balanceCents };
}

export async function setBookingsCheckoutSession(ids: string[], sessionId: string): Promise<void> {
  const { error } = await db().from("match_slot_bookings").update({ stripe_checkout_session_id: sessionId, updated_at: new Date().toISOString() }).in("id", ids);
  if (error) throw new Error(error.message);
}

export async function cancelBookings(ids: string[], reason: string): Promise<void> {
  await db()
    .from("match_slot_bookings")
    .update({ status: "cancelled", cancelled_reason: reason, reservation_expires_at: null, updated_at: new Date().toISOString() })
    .in("id", ids);
}

export async function markBookingsPaid(sessionId: string, paymentIntentId: string | undefined): Promise<(MatchBooking & { slot: MatchSlot })[]> {
  const { data, error } = await db()
    .from("match_slot_bookings")
    .update({ status: "paid", stripe_payment_intent_id: paymentIntentId ?? null, reservation_expires_at: null, updated_at: new Date().toISOString() })
    .eq("stripe_checkout_session_id", sessionId)
    .neq("status", "cancelled")
    .select("*, slot:match_slots(*)");
  if (error) throw new Error(error.message);
  const paid = (data ?? []) as (MatchBooking & { slot: MatchSlot })[];
  await clearReservationsOnPaid(paid.map((b) => b.slot_id)).catch((e) => console.error("Unable to clear match slot reservation", e));
  return paid;
}

export async function releaseBySession(sessionId: string): Promise<void> {
  await db()
    .from("match_slot_bookings")
    .update({ status: "cancelled", cancelled_reason: "Paiement non complété (session expirée)", reservation_expires_at: null, updated_at: new Date().toISOString() })
    .eq("stripe_checkout_session_id", sessionId)
    .eq("status", "pending");
}

export async function getAllBookings(): Promise<(MatchBooking & { slot: MatchSlot })[]> {
  const { data, error } = await db().from("match_slot_bookings").select("*, slot:match_slots(*)").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as (MatchBooking & { slot: MatchSlot })[];
}

export async function getBookingsByIds(ids: string[]): Promise<(MatchBooking & { slot: MatchSlot })[]> {
  const { data, error } = await db().from("match_slot_bookings").select("*, slot:match_slots(*)").in("id", ids);
  if (error) throw new Error(error.message);
  return (data ?? []) as (MatchBooking & { slot: MatchSlot })[];
}

/** Données du courriel de confirmation à partir de réservations (avec leur plage). */
export function toEmailSlots(bookings: (MatchBooking & { slot: MatchSlot })[]) {
  return bookings.map((b) => ({
    date: b.slot.slot_date,
    start: b.slot.start_time,
    end: b.slot.end_time,
    location: b.slot.location,
    format: b.slot.match_format,
    opponent: b.slot.opponent,
    double: Boolean(b.slot.double_group),
    depositCents: b.price_cents,
    balanceCents: b.balance_due_cents
  }));
}

/* ── Demandes de match (équipes non admissibles d'office) ── */

export interface MatchSlotRequest {
  id: string;
  slot_id: string;
  profile_id: string;
  status: "pending" | "approved" | "declined";
  message: string | null;
  decided_at: string | null;
  created_at: string;
}

export async function getRequestsForProfile(profileId: string): Promise<MatchSlotRequest[]> {
  const { data } = await db().from("match_slot_requests").select("*").eq("profile_id", profileId);
  return (data ?? []) as MatchSlotRequest[];
}

/** Crée (ou relance) la demande d'une équipe pour une plage — une double cédule = toutes ses plages. */
export async function createSlotRequests(profileId: string, slotIds: string[], message: string | null): Promise<MatchSlot[]> {
  const { data: picked } = await db().from("match_slots").select("*").in("id", slotIds);
  const groups = Array.from(new Set((picked ?? []).map((p: any) => p.double_group).filter(Boolean)));
  let all = (picked ?? []) as MatchSlot[];
  if (groups.length) {
    const { data: siblings } = await db().from("match_slots").select("*").in("double_group", groups);
    all = [...all, ...((siblings ?? []) as MatchSlot[])];
  }
  const unique = Array.from(new Map(all.map((s) => [s.id, s])).values());
  for (const s of unique) {
    if (!s.active) throw new MatchConflictError("Une des plages n'est plus offerte.");
  }
  for (const s of unique) {
    const { data: existing } = await db().from("match_slot_requests").select("id, status").eq("slot_id", s.id).eq("profile_id", profileId).maybeSingle();
    if (existing?.status === "approved") continue;
    if (existing) await db().from("match_slot_requests").update({ status: "pending", message, decided_at: null, created_at: new Date().toISOString() }).eq("id", existing.id);
    else await db().from("match_slot_requests").insert({ slot_id: s.id, profile_id: profileId, message });
  }
  return unique;
}

export async function getAllSlotRequests(): Promise<(MatchSlotRequest & { slot: MatchSlot; profile: MatchTeamProfile })[]> {
  const { data, error } = await db().from("match_slot_requests").select("*, slot:match_slots(*), profile:match_team_profiles(*)").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as (MatchSlotRequest & { slot: MatchSlot; profile: MatchTeamProfile })[];
}

/** Approuve ou refuse une demande (toutes les plages d'une même double cédule ensemble). */
export async function decideSlotRequest(requestId: string, status: "approved" | "declined"): Promise<(MatchSlotRequest & { slot: MatchSlot; profile: MatchTeamProfile })[]> {
  const { data: req } = await db().from("match_slot_requests").select("*, slot:match_slots(*)").eq("id", requestId).maybeSingle();
  if (!req) throw new Error("Demande introuvable.");
  let slotIds = [req.slot_id];
  if (req.slot?.double_group) {
    const { data: siblings } = await db().from("match_slots").select("id").eq("double_group", req.slot.double_group);
    slotIds = (siblings ?? []).map((s: any) => s.id);
  }
  const { data } = await db()
    .from("match_slot_requests")
    .update({ status, decided_at: new Date().toISOString() })
    .eq("profile_id", req.profile_id)
    .in("slot_id", slotIds)
    .select("*, slot:match_slots(*), profile:match_team_profiles(*)");
  return (data ?? []) as (MatchSlotRequest & { slot: MatchSlot; profile: MatchTeamProfile })[];
}

/* ── « Réservée pour un club » (JP, 16 déc. 2026) ───────────────────────────────────────────────────────── */

/** Les courriels connus de chaque club (carnet + fiches) : le responsable reconnu même s'il écrit son club autrement. */
async function clubEmails(keys: string[]): Promise<Record<string, (string | null)[]>> {
  const out: Record<string, (string | null)[]> = {};
  if (!keys.length) return out;
  const [{ data: book }, { data: teams }] = await Promise.all([
    db().from("match_clubs").select("org_key, contact_email").in("org_key", keys).then((r: any) => r, () => ({ data: [] })),
    db().from("match_team_profiles").select("org_key, contact_email").in("org_key", keys)
  ]);
  for (const r of [...((book ?? []) as any[]), ...((teams ?? []) as any[])]) (out[r.org_key] ??= []).push(r.contact_email ?? null);
  return out;
}

/** La plage et l'autre moitié de sa double cédule. */
async function slotWithDouble(slotId: string): Promise<MatchSlot[]> {
  const { data: s } = await db().from("match_slots").select("*").eq("id", slotId).maybeSingle();
  if (!s) throw new MatchConflictError("Plage introuvable.");
  if (!s.double_group) return [s as MatchSlot];
  const { data: sib } = await db().from("match_slots").select("*").eq("double_group", s.double_group).order("start_time");
  return (sib ?? []) as MatchSlot[];
}

const reservationRef = (slotId: string) => `reservation-match:${slotId}`;
const CHRISTINE = "Christine";
const CHRISTINE_EMAIL = "Christinedurand.2@hotmail.com";
const dayFr = (d: string) => new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

async function clubName(key: string): Promise<string> {
  const [{ data: book }, { data: team }] = await Promise.all([
    db().from("match_clubs").select("org_name").eq("org_key", key).maybeSingle().then((r: any) => r, () => ({ data: null })),
    db().from("match_team_profiles").select("org_name").eq("org_key", key).order("created_at", { ascending: false }).limit(1).maybeSingle()
  ]);
  return String(book?.org_name ?? team?.org_name ?? key);
}

/** Réserve une plage (et sa double cédule) pour un club : plus offerte à personne d'autre, invitations en cours
 *  arrêtées. Refusé si la plage est vendue ou si un autre club est en train de la payer. */
export async function reserveSlotForClub(input: { slotId: string; orgKey: string; until?: string | null; note?: string | null; actor: string }): Promise<{ label: string }> {
  const key = String(input.orgKey ?? "").trim();
  if (!key) throw new MatchConflictError("Choisissez le club.");
  const until = input.until && /^\d{4}-\d{2}-\d{2}$/.test(input.until) ? input.until : null;
  const slots = await slotWithDouble(input.slotId);
  const ids = slots.map((s) => s.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  if (slots[0].slot_date < today) throw new MatchConflictError("Ce match est déjà passé.");
  if (until && until > String(slots[0].slot_date).slice(0, 10)) throw new MatchConflictError("La date limite doit être avant le match.");
  await expireStale();
  const { data: live } = await db().from("match_slot_bookings").select("org_key, status").in("slot_id", ids).in("status", ["pending", "paid"]);
  const rows = (live ?? []) as { org_key: string; status: string }[];
  if (rows.some((b) => b.status === "paid")) throw new MatchConflictError("Cette plage est déjà vendue.");
  if (rows.some((b) => b.org_key !== key)) throw new MatchConflictError("Un autre club est en train de payer cette plage : attendez la fin de son paiement (30 minutes au plus).");
  const name = await clubName(key);
  const label = reservationLabel(name, until);
  const now = new Date().toISOString();
  const { error } = await db()
    .from("match_slots")
    .update({ on_hold: true, planned_org_key: key, hold_note: [label, input.note?.trim()].filter(Boolean).join(" · "), reserved_at: now, reserved_by: input.actor, reserved_until: until, reserved_reminder_at: null })
    .in("id", ids);
  if (error) throw new Error(error.message);
  // Les invitations en cours s'arrêtent : la plage est promise.
  await db()
    .from("match_slot_invites")
    .update({ status: "annulee", closed_at: now, closed_reason: `Plage réservée pour ${name}` })
    .in("slot_id", ids)
    .in("status", ["envoyee", "en-attente"]);
  await import("@/lib/team-tasks-repo").then((m) => m.syncRefTask(`invitation-match:${ids[0]}`, { title: "Plage réservée pour un club", done: true, doneNote: label })).catch(() => null);
  await import("@/lib/match-opponents-repo").then((m) => m.addClubNote(key, { text: `${label} (${dayFr(slots[0].slot_date)}, ${slots[0].start_time}).${input.note?.trim() ? ` ${input.note.trim()}` : ""}` }, input.actor)).catch(() => null);
  await import("@/lib/audit-repo").then((m) => m.logAudit({ actorRole: "admin", actorLabel: input.actor, action: "plage-reservee-club", entityType: "match_slots", entityId: ids[0], entityLabel: `${slots[0].slot_date} ${slots[0].start_time}`, after: { club: key, jusqu_au: until } })).catch(() => null);
  return { label };
}

/** Libère la plage (bouton « Libérer la plage ») : elle redevient offerte à tous les clubs. */
export async function releaseSlotReservation(slotId: string, actor: string): Promise<void> {
  const slots = await slotWithDouble(slotId);
  const key = reservedFor(slots[0] as any);
  await db()
    .from("match_slots")
    .update({ on_hold: false, planned_org_key: null, hold_note: null, reserved_at: null, reserved_by: null, reserved_until: null, reserved_reminder_at: null })
    .in("id", slots.map((s) => s.id));
  await import("@/lib/team-tasks-repo").then((m) => m.syncRefTask(reservationRef(slots[0].id), { title: "Plage libérée", done: true, doneNote: `Libérée par ${actor}` })).catch(() => null);
  if (key) await import("@/lib/match-opponents-repo").then((m) => m.addClubNote(key, { text: `Plage du ${dayFr(slots[0].slot_date)} (${slots[0].start_time}) libérée : plus réservée pour ce club.` }, actor)).catch(() => null);
  await import("@/lib/audit-repo").then((m) => m.logAudit({ actorRole: "admin", actorLabel: actor, action: "plage-liberee", entityType: "match_slots", entityId: slots[0].id, entityLabel: `${slots[0].slot_date} ${slots[0].start_time}`, after: { club: key } })).catch(() => null);
}

/** Le club a payé : la réservation tombe toute seule (plage et double cédule). */
export async function clearReservationsOnPaid(slotIds: string[]): Promise<void> {
  const ids = Array.from(new Set(slotIds.filter(Boolean)));
  if (!ids.length) return;
  const { data } = await db().from("match_slots").select("id, double_group, reserved_at").in("id", ids);
  const rows = (data ?? []) as { id: string; double_group: string | null; reserved_at: string | null }[];
  const groups = rows.map((r) => r.double_group).filter(Boolean);
  const all = new Set(ids);
  if (groups.length) {
    const { data: sib } = await db().from("match_slots").select("id").in("double_group", groups);
    for (const s of (sib ?? []) as { id: string }[]) all.add(s.id);
  }
  const { data: reserved } = await db().from("match_slots").select("id").in("id", [...all]).not("reserved_at", "is", null);
  const list = ((reserved ?? []) as { id: string }[]).map((r) => r.id);
  if (!list.length) return;
  await db().from("match_slots").update({ on_hold: false, hold_note: null, reserved_at: null, reserved_by: null, reserved_until: null, reserved_reminder_at: null }).in("id", list);
  const tasks = await import("@/lib/team-tasks-repo");
  for (const id of list) await tasks.syncRefTask(reservationRef(id), { title: "Plage réservée payée", done: true, doneNote: "Le club a payé." }).catch(() => null);
}

/** Rappel à Christine (cron horaire) : la veille de la date limite d'une plage réservée pas encore payée, ou dès
 *  qu'elle est dépassée. Une tâche par plage (`reservation-match:<plage>`), avec courriel ; la plage reste réservée. */
export async function runReservationReminders(now = new Date()): Promise<{ reminded: string[] }> {
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const { data } = await db().from("match_slots").select("*").not("reserved_at", "is", null).gte("slot_date", today).order("slot_date").order("start_time");
  const seen = new Set<string>();
  const reminded: string[] = [];
  for (const s of (data ?? []) as MatchSlot[]) {
    if (s.double_group && seen.has(s.double_group)) continue;
    if (s.double_group) seen.add(s.double_group);
    const r = reservationReminderDue({ ...(s as any), slot_date: String(s.slot_date).slice(0, 10) }, today);
    if (!r.due) continue;
    const key = reservedFor(s as any)!;
    const name = await clubName(key);
    const { data: book } = await db().from("match_clubs").select("contact_name, contact_phone, contact_email").eq("org_key", key).maybeSingle().then((x: any) => x, () => ({ data: null }));
    const contact = [book?.contact_name, book?.contact_phone, book?.contact_email].filter(Boolean).join(" · ");
    await import("@/lib/team-tasks-repo").then((m) =>
      m.syncRefTask(reservationRef(s.id), {
        title: `${name} n'a pas encore payé le match du ${dayFr(s.slot_date)} (${s.start_time})`,
        details: `${r.late ? "La date limite est passée" : "Date limite"} : ${dayFr(r.deadline)}. La plage lui est réservée : personne d'autre ne peut la payer. Appeler le club${contact ? ` (${contact})` : ""} ; s'il ne la prend plus, « Libérer la plage » dans Vente de matchs › Plages et réservations.`,
        due: r.late ? today : r.deadline,
        assignee: CHRISTINE,
        assigneeEmail: CHRISTINE_EMAIL
      })
    );
    await db().from("match_slots").update({ reserved_reminder_at: now.toISOString() }).eq(s.double_group ? "double_group" : "id", s.double_group ?? s.id);
    reminded.push(`${s.slot_date} ${s.start_time} : ${name}`);
  }
  return { reminded };
}


import { logAudit } from "@/lib/audit-repo";
import { env } from "@/lib/env";
import { slotPass } from "@/lib/match-links";
import {
  canStillOffer,
  dayFr,
  expiryFor,
  hourFr,
  inviteMessage,
  isDaytime,
  nextInQueue,
  nextRound,
  nextStep,
  type InviteContext,
  type InviteMessageKind,
  type InviteRow,
  type InviteSlot
} from "@/lib/match-invites";
import { getResendClient } from "@/lib/resend";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Invitations directes des clubs pour une plage de match (JP, 8 déc. 2026). Règles et messages : match-invites.ts.
 *  Le cycle tourne dans le cron horaire `mcs-robot` (`runMatchInvites`), de 8 h à 20 h, heure de Montréal. */

const CHRISTINE = "Christinedurand.2@hotmail.com";

function db() {
  return getSupabaseAdminClient() as any;
}

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

interface SlotRow {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  location: string | null;
  field_label: string | null;
  match_format: string | null;
  opponent: string | null;
  price_cents: number;
  balance_due_cents: number;
  double_group: string | null;
  allowed_gender: string | null;
  birth_year_min: number | null;
  birth_year_max: number | null;
  planned_org_key: string | null;
  on_hold: boolean;
  hold_note: string | null;
  reserved_at?: string | null;
}

const day10 = (d: string) => String(d).slice(0, 10);

/** La plage et l'autre moitié de sa double cédule (réservées ensemble). */
async function slotGroup(slotId: string): Promise<SlotRow[]> {
  const { data: s } = await db().from("match_slots").select("*").eq("id", slotId).maybeSingle();
  if (!s) throw new Error("Plage introuvable.");
  if (!s.double_group) return [{ ...s, slot_date: day10(s.slot_date) }];
  const { data: sib } = await db().from("match_slots").select("*").eq("double_group", s.double_group).order("start_time");
  return ((sib ?? []) as SlotRow[]).map((r) => ({ ...r, slot_date: day10(r.slot_date) }));
}

/** Qui a payé (ou paie en ce moment) une des plages. */
async function bookingState(slotIds: string[]): Promise<{ paidBy: string | null; pending: boolean }> {
  const { data } = await db().from("match_slot_bookings").select("org_key, status").in("slot_id", slotIds).neq("status", "cancelled");
  const rows = (data ?? []) as { org_key: string; status: string }[];
  return { paidBy: rows.find((b) => b.status === "paid")?.org_key ?? null, pending: rows.some((b) => b.status !== "paid") };
}

/** L'équipe du club à inviter : celle qui convient à la plage (genre, année), sinon la plus récente, avec un courriel. */
async function pickProfile(orgKey: string, slot: SlotRow): Promise<any | null> {
  const { data } = await db().from("match_team_profiles").select("*").eq("org_key", orgKey).order("created_at", { ascending: false });
  const list = ((data ?? []) as any[]).filter((p) => String(p.contact_email ?? "").includes("@"));
  const fits = (p: any) =>
    (!slot.allowed_gender || slot.allowed_gender === "tous" || p.team_gender === slot.allowed_gender) &&
    (!slot.birth_year_min || (p.team_birth_year ?? 0) >= slot.birth_year_min) &&
    (!slot.birth_year_max || (p.team_birth_year ?? 9999) <= slot.birth_year_max);
  const best = list.find((p) => !p.archived_at && fits(p)) ?? list.find((p) => !p.archived_at) ?? list[0] ?? null;
  if (best) return best;
  // Pas encore de fiche avec un courriel : le contact du carnet des clubs (Christine, 16 déc. 2026). Le lien de
  // l'invitation ouvre alors la page des clubs, où il remplit sa fiche avant de payer.
  const { data: book } = await db().from("match_clubs").select("org_name, contact_name, contact_email, status").eq("org_key", orgKey).maybeSingle();
  if (!book || !String(book.contact_email ?? "").includes("@")) return null;
  return { id: null, org_key: orgKey, org_name: book.org_name, contact_name: book.contact_name ?? "", contact_email: book.contact_email, access_token: null, team_label: null };
}

/** Les clubs notés « Ne plus inviter » au carnet : jamais invités, ni à la main ni par le cycle. */
async function blockedClubs(): Promise<Set<string>> {
  const { data, error } = await db().from("match_clubs").select("org_key").eq("status", "ne-plus-inviter");
  return new Set(error ? [] : ((data ?? []) as { org_key: string }[]).map((r) => r.org_key));
}

async function history(orgKey: string): Promise<{ played: number; lastPlayed: string | null }> {
  const { data } = await db().from("match_slot_bookings").select("status, slot:match_slots(slot_date)").eq("org_key", orgKey).eq("status", "paid");
  const days = ((data ?? []) as any[]).map((b) => (b.slot?.slot_date ? day10(b.slot.slot_date) : null)).filter((d): d is string => Boolean(d) && d! < todayIso()).sort();
  return { played: days.length, lastPlayed: days[days.length - 1] ?? null };
}

async function contextFor(inv: InviteRow, slots: SlotRow[], expiresAt: string): Promise<InviteContext> {
  const profile = await pickProfile(inv.org_key, slots[0]);
  const h = await history(inv.org_key);
  const main = slots[0];
  const params = new URLSearchParams();
  if (profile?.access_token) params.set("equipe", profile.access_token);
  params.set("plage", main.id);
  params.set("cle", slotPass(main.id));
  return {
    contactName: inv.contact_name,
    orgName: inv.org_name,
    teamLabel: profile?.team_label ?? null,
    slots: slots.map<InviteSlot>((s) => ({ date: s.slot_date, start: s.start_time, end: s.end_time, ourTeam: s.opponent, location: [s.location, s.field_label].filter(Boolean).join(", ") || null, format: s.match_format })),
    totalCents: slots.reduce((t, s) => t + (s.price_cents ?? 0), 0),
    balanceCents: slots.reduce((t, s) => t + (s.balance_due_cents ?? 0), 0),
    payUrl: `${env.publicSiteUrl}/prive/matchs?${params.toString()}`,
    expiresAt,
    round: inv.round,
    played: h.played,
    lastPlayed: h.lastPlayed,
    registered: Boolean(profile?.access_token)
  };
}

/** Envoie un message de l'invitation (Christine en copie) et le garde dans l'historique de l'invitation. */
async function send(inv: InviteRow & { message_id?: string | null; messages?: any[] }, kind: InviteMessageKind, ctx: InviteContext): Promise<{ ok: boolean; messageId: string | null }> {
  const m = inviteMessage(kind, ctx);
  const headers = kind !== "invitation" && inv.message_id ? { "In-Reply-To": inv.message_id, References: inv.message_id } : undefined;
  const res = (await getResendClient().emails.send({ to: inv.contact_email, cc: CHRISTINE, subject: m.subject, html: m.html, text: m.text, headers } as never)) as { data: { id?: string } | null; error: { message: string } | null };
  const ok = !res.error;
  const messages = [...(inv.messages ?? []), { kind, at: new Date().toISOString(), ok, subject: m.subject, ...(ok ? {} : { error: res.error?.message }) }];
  await db().from("match_slot_invites").update({ messages }).eq("id", inv.id);
  inv.messages = messages;
  return { ok, messageId: res.data?.id ?? null };
}

async function holdFor(slots: SlotRow[], orgKey: string | null, note: string | null) {
  // Une plage « réservée pour un club » ne bouge jamais par le cycle des invitations.
  await db()
    .from("match_slots")
    .update(orgKey ? { on_hold: true, planned_org_key: orgKey, hold_note: note } : { on_hold: false, planned_org_key: null, hold_note: null })
    .in("id", slots.map((s) => s.id))
    .is("reserved_at", null);
}

const taskRef = (slotId: string) => `invitation-match:${slotId}`;
const slotLabel = (s: SlotRow) => `${dayFr(s.slot_date)} à ${hourFr(s.start_time)}`;

/** Envoie l'invitation au club (début de ses 5 jours) et retient la plage pour lui. */
async function sendInvitation(inv: InviteRow, slots: SlotRow[], now: Date): Promise<boolean> {
  const expires = expiryFor(now, slots[0].slot_date).toISOString();
  const ctx = await contextFor(inv, slots, expires);
  const { ok, messageId } = await send(inv, "invitation", ctx);
  if (!ok) return false;
  await db().from("match_slot_invites").update({ status: "envoyee", sent_at: now.toISOString(), expires_at: expires, reminders_sent: 0, message_id: messageId }).eq("id", inv.id);
  const until = new Date(expires).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Toronto" });
  await holdFor(slots, inv.org_key, `Invitation à ${inv.org_name} jusqu'au ${until}`);
  return true;
}

async function rowsOf(slotId: string): Promise<(InviteRow & { message_id: string | null; messages: any[] })[]> {
  const { data } = await db().from("match_slot_invites").select("*").eq("slot_id", slotId).order("round").order("position");
  return (data ?? []) as any[];
}

/** Fait avancer la file d'une plage : le club suivant, une nouvelle ronde, ou la plage rendue à JP. */
async function advance(slotId: string, now: Date, force = false): Promise<string> {
  const slots = await slotGroup(slotId);
  const main = slots[0];
  let rows = await rowsOf(slotId);
  if (main.reserved_at) {
    await closeOpen(slotId, "annulee", "Plage réservée pour un club");
    return "réservée pour un club";
  }
  if (!canStillOffer(main.slot_date, now)) {
    await closeOpen(slotId, "annulee", "Match trop proche");
    await holdFor(slots, null, null);
    await syncRefTask(taskRef(main.id), { title: `Plage du ${slotLabel(main)} pas vendue : le match est dans moins de 3 jours`, details: "Les invitations se sont arrêtées. Décider : match à l'interne, annuler la plage ou appeler un club.", due: todayIso() });
    return "trop proche";
  }
  if (rows.some((r) => r.status === "envoyee")) return "en cours";
  let next = nextInQueue(rows);
  if (next && (await blockedClubs()).has(next.org_key)) {
    await db().from("match_slot_invites").update({ status: "annulee", closed_at: now.toISOString(), closed_reason: "Ne plus inviter (carnet des clubs)" }).eq("id", next.id);
    return advance(slotId, now, force);
  }
  if (!next) {
    const blocked = await blockedClubs();
    const again = nextRound(rows).filter((r) => !blocked.has(r.org_key));
    if (!again.length) {
      await holdFor(slots, null, null);
      await syncRefTask(taskRef(main.id), { title: `Plage du ${slotLabel(main)} : plus aucun club à inviter`, details: "Tous les clubs invités ont refusé. Ajouter d'autres clubs à la file (Vente de matchs › À faire aujourd'hui › Inviter des clubs), ou remettre la plage en vente.", due: todayIso() });
      return "liste vide";
    }
    const round = Math.max(...rows.map((r) => r.round)) + 1;
    await db()
      .from("match_slot_invites")
      .insert(again.map((r, i) => ({ slot_id: slotId, org_key: r.org_key, org_name: r.org_name, profile_id: (r as any).profile_id ?? null, contact_name: r.contact_name, contact_email: r.contact_email, position: i + 1, round, created_by: "Cycle automatique" })));
    rows = await rowsOf(slotId);
    next = nextInQueue(rows);
  }
  if (!next) return "rien";
  if (!force && !isDaytime(now)) return "attend le jour";
  return (await sendInvitation(next, slots, now)) ? `invité ${next.org_name}` : "échec d'envoi";
}

async function closeOpen(slotId: string, status: "payee" | "annulee", reason: string, payer?: string | null) {
  const rows = await rowsOf(slotId);
  const now = new Date().toISOString();
  for (const r of rows.filter((x) => x.status === "envoyee" || x.status === "en-attente")) {
    const st = payer && r.org_key === payer ? "payee" : status === "payee" ? "annulee" : status;
    await db().from("match_slot_invites").update({ status: st, closed_at: now, closed_reason: st === "payee" ? "A payé" : reason }).eq("id", r.id);
  }
}

/* ── Ce que fait l'admin ──────────────────────────────────────────── */

export interface InviteClubChoice {
  orgKey: string;
}

/** Invite des clubs pour une plage, dans l'ordre donné ; le premier reçoit son invitation tout de suite. */
export async function createInvites(input: { slotId: string; orgKeys: string[]; actor: string }): Promise<{ added: string[]; skipped: string[]; result: string }> {
  const slots = await slotGroup(input.slotId);
  const main = slots[0];
  const state = await bookingState(slots.map((s) => s.id));
  if (state.paidBy) throw new Error("Cette plage est déjà vendue.");
  if (main.reserved_at) throw new Error("Cette plage est réservée pour un club : libérez-la d'abord pour inviter d'autres clubs.");
  if (!canStillOffer(main.slot_date, new Date())) throw new Error("Le match est dans moins de 3 jours : trop tard pour une invitation.");
  const rows = await rowsOf(main.id);
  const open = new Set(rows.filter((r) => r.status === "envoyee" || r.status === "en-attente").map((r) => r.org_key));
  let pos = Math.max(0, ...rows.map((r) => r.position));
  const round = Math.max(1, ...rows.map((r) => r.round));
  const added: string[] = [];
  const skipped: string[] = [];
  const blocked = await blockedClubs();
  for (const key of [...new Set(input.orgKeys)]) {
    if (open.has(key)) continue;
    if (blocked.has(key)) {
      skipped.push(key);
      continue;
    }
    const p = await pickProfile(key, main);
    if (!p) {
      skipped.push(key);
      continue;
    }
    pos++;
    const { error } = await db().from("match_slot_invites").insert({ slot_id: main.id, org_key: key, org_name: p.org_name, profile_id: p.id, contact_name: p.contact_name, contact_email: p.contact_email.trim(), position: pos, round, created_by: input.actor });
    if (error) throw new Error(error.message);
    added.push(p.org_name);
  }
  await logAudit({ actorRole: "admin", actorLabel: input.actor, action: "invitation-match", entityType: "match_slots", entityId: main.id, entityLabel: slotLabel(main), after: { clubs: added, sans_courriel: skipped } }).catch(() => null);
  const result = await advance(main.id, new Date(), true);
  return { added, skipped, result };
}

/** Le club a dit non : la plage passe tout de suite au suivant. */
export async function refuseInvite(id: string, actor: string): Promise<string> {
  const { data: inv } = await db().from("match_slot_invites").select("*").eq("id", id).maybeSingle();
  if (!inv) throw new Error("Invitation introuvable.");
  await db().from("match_slot_invites").update({ status: "refusee", closed_at: new Date().toISOString(), closed_reason: `Refus noté par ${actor}` }).eq("id", id);
  return advance(inv.slot_id, new Date(), true);
}

/** Arrête toutes les invitations d'une plage et la remet en vente. */
export async function cancelInvites(slotId: string, actor: string): Promise<void> {
  const slots = await slotGroup(slotId);
  await closeOpen(slots[0].id, "annulee", `Arrêté par ${actor}`);
  await holdFor(slots, null, null);
}

/** Aperçu de l'invitation pour un club (avant l'envoi). */
export async function previewInvite(slotId: string, orgKey: string): Promise<{ to: string; subject: string; text: string } | null> {
  const slots = await slotGroup(slotId);
  const p = await pickProfile(orgKey, slots[0]);
  if (!p) return null;
  const fake = { id: "apercu", slot_id: slots[0].id, org_key: orgKey, org_name: p.org_name, contact_name: p.contact_name, contact_email: p.contact_email, position: 1, round: 1, status: "en-attente", sent_at: null, expires_at: null, reminders_sent: 0 } as InviteRow;
  const ctx = await contextFor(fake, slots, expiryFor(new Date(), slots[0].slot_date).toISOString());
  const m = inviteMessage("invitation", ctx);
  return { to: p.contact_email, subject: m.subject, text: m.text };
}

/** Les invitations des plages à venir, par plage (admin). */
export async function getUpcomingInvites(): Promise<Record<string, InviteRow[]>> {
  const { data: slots } = await db().from("match_slots").select("id").gte("slot_date", todayIso());
  const ids = ((slots ?? []) as { id: string }[]).map((s) => s.id);
  if (!ids.length) return {};
  const { data } = await db().from("match_slot_invites").select("id, slot_id, org_key, org_name, contact_name, contact_email, position, round, status, sent_at, expires_at, reminders_sent, messages, closed_reason").in("slot_id", ids).order("round").order("position");
  const out: Record<string, InviteRow[]> = {};
  for (const r of (data ?? []) as InviteRow[]) (out[r.slot_id] ??= []).push(r);
  return out;
}

/* ── Le cycle automatique (cron horaire) ──────────────────────────── */

export async function runMatchInvites(now = new Date()): Promise<{ slots: number; sent: number; done: string[] }> {
  const { data } = await db().from("match_slot_invites").select("slot_id").in("status", ["envoyee", "en-attente"]);
  const slotIds = [...new Set(((data ?? []) as { slot_id: string }[]).map((r) => r.slot_id))];
  const done: string[] = [];
  let sent = 0;
  for (const slotId of slotIds) {
    try {
      const slots = await slotGroup(slotId);
      const main = slots[0];
      const state = await bookingState(slots.map((s) => s.id));
      if (state.paidBy) {
        await closeOpen(slotId, "payee", "Plage vendue", state.paidBy);
        await syncRefTask(taskRef(main.id), { title: `Plage du ${slotLabel(main)} vendue`, done: true, doneNote: "Payée par un club invité.", skipIfDone: true });
        done.push(`${slotLabel(main)} : vendue`);
        continue;
      }
      if (state.pending) continue; // un club est en train de payer
      const rows = await rowsOf(slotId);
      const cur = rows.find((r) => r.status === "envoyee");
      if (cur && canStillOffer(main.slot_date, now)) {
        const step = nextStep(cur, now);
        if (!step || !isDaytime(now)) continue;
        const ctx = await contextFor(cur, slots, cur.expires_at ?? expiryFor(new Date(cur.sent_at!), main.slot_date).toISOString());
        if (step === "expire") {
          await send(cur, "liberee", ctx);
          await db().from("match_slot_invites").update({ status: "expiree", closed_at: now.toISOString(), closed_reason: "Pas de paiement en 5 jours" }).eq("id", cur.id);
          sent++;
          done.push(`${slotLabel(main)} : ${cur.org_name} expiré, ${await advance(slotId, now)}`);
        } else {
          const r = await send(cur, step, ctx);
          if (r.ok) {
            await db().from("match_slot_invites").update({ reminders_sent: cur.reminders_sent + 1 }).eq("id", cur.id);
            sent++;
            done.push(`${slotLabel(main)} : ${step} à ${cur.org_name}`);
          }
        }
      } else {
        const r = await advance(slotId, now);
        if (r.startsWith("invité")) sent++;
        done.push(`${slotLabel(main)} : ${r}`);
      }
    } catch (e) {
      done.push(`${slotId} : erreur ${e instanceof Error ? e.message : ""}`);
    }
  }
  return { slots: slotIds.length, sent, done };
}

/* ── Aujourd'hui : le mois en cours et le suivant vendus au complet (JP, 8 déc. 2026) ── */

export interface UnsoldSlot {
  slotId: string;
  date: string;
  start: string;
  double: boolean;
  state: "libre" | "attente" | "invitation" | "reservee";
  invitedOrg: string | null;
}

/** Les plages offertes du mois en cours et du suivant qui ne sont pas encore vendues (une double cédule compte une fois). */
export async function getUnsoldSoon(): Promise<UnsoldSlot[]> {
  const today = todayIso();
  const end = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 2);
  const until = `${end.toISOString().slice(0, 7)}-01`;
  const [{ data: slots }, { data: bookings }, { data: invites }] = await Promise.all([
    db().from("match_slots").select("id, slot_date, start_time, double_group, active, on_hold, reserved_at, planned_org_key, hold_note").gte("slot_date", today).lt("slot_date", until).eq("active", true).order("slot_date").order("start_time"),
    db().from("match_slot_bookings").select("slot_id, status").neq("status", "cancelled"),
    db().from("match_slot_invites").select("slot_id, org_name, status").in("status", ["envoyee", "en-attente"])
  ]);
  const booked = new Set(((bookings ?? []) as any[]).map((b) => b.slot_id));
  const groups = new Map<string, any[]>();
  for (const s of (slots ?? []) as any[]) groups.set(s.double_group ?? s.id, [...(groups.get(s.double_group ?? s.id) ?? []), s]);
  const out: UnsoldSlot[] = [];
  for (const g of groups.values()) {
    if (g.some((s) => booked.has(s.id))) continue;
    const inv = ((invites ?? []) as any[]).filter((i) => g.some((s) => s.id === i.slot_id));
    const cur = inv.find((i) => i.status === "envoyee") ?? inv[0];
    const reserved = g.some((s) => s.reserved_at && s.planned_org_key);
    out.push({ slotId: g[0].id, date: day10(g[0].slot_date), start: g[0].start_time, double: g.length > 1, state: reserved ? "reservee" : inv.length ? "invitation" : g[0].on_hold ? "attente" : "libre", invitedOrg: reserved ? (g[0].hold_note ?? null) : (cur?.org_name ?? null) });
  }
  return out;
}

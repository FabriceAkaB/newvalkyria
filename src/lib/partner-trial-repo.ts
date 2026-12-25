import { randomBytes, randomInt } from "node:crypto";

import { saveAcquisition } from "@/lib/acquisition";
import { CLUB_ID } from "@/lib/club";
import { effectiveTerms, offerLink, type Partner } from "@/lib/club-partners";
import { attachPartner, getPartnerByCode } from "@/lib/club-partners-repo";
import { OWNER_NOTIFY_EMAIL } from "@/lib/email";
import { env } from "@/lib/env";
import { birthYearOf, draftGaps, draftLine, friendFits, friendSlot, HORIZON_DAYS, inviteLink, parseInvite, withFriend, normalizeDraft, partnerNoticeEmail, partnerSlots, placeName, todayMailDue, trialTodayEmail, type PartnerDraft, type PartnerLead, type PartnerSlot } from "@/lib/partner-trial";
import { parseChannel, type Channel } from "@/lib/partner-kit";
import { getResendClient } from "@/lib/resend";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { createRegistration } from "@/lib/season-admin-repo";
import { normName } from "@/lib/stripe-orphan-match";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";
import { whenFr, type TrialActivity } from "@/lib/trial-schedule";
import { saveProspect } from "@/lib/trial-prospects-repo";

/** Page d'une académie partenaire, côté base (règles pures : partner-trial.ts). Une famille laisse ses coordonnées : sa
 *  fiche entre tout de suite dans la liste des prospects, chaque réponse s'y ajoute, et l'essai devient une inscription
 *  d'essai comme les autres. */

const db = () => getSupabaseAdminClient() as any;
const CHRISTINE = "Christinedurand.2@hotmail.com";
const torontoDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export class PartnerFormError extends Error {}

const toActivity = (a: any): TrialActivity & { organization: string | null } => ({ id: a.id, date: String(a.activity_date).slice(0, 10), start: String(a.start_time ?? "").slice(0, 5), end: a.end_time ? String(a.end_time).slice(0, 5) : null, title: String(a.title ?? ""), type: String(a.activity_type ?? ""), location: a.location ?? null, organization: a.organization ?? null });

/** L'horaire réel de chaque année ; une pratique annulée dans MonClubSportif n'y est pas. */
export async function getSlotsByYear(years: number[], clubCity: string | null): Promise<Record<number, PartnerSlot[]>> {
  const today = torontoDay();
  const { data, error } = await db().from("coach_activities").select("id, activity_date, start_time, end_time, title, activity_type, location, organization, mcs_cancelled").gte("activity_date", today).lte("activity_date", plus(today, HORIZON_DAYS)).order("activity_date").order("start_time");
  if (error) throw new Error(error.message);
  const acts = (data as any[]).filter((a) => !a.mcs_cancelled).map(toActivity);
  return Object.fromEntries(years.map((y) => [y, partnerSlots(acts, y, today, clubCity)]));
}

/** Combien de filles différentes se sont entraînées ici depuis l'été 2026 (payées, une fois chacune). */
export async function getGirlCount(): Promise<number | null> {
  const [now, summer] = await Promise.all([
    db().from("registrations").select("player_first_name, player_last_name").neq("season_id", "demo").eq("status", "paid").eq("is_trial", false).limit(5000),
    db().from("leads").select("players(first_name, last_name)").eq("status", "paid").limit(2000)
  ]);
  if (now.error || summer.error) throw new Error((now.error ?? summer.error).message);
  const keys = [...(now.data as any[]).map((r) => [r.player_first_name, r.player_last_name]), ...(summer.data as any[]).filter((r) => r.players).map((r) => [r.players.first_name, r.players.last_name])];
  const n = new Set(keys.map(([a, b]) => `${normName(a)}|${normName(b)}`)).size;
  return n >= 20 ? n : null;
}

export async function countVisit(code: string, par?: string | null): Promise<void> {
  const { error } = await db().rpc("count_partner_channel", { p_code: code, p_day: torontoDay(), p_channel: parseChannel(par) });
  if (error) console.error("visite d'une page partenaire", error.message);
}

async function openPartner(code: string) {
  const p = await getPartnerByCode(code);
  if (!p) throw new PartnerFormError("Cette page n'est plus ouverte. Écrivez-nous à info@newvalkyria.com.");
  return p;
}

export interface Invite {
  leadId: string;
  /** Prénom du parent qui invite ; jamais le nom de sa fille : le lien peut circuler. */
  from: string;
  year: number | null;
  slot: PartnerSlot;
}
/** L'invitation d'une famille : la date de son essai telle qu'elle est maintenant, même si elle a changé. */
async function inviteOf(code: string, by: { invite?: string | null; id?: string | null }): Promise<Invite | null> {
  if (!by.invite && !by.id) return null;
  const q = db().from("trial_prospects").select("id, parent_name, birth_year, linked_ref").eq("club_id", CLUB_ID).eq("partner_code", code);
  const { data: lead } = await (by.invite ? q.eq("invite_code", by.invite) : q.eq("id", by.id)).maybeSingle();
  const reg = String(lead?.linked_ref ?? "").match(/^registrations:(.+)$/)?.[1];
  if (!reg) return null;
  const { data: r } = await db().from("registrations").select("trial_activity_id, status").eq("id", reg).maybeSingle();
  if (!r?.trial_activity_id || ["cancelled", "unavailable"].includes(r.status)) return null;
  const { data: a } = await db().from("coach_activities").select("id, activity_date, start_time, end_time, title, activity_type, location, organization, mcs_cancelled").eq("id", r.trial_activity_id).maybeSingle();
  const slot = friendSlot(a && !a.mcs_cancelled ? toActivity(a) : null, torontoDay());
  return slot ? { leadId: lead.id, from: String(lead.parent_name ?? "").trim().split(/\s+/)[0], year: lead.birth_year, slot } : null;
}
export const getInvite = async (code: string, raw: unknown) => (parseInvite(raw) ? inviteOf(code, { invite: parseInvite(raw) }) : null);
const newInvite = () => Array.from({ length: 10 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");

/** Les coordonnées : la fiche existe dès cet instant. On ne rend jamais ce qu'une autre visite avait écrit. */
export async function startLead(code: string, i: { name: string; email: string; phone: string; invite?: string | null; par?: string | null }): Promise<string> {
  const p = await openPartner(code);
  const friend = await getInvite(p.code, i.invite);
  const email = i.email.trim().toLowerCase();
  const { data: known } = await db().from("trial_prospects").select("id, draft_token").eq("club_id", CLUB_ID).eq("partner_code", p.code).eq("parent_email", email).is("linked_ref", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const now = new Date().toISOString();
  if (known?.draft_token) {
    await db().from("trial_prospects").update({ parent_name: i.name.trim(), parent_phone: i.phone.trim(), draft_at: now, updated_at: now, ...(friend && friend.leadId !== known.id ? { invited_by: friend.leadId } : {}) }).eq("id", known.id);
    return known.draft_token;
  }
  const saved = await saveProspect({
    patch: { origin: p.name, via: `Page de ${p.name}`, parentName: i.name, parentEmail: email, parentPhone: i.phone, owner: "JP", status: "a-contacter", nextStep: "L'appeler : essai commencé, pas fini", nextStepOn: plus(torontoDay(), 1), source: "club_partenaire" },
    note: `A laissé ses coordonnées sur la page de ${p.name}.${friend ? ` Invitée par ${friend.from}.` : ""}`,
    actor: "Site"
  });
  const token = randomBytes(18).toString("base64url");
  const { error } = await db().from("trial_prospects").update({ partner_code: p.code, draft: {}, draft_token: token, draft_at: now, invited_by: friend?.leadId ?? null, channel: friend ? "amie" : parseChannel(i.par) }).eq("id", saved.id);
  if (error) throw new Error(error.message);
  return token;
}

async function leadByToken(code: string, token: string): Promise<any> {
  const { data, error } = /^[\w-]{20,40}$/.test(token) ? await db().from("trial_prospects").select("*").eq("club_id", CLUB_ID).eq("draft_token", token).maybeSingle() : { data: null, error: null };
  if (error) throw new Error(error.message);
  if (!data || data.partner_code !== code) throw new PartnerFormError("Votre page est restée ouverte trop longtemps : rechargez-la, puis recommencez.");
  return data;
}

/** Chaque réponse, au fur et à mesure. Une fois l'essai réservé, une vieille page ouverte ne change plus rien. */
export async function saveDraft(code: string, token: string, raw: unknown): Promise<void> {
  const lead = await leadByToken(code, token);
  if (lead.linked_ref) return;
  const d = normalizeDraft(raw);
  const { error } = await db()
    .from("trial_prospects")
    .update({ draft: d, draft_at: new Date().toISOString(), first_name: d.firstName || lead.first_name, last_name: d.lastName || lead.last_name, birth_year: birthYearOf(d) ?? lead.birth_year, updated_at: new Date().toISOString() })
    .eq("id", lead.id)
    .is("linked_ref", null);
  if (error) throw new Error(error.message);
}

export interface TrialDone {
  activity: TrialActivity | null;
  place: string | null;
  /** Le courriel de confirmation est vraiment parti. */
  mailed: boolean;
  /** Le lien à envoyer à une amie : même date, même groupe. */
  invite: string | null;
}
/** L'essai est réservé : inscription d'essai, date, courriels, uniforme à préparer. Refaire l'envoi ne crée rien en double. */
export async function submitTrial(code: string, token: string, raw: unknown): Promise<TrialDone> {
  const p = await openPartner(code);
  const lead = await leadByToken(p.code, token);
  const d = normalizeDraft(raw);
  const year = birthYearOf(d);
  const missing = draftGaps(d).filter((x) => x !== "la date de l'essai");
  if (missing.length || !year) throw new PartnerFormError(`Il manque ${missing.join(", ")}.`);
  const { data: club } = await db().from("match_clubs").select("city, contact_email, contact_name, partner_token").eq("partner_code", p.code).maybeSingle();
  const friend = await inviteOf(p.code, { id: lead.invited_by });
  const slots = withFriend((await getSlotsByYear([year], club?.city ?? null))[year], friend?.slot ?? null, friendFits(year, friend?.year ?? null));
  const slot = slots.find((s) => s.id === d.slotId) ?? null;
  if (slots.length && !slot) throw new PartnerFormError(d.slotId ? "Cette date n'est plus à l'horaire. Choisissez-en une autre." : "Choisissez une date d'essai.");

  const id = await ensureRegistration(p.code, lead, d, club?.city ?? null);
  await saveAcquisition("registrations", id.id, { source: "club_partenaire", detail: p.name });
  await attachPartner(id.id, p.code);
  await db().from("registrations").update({ player_level: d.experience.slice(0, 40) }).eq("id", id.id);

  const together = Boolean(slot && friend && slot.id === friend.slot.id);
  const inviteCode: string | null = slot ? (lead.invite_code ?? newInvite()) : null;
  const inviteUrl = inviteCode ? inviteLink(env.publicSiteUrl, p.code, inviteCode) : null;
  let mailed = false;
  if (slot) {
    const { scheduleTrial } = await import("@/lib/trial-schedule-repo");
    // L'essai est gardé même si le courriel ne part pas : l'équipe le voit et rappelle.
    mailed = await scheduleTrial({ registrationId: id.id, activityId: slot.id, actor: `Page de ${p.name}`, inviteUrl }).then((r) => r.sent || r.kind === "aucun", (e) => (console.error("courriel d'essai partenaire", e), false));
  }
  const girl = `${d.firstName} ${d.lastName}`;
  const now = new Date().toISOString();
  // La fiche suit : essai réservé, tâche « l'appeler » fermée.
  await saveProspect({ id: lead.id, patch: { firstName: d.firstName, lastName: d.lastName, birthYear: year, trialOn: slot?.date ?? null, trialKind: slot ? "pratique" : null, trialDetail: slot ? `${slot.title}, ${whenFr(slot)}` : null, nextStep: slot ? null : "L'appeler : aucun groupe à l'horaire pour son âge", nextStepOn: slot ? null : torontoDay() }, note: `Essai demandé. ${draftLine(d)}`, actor: "Site" });
  await db().from("trial_prospects").update({ draft: d, draft_at: now, linked_ref: `registrations:${id.id}`, invite_code: inviteCode }).eq("id", lead.id);

  if (slot)
    await syncRefTask(`uniforme-essai:${id.id}`, { title: `Préparer l'uniforme cadeau de ${girl} (${d.size})`, due: plus(slot.date, -1), updateDue: true, details: `Essai le ${whenFr(slot)}, ${placeName(slot)}. Elle arrive 20 minutes avant et reçoit un uniforme complet. Taille : ${d.size}. Envoyée par ${p.name}.` }).catch((e) => console.error("tâche uniforme", e));
  if (id.isNew || slot) await notifyTeam(p.name, lead, d, slot, mailed, together ? friend!.from : null).catch((e) => console.error("avis d'essai partenaire", e));
  if (id.isNew && club?.contact_email && p.partner.notify)
    await notifyPartner({ ...p, contact: club.contact_name ?? "", email: club.contact_email, page: offerLink(env.publicSiteUrl, club.partner_token) }, lead.parent_name ?? "", girl, year, slot).catch((e) => console.error("courriel à l'académie partenaire", e));
  return { activity: slot, place: slot ? placeName(slot) : null, mailed, invite: inviteUrl };
}

/** La même fille et le même parent, déjà à l'essai par cette page : on reprend sa fiche. */
async function ensureRegistration(code: string, lead: any, d: PartnerDraft, city: string | null): Promise<{ id: string; isNew: boolean }> {
  const { data } = await db().from("registrations").select("id, player_first_name, player_last_name, parent_email, status").eq("season_id", SEASON_DB_ID).eq("is_trial", true).eq("partner_code", code).limit(2000);
  const same = ((data ?? []) as any[]).find((r) => !["cancelled", "unavailable"].includes(r.status) && String(r.parent_email).toLowerCase() === lead.parent_email && normName(r.player_first_name) === normName(d.firstName) && normName(r.player_last_name) === normName(d.lastName));
  if (same) return { id: same.id, isNew: false };
  return {
    isNew: true,
    id: await createRegistration({ seasonId: SEASON_DB_ID, programId: null, categoryId: null, timeSlotTemplateId: null, parentName: lead.parent_name ?? "", parentEmail: lead.parent_email, parentPhone: lead.parent_phone ?? "", city: city ?? "", playerFirstName: d.firstName, playerLastName: d.lastName, playerDob: d.dob, advancedGroup: false, isTrial: true, trialSlotId: null, trialDate: null })
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function notifyTeam(club: string, lead: any, d: PartnerDraft, slot: PartnerSlot | null, mailed: boolean, friendOf: string | null): Promise<void> {
  const rows = [["Parent", lead.parent_name], ["Téléphone", lead.parent_phone], ["Courriel", lead.parent_email], ["Joueuse", draftLine(d)], ["Essai", slot ? `${whenFr(slot)}, ${placeName(slot)}` : "Aucun groupe à l'horaire pour son âge : l'appeler"], ...(friendOf ? [["Vient avec", `la fille de ${friendOf}, qui l'a invitée`]] : []), ["Confirmation", slot ? (mailed ? "Envoyée à la famille" : "PAS PARTIE : l'appeler") : "—"]];
  const res: any = await getResendClient().emails.send({ to: OWNER_NOTIFY_EMAIL, cc: "info@newvalkyria.com", subject: `Essai par ${club} : ${d.firstName} ${d.lastName}`, html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1730">${rows.map(([k, v]) => `<p style="margin:0 0 8px"><b>${k} :</b> ${esc(String(v ?? ""))}</p>`).join("")}</div>` } as never);
  if (res?.error) throw new Error(res.error.message);
}

async function notifyPartner(p: { name: string; partner: Partner; contact: string; email: string; page: string }, parentName: string, girl: string, birthYear: number, slot: PartnerSlot | null): Promise<void> {
  const mail = partnerNoticeEmail({ club: p.name, contact: p.contact, parentName, girl, birthYear, activity: slot, terms: effectiveTerms(p.partner), reward: p.partner.reward, page: p.page });
  const res: any = await getResendClient().emails.send({ to: p.email, cc: CHRISTINE, ...mail } as never);
  if (res?.error) throw new Error(res.error.message);
}

/* ── L'admin ───────────────────────────────────────────── */

export async function getPartnerLeads(): Promise<Map<string, (PartnerLead & { channel: Channel; ref: string | null })[]>> {
  const { data, error } = await db().from("trial_prospects").select("id, partner_code, parent_name, parent_email, parent_phone, created_at, draft_at, draft, linked_ref, status, channel").eq("club_id", CLUB_ID).not("partner_code", "is", null).order("created_at", { ascending: false }).limit(5000);
  if (error) throw new Error(error.message);
  const out = new Map<string, (PartnerLead & { channel: Channel; ref: string | null })[]>();
  for (const r of data as any[]) {
    const lead = { channel: parseChannel(r.channel), ref: String(r.linked_ref ?? "").match(/^registrations:(.+)$/)?.[1] ?? null, id: r.id, parentName: r.parent_name ?? "", email: r.parent_email ?? "", phone: r.parent_phone ?? "", createdAt: String(r.created_at), at: String(r.draft_at ?? r.created_at), draft: normalizeDraft(r.draft), done: Boolean(r.linked_ref) || ["inscrite", "pas-interessee"].includes(r.status) };
    out.set(r.partner_code, [...(out.get(r.partner_code) ?? []), lead]);
  }
  return out;
}
export async function getSeasonStart(): Promise<string> {
  const { data } = await db().from("seasons").select("starts_on").eq("is_active", true).limit(1).maybeSingle();
  return data?.starts_on ? String(data.starts_on).slice(0, 10) : `${torontoDay().slice(0, 4)}-01-01`;
}

/* ── Le matin de l'essai (cron horaire `mcs-robot`) ────── */

export const TODAY_CAMPAIGN = "Essai : c'est aujourd'hui";
export async function runTrialTodayEmails(now = new Date()): Promise<{ sent: number; failed: number }> {
  const today = torontoDay(now);
  const hour = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(now));
  if (hour < 7 || hour >= 12) return { sent: 0, failed: 0 };
  const { data, error } = await db().from("registrations").select("id, status, player_first_name, player_last_name, parent_name, parent_email, trial_activity_id").eq("is_trial", true).not("partner_code", "is", null).not("trial_activity_id", "is", null).gte("trial_date", today).lt("trial_date", plus(today, 1));
  if (error) throw new Error(error.message);
  const regs = (data as any[]).filter((r) => r.parent_email && !["cancelled", "unavailable", "paid"].includes(r.status));
  if (!regs.length) return { sent: 0, failed: 0 };
  const [{ data: logs, error: e1 }, { data: acts, error: e2 }] = await Promise.all([db().from("outreach_log").select("registration_id").eq("campaign", TODAY_CAMPAIGN).in("registration_id", regs.map((r) => r.id)), db().from("coach_activities").select("id, activity_date, start_time, end_time, title, activity_type, location, organization, mcs_cancelled").in("id", regs.map((r) => r.trial_activity_id))]);
  if (e1 || e2) throw new Error((e1 ?? e2).message);
  const sentTo = new Set((logs as any[]).map((l) => l.registration_id));
  const { logOutreach } = await import("@/lib/outreach");
  let sent = 0;
  let failed = 0;
  for (const r of regs) {
    const raw = (acts as any[]).find((a) => a.id === r.trial_activity_id && !a.mcs_cancelled);
    const activity = raw ? toActivity(raw) : null;
    if (!todayMailDue(activity, today, hour, sentTo.has(r.id))) continue;
    const mail = trialTodayEmail({ girl: r.player_first_name ?? "", parentName: r.parent_name ?? "", activity: activity! });
    const res: any = await getResendClient().emails.send({ to: r.parent_email, cc: CHRISTINE, ...mail } as never).catch((e: unknown) => ({ error: e }));
    if (res?.error) {
      failed++;
      continue;
    }
    sent++;
    await logOutreach({ parentEmail: r.parent_email, parentName: r.parent_name, playerName: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim(), registrationId: r.id, campaign: TODAY_CAMPAIGN, subject: mail.subject, kind: "relance", notes: "Automatique, le matin de l'essai." });
  }
  return { sent, failed };
}


import { randomBytes } from "crypto";

import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { parseSavedQuiz } from "@/lib/trial-quiz";
import { eveReminderDue, notForGirlsTrial, noticeKind, suggestActivities, toNotice, trialEmail, trialEveEmail, trialState, type TrialActivity, type TrialNotice } from "@/lib/trial-schedule";

/** Date d'essai d'une fille (JP, 8 déc. 2026) : activités proposées, aperçu du courriel, envoi après confirmation de
 *  l'admin, courriel de changement, confirmation de la famille par son lien. Règles : trial-schedule.ts. */

const db = () => getSupabaseAdminClient() as any;
const CHRISTINE = "Christinedurand.2@hotmail.com";
const todayLocal = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const REG_COLUMNS = "id, season_id, status, is_trial, player_first_name, player_last_name, player_dob, parent_name, parent_email, trial_date, trial_activity_id, trial_token, trial_notice_at, trial_notice, trial_confirmed_at, trial_quiz, partner_code";

const toActivity = (a: any): TrialActivity => ({
  id: a.id,
  date: String(a.activity_date).slice(0, 10),
  start: String(a.start_time ?? "").slice(0, 5),
  end: a.end_time ? String(a.end_time).slice(0, 5) : null,
  title: String(a.title || a.category || a.activity_type || "Activité"),
  type: String(a.activity_type ?? ""),
  location: a.location ?? null
});

async function getReg(registrationId: string) {
  const { data, error } = await db().from("registrations").select(REG_COLUMNS).eq("id", registrationId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || !data.is_trial) throw new Error("Essai introuvable.");
  return data as any;
}

/** Pratiques et matchs de filles de l'Académie des 28 prochains jours, ceux de son année d'abord. */
export async function getTrialChoices(registrationId: string): Promise<{ choices: (TrialActivity & { suggested: boolean })[]; currentId: string | null; birthYear: number | null }> {
  const reg = await getReg(registrationId);
  const today = todayLocal();
  const { data, error } = await db()
    .from("coach_activities")
    .select("id, activity_date, start_time, end_time, title, category, activity_type, location, organization, mcs_cancelled")
    .gte("activity_date", today)
    .lte("activity_date", addDays(today, 28))
    .order("activity_date")
    .order("start_time");
  if (error) throw new Error(error.message);
  const acts = ((data ?? []) as any[]).filter((a) => !a.mcs_cancelled && /pratique|match/i.test(String(a.activity_type ?? "")) && !notForGirlsTrial({ title: String(a.title ?? ""), type: String(a.activity_type ?? ""), organization: a.organization }));
  const birthYear = reg.player_dob ? Number(String(reg.player_dob).slice(0, 4)) : null;
  return { choices: suggestActivities(acts.map(toActivity), birthYear), currentId: reg.trial_activity_id ?? parseSavedQuiz(reg.trial_quiz)?.wishActivityId ?? null, birthYear };
}

async function loadActivity(activityId: string): Promise<TrialActivity> {
  const { data, error } = await db().from("coach_activities").select("id, activity_date, start_time, end_time, title, category, activity_type, location").eq("id", activityId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Activité introuvable.");
  return toActivity(data);
}

const confirmUrl = async (token: string) => {
  const { env } = await import("@/lib/env");
  return `${env.publicSiteUrl}/essai/${token}`;
};

export interface TrialPreview {
  kind: "confirmation" | "changement" | "aucun";
  to: string | null;
  subject: string;
  text: string;
  activity: TrialActivity;
}

/** Ce qui partira si l'admin confirme (rien n'est enregistré ni envoyé). */
export async function previewTrial(registrationId: string, activityId: string): Promise<TrialPreview> {
  const [reg, activity] = await Promise.all([getReg(registrationId), loadActivity(activityId)]);
  const previous = (reg.trial_notice_at ? reg.trial_notice : null) as TrialNotice | null;
  const kind = noticeKind(previous, activity);
  const mail = trialEmail({ kind: kind === "aucun" ? "confirmation" : kind, playerFirstName: reg.player_first_name ?? "", parentName: reg.parent_name ?? "", activity, previous, confirmUrl: await confirmUrl(reg.trial_token ?? "…"), gift: Boolean(reg.partner_code) });
  return { kind, to: String(reg.parent_email ?? "").trim() || null, subject: mail.subject, text: mail.text, activity };
}

/** Enregistre la date (activité précise) et envoie le courriel de confirmation ou de changement à la famille, avec
 *  Christine en copie. Un changement remet la confirmation de la famille à zéro. `send: false` = date notée sans courriel
 *  (ex. famille déjà prévenue autrement). */
export async function scheduleTrial(input: { registrationId: string; activityId: string; actor: string; send?: boolean; inviteUrl?: string | null }): Promise<{ kind: TrialPreview["kind"]; sent: boolean }> {
  const [reg, activity] = await Promise.all([getReg(input.registrationId), loadActivity(input.activityId)]);
  if (["cancelled", "unavailable"].includes(reg.status)) throw new Error("Cet essai est annulé.");
  const previous = (reg.trial_notice_at ? reg.trial_notice : null) as TrialNotice | null;
  const kind = noticeKind(previous, activity);
  const token: string = reg.trial_token || randomBytes(18).toString("base64url");
  const to = String(reg.parent_email ?? "").trim();
  const send = input.send !== false && kind !== "aucun" && Boolean(to);
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { trial_date: activity.date, trial_activity_id: activity.id, trial_token: token, updated_at: now };
  if (kind !== "aucun") patch.trial_confirmed_at = null;
  if (send || input.send === false) {
    patch.trial_notice_at = now;
    patch.trial_notice = toNotice(activity);
  }
  const { error } = await db().from("registrations").update(patch).eq("id", reg.id);
  if (error) throw new Error(error.message);

  if (send) {
    const mail = trialEmail({ kind: kind as "confirmation" | "changement", playerFirstName: reg.player_first_name ?? "", parentName: reg.parent_name ?? "", activity, previous, confirmUrl: await confirmUrl(token), gift: Boolean(reg.partner_code), inviteUrl: input.inviteUrl });
    const { getResendClient } = await import("@/lib/resend");
    const res: any = await getResendClient().emails.send({ to, cc: CHRISTINE, subject: mail.subject, html: mail.html, text: mail.text } as never);
    if (res?.error) throw new Error(`Date notée, mais le courriel n'est pas parti : ${res.error.message}`);
    const { logOutreach } = await import("@/lib/outreach");
    const name = `${String(reg.player_first_name ?? "").trim()} ${String(reg.player_last_name ?? "").trim()}`.trim();
    await logOutreach({
      parentEmail: to,
      parentName: reg.parent_name,
      playerName: name,
      registrationId: reg.id,
      campaign: "Essai",
      subject: mail.subject,
      kind: "relance",
      notes: kind === "changement" ? `Date d'essai changée : ${activity.date} ${activity.start}, ${activity.title} (au lieu du ${previous?.date} ${previous?.start}). Par ${input.actor}.` : `Essai confirmé : ${activity.date} ${activity.start}, ${activity.title}. Par ${input.actor}.`,
      trialRef: `registrations:${reg.id}`,
      // Une nouvelle journée = essai reporté (compté dans les résultats des essais).
      trialStep: kind === "confirmation" ? "contact" : previous && previous.date !== activity.date && activity.date > new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) ? "reportee" : null
    });
  }
  const { logAudit } = await import("@/lib/audit-repo");
  await logAudit({ actorRole: "admin", actorLabel: input.actor, action: "essai-date", entityType: "registration", entityId: reg.id, entityLabel: `${reg.player_first_name ?? ""} ${reg.player_last_name ?? ""}`.trim(), before: previous, after: { ...toNotice(activity), courriel: send } }).catch(() => null);
  return { kind, sent: send };
}

/** La famille confirme la présence de sa fille (lien du courriel). */
export async function confirmTrialByToken(token: string): Promise<{ ok: boolean; playerFirstName?: string; activity?: TrialActivity | null; already?: boolean }> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { ok: false };
  const { data } = await db().from("registrations").select("id, status, player_first_name, trial_activity_id, trial_confirmed_at").eq("trial_token", token).maybeSingle();
  if (!data || ["cancelled", "unavailable"].includes(data.status)) return { ok: false };
  const activity = data.trial_activity_id ? await loadActivity(data.trial_activity_id).catch(() => null) : null;
  if (data.trial_confirmed_at) return { ok: true, already: true, playerFirstName: data.player_first_name ?? "", activity };
  await db().from("registrations").update({ trial_confirmed_at: new Date().toISOString() }).eq("id", data.id);
  return { ok: true, playerFirstName: data.player_first_name ?? "", activity };
}

/** Ce que la page famille montre avant de confirmer. */
export async function getTrialByToken(token: string): Promise<{ playerFirstName: string; activity: TrialActivity | null; confirmedAt: string | null } | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const { data } = await db().from("registrations").select("status, player_first_name, trial_activity_id, trial_confirmed_at").eq("trial_token", token).maybeSingle();
  if (!data || ["cancelled", "unavailable"].includes(data.status)) return null;
  const activity = data.trial_activity_id ? await loadActivity(data.trial_activity_id).catch(() => null) : null;
  return { playerFirstName: data.player_first_name ?? "", activity, confirmedAt: data.trial_confirmed_at ?? null };
}

export interface TrialInfo {
  registrationId: string;
  birthYear: number | null;
  activity: TrialActivity | null;
  noticeAt: string | null;
  confirmedAt: string | null;
  /** L'académie partenaire qui l'a envoyée. */
  partner: string | null;
  state: ReturnType<typeof trialState>;
}

/** L'essai de chaque inscription : activité, courriel envoyé, présence confirmée. */
export async function getTrialInfos(registrationIds: string[]): Promise<Map<string, TrialInfo>> {
  const out = new Map<string, TrialInfo>();
  if (!registrationIds.length) return out;
  const { data } = await db().from("registrations").select("id, player_dob, trial_date, trial_activity_id, trial_notice_at, trial_confirmed_at, partner_code, acquisition_detail").in("id", registrationIds);
  const rows = (data ?? []) as any[];
  const actIds = [...new Set(rows.map((r) => r.trial_activity_id).filter(Boolean))];
  const { data: acts } = actIds.length ? await db().from("coach_activities").select("id, activity_date, start_time, end_time, title, category, activity_type, location").in("id", actIds) : { data: [] };
  const byId = new Map(((acts ?? []) as any[]).map((a) => [a.id, toActivity(a)]));
  for (const r of rows) {
    const trialDate = r.trial_date ? String(r.trial_date).slice(0, 10) : null;
    out.set(r.id, {
      registrationId: r.id,
      birthYear: r.player_dob ? Number(String(r.player_dob).slice(0, 4)) : null,
      activity: byId.get(r.trial_activity_id) ?? null,
      noticeAt: r.trial_notice_at ?? null,
      confirmedAt: r.trial_confirmed_at ?? null,
      partner: r.partner_code ? (r.acquisition_detail || r.partner_code) : null,
      state: trialState({ trialDate, noticeAt: r.trial_notice_at ?? null, confirmedAt: r.trial_confirmed_at ?? null })
    });
  }
  return out;
}

/** Rappel automatique la veille de l'essai (cron horaire `mcs-robot`, 16 h à 20 h) : un courriel par fille,
 *  noté dans l'entonnoir (étape « rappel »), jamais deux fois. Christine en copie. */
export async function runTrialEveReminders(now = new Date()): Promise<{ sent: number; failed: number; skipped: number }> {
  const today = todayLocal();
  const hour = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "numeric", hourCycle: "h23" }).format(now));
  const tomorrow = addDays(today, 1);
  if (hour < 16 || hour >= 20) return { sent: 0, failed: 0, skipped: 0 };
  const { data, error } = await db()
    .from("registrations")
    .select(REG_COLUMNS)
    .eq("is_trial", true)
    .not("trial_activity_id", "is", null)
    .gte("trial_date", tomorrow)
    .lt("trial_date", addDays(tomorrow, 1));
  if (error) throw new Error(error.message);
  const regs = ((data ?? []) as any[]).filter((r) => r.parent_email && r.trial_token && !["cancelled", "unavailable", "paid"].includes(r.status));
  if (!regs.length) return { sent: 0, failed: 0, skipped: 0 };
  const refs = regs.map((r) => `registrations:${r.id}`);
  const { data: logs } = await db().from("outreach_log").select("trial_ref, sent_at").eq("trial_step", "rappel").in("trial_ref", refs).gte("sent_at", addDays(today, -3));
  const reminded = new Set(((logs ?? []) as any[]).map((l) => l.trial_ref));
  const { getResendClient } = await import("@/lib/resend");
  const { logOutreach } = await import("@/lib/outreach");
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const reg of regs) {
    const activity = await loadActivity(reg.trial_activity_id).catch(() => null);
    const due = eveReminderDue({ trialDate: activity?.date ?? null, today, hour, alreadyReminded: reminded.has(`registrations:${reg.id}`), cancelled: !activity });
    if (!due || !activity) {
      skipped += 1;
      continue;
    }
    const mail = trialEveEmail({ playerFirstName: reg.player_first_name ?? "", parentName: reg.parent_name ?? "", activity, confirmUrl: await confirmUrl(reg.trial_token), confirmed: Boolean(reg.trial_confirmed_at), gift: Boolean(reg.partner_code) });
    const to = String(reg.parent_email).trim();
    const res: any = await getResendClient().emails.send({ to, cc: CHRISTINE, subject: mail.subject, html: mail.html, text: mail.text } as never).catch((e: unknown) => ({ error: { message: e instanceof Error ? e.message : "erreur" } }));
    if (res?.error) {
      failed += 1;
      continue;
    }
    sent += 1;
    await logOutreach({
      parentEmail: to,
      parentName: reg.parent_name,
      playerName: `${String(reg.player_first_name ?? "").trim()} ${String(reg.player_last_name ?? "").trim()}`.trim(),
      registrationId: reg.id,
      campaign: "Essai",
      subject: mail.subject,
      kind: "relance",
      notes: `Rappel automatique de la veille : ${activity.date} ${activity.start}, ${activity.title}.`,
      trialRef: `registrations:${reg.id}`,
      trialStep: "rappel"
    }).catch(() => null);
  }
  return { sent, failed, skipped };
}

import { CLUB_ID } from "@/lib/club";
import { logCommunication } from "@/lib/communications-repo";
import { env } from "@/lib/env";
import { getResendClient, isEmailConfigured } from "@/lib/resend";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { exactEmail } from "@/lib/parent-password";
import { hasFinalAnswer } from "@/lib/tournaments-core";

/** Courriels programmés : préparés d'avance (ex. « préviens les parents demain 8 h »), envoyés par le cron horaire
 *  (`api/cron/mcs-robot`, chaque heure à 5 min) dès que leur heure est passée. Un courriel par famille. */

function db() {
  return getSupabaseAdminClient() as any;
}

export interface ScheduledEmailInput {
  sendAt: string;
  to: string;
  cc?: string | null;
  subject: string;
  html: string;
  text?: string | null;
  campaign: string;
  parentName?: string | null;
  playerName?: string | null;
  /** Ex. « survey_invite:<id> » : l'invitation du sondage est marquée envoyée à l'envoi. */
  ref?: string | null;
}

/** Une invitation de sondage envoyée par un envoi programmé passe à « envoyée », et son sondage aussi. */
async function markSurveyInviteSent(ref: unknown): Promise<void> {
  if (!String(ref ?? "").startsWith("survey_invite:")) return;
  const at = new Date().toISOString();
  const { data: inv } = await db().from("survey_invites").update({ sent_at: at }).eq("id", String(ref).slice("survey_invite:".length)).is("sent_at", null).select("survey_id");
  const surveyId = (inv as any[] | null)?.[0]?.survey_id;
  if (surveyId) await db().from("surveys").update({ status: "envoye", sent_at: at }).eq("id", surveyId).eq("status", "brouillon");
}

export interface ScheduledMcsPostInput {
  sendAt: string;
  /** Courriel du parent : gardé pour le suivi (rien n'est envoyé à cette adresse par le site). */
  to: string;
  subject: string;
  html: string;
  campaign: string;
  teamId: number;
  seasonId: number;
  memberIds: number[];
  parentName?: string | null;
  playerName?: string | null;
  /** Ex. « survey_invite:<id> » : l'invitation du sondage est marquée envoyée à la publication. */
  ref?: string | null;
}

/** Publications privées MonClubSportif programmées (un lien personnel par famille, ex. un sondage), faites par le robot. */
export async function scheduleMcsPosts(rows: ScheduledMcsPostInput[]): Promise<number> {
  if (!rows.length) return 0;
  const { error } = await db()
    .from("scheduled_emails")
    .insert(rows.map((r) => ({ club_id: CLUB_ID, channel: "mcs", send_at: r.sendAt, to_email: r.to, subject: r.subject, html: r.html, campaign: r.campaign, parent_name: r.parentName ?? null, player_name: r.playerName ?? null, mcs_team_id: r.teamId, mcs_season_id: r.seasonId, mcs_member_ids: r.memberIds, ref: r.ref ?? null })));
  if (error) throw new Error(error.message);
  return rows.length;
}

/** Fait les publications MonClubSportif dont l'heure est passée (au plus 60 par passage). */
export async function sendDueMcsPosts(now = new Date()): Promise<{ posted: number; failed: number; skipped?: string }> {
  const { data } = await db().from("scheduled_emails").select("*").eq("club_id", CLUB_ID).eq("channel", "mcs").eq("status", "en_attente").lte("send_at", now.toISOString()).order("send_at").limit(60);
  const rows = (data ?? []) as any[];
  if (!rows.length) return { posted: 0, failed: 0 };
  const { openRobotSession } = await import("@/lib/mcs-robot-runner");
  const session = await openRobotSession();
  if (!session) return { posted: 0, failed: 0, skipped: "Compte robot MonClubSportif pas enregistré." };
  let posted = 0;
  let failed = 0;
  const campaigns = new Map<string, { subject: string; count: number }>();
  for (const e of rows) {
    const { data: claimed } = await db().from("scheduled_emails").update({ status: "envoye", sent_at: new Date().toISOString() }).eq("id", e.id).eq("status", "en_attente").select("id");
    if (!claimed?.length) continue;
    try {
      await session.createPost(e.mcs_team_id, e.mcs_season_id, { subject: e.subject, html: e.html, to: e.mcs_member_ids ?? [], notify: true });
      posted++;
      await markSurveyInviteSent(e.ref);
      const c = campaigns.get(e.campaign ?? e.subject) ?? { subject: e.subject, count: 0 };
      c.count++;
      campaigns.set(e.campaign ?? e.subject, c);
    } catch (err) {
      failed++;
      await db().from("scheduled_emails").update({ status: "echec", sent_at: null, error: err instanceof Error ? err.message.slice(0, 500) : "erreur" }).eq("id", e.id);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  for (const [campaign, c] of campaigns) {
    await logCommunication({ senderRole: "admin", targetType: "parents", targetLabel: `Publication MonClubSportif programmée : ${campaign}`, targetCriteria: {} as never, subject: c.subject, body: "", recipientCount: c.count }).catch(() => null);
  }
  return { posted, failed };
}

export async function scheduleEmails(rows: ScheduledEmailInput[]): Promise<number> {
  if (!rows.length) return 0;
  const { error } = await db()
    .from("scheduled_emails")
    .insert(rows.map((r) => ({ club_id: CLUB_ID, send_at: r.sendAt, to_email: r.to, cc: r.cc ?? null, subject: r.subject, html: r.html, text_body: r.text ?? null, campaign: r.campaign, parent_name: r.parentName ?? null, player_name: r.playerName ?? null, ref: r.ref ?? null })));
  if (error) throw new Error(error.message);
  return rows.length;
}

export interface ScheduledCampaign {
  campaign: string;
  channel: "email" | "mcs";
  sendAt: string;
  status: "en_attente" | "envoye" | "echec" | "annule";
  count: number;
  failed: number;
  subject: string;
  preview: string;
  who: string[];
}

const plain = (html: string) => html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\n{3,}/g, "\n\n").trim();

/** Tout ce qui est programmé (courriels et publications MonClubSportif), regroupé par envoi, et ce qui est parti
 *  ces 14 derniers jours : la page « Messages et tâches programmés ». */
export async function listScheduledCampaigns(): Promise<{ upcoming: ScheduledCampaign[]; recent: ScheduledCampaign[] }> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data } = await db()
    .from("scheduled_emails")
    .select("campaign, channel, send_at, status, subject, html, text_body, player_name, parent_name, sent_at")
    .eq("club_id", CLUB_ID)
    .or(`status.eq.en_attente,and(status.in.(envoye,echec),send_at.gte.${since})`)
    .order("send_at");
  const groups = new Map<string, ScheduledCampaign>();
  for (const r of (data ?? []) as any[]) {
    const pending = r.status === "en_attente";
    const key = `${pending ? "a" : "b"}|${r.campaign ?? r.subject}|${r.channel ?? "email"}`;
    const g: ScheduledCampaign = groups.get(key) ?? { campaign: r.campaign ?? r.subject, channel: r.channel === "mcs" ? "mcs" : "email", sendAt: r.send_at, status: r.status, count: 0, failed: 0, subject: r.subject, preview: r.text_body || plain(r.html ?? ""), who: [] as string[] };
    if (r.status === "echec") g.failed++;
    if (r.status !== "annule") g.count++;
    if (r.send_at < g.sendAt) g.sendAt = r.send_at;
    const who = r.player_name || r.parent_name;
    if (who && g.who.length < 200) g.who.push(who);
    groups.set(key, g);
  }
  const all = [...groups.entries()];
  return {
    upcoming: all.filter(([k]) => k.startsWith("a|")).map(([, g]) => g),
    recent: all.filter(([k]) => k.startsWith("b|")).map(([, g]) => g).sort((a, b) => b.sendAt.localeCompare(a.sendAt))
  };
}

export async function listPendingEmails() {
  const { data } = await db().from("scheduled_emails").select("id, send_at, to_email, subject, campaign, player_name").eq("club_id", CLUB_ID).eq("status", "en_attente").order("send_at");
  return (data ?? []) as { id: string; send_at: string; to_email: string; subject: string; campaign: string | null; player_name: string | null }[];
}

export async function cancelScheduledEmails(filter: { id?: string; campaign?: string }): Promise<void> {
  let q = db().from("scheduled_emails").update({ status: "annule" }).eq("club_id", CLUB_ID).eq("status", "en_attente");
  if (filter.id) q = q.eq("id", filter.id);
  if (filter.campaign) q = q.eq("campaign", filter.campaign);
  await q;
}

/** À partir de combien de courriels une campagne est un « envoi de masse ». */
const MASS_FROM = 5;

/** Envoie les courriels dont l'heure est passée (au plus 60 par passage, une pause entre chaque pour Gmail). */
export async function sendDueEmails(now = new Date()): Promise<{ sent: number; failed: number }> {
  if (!isEmailConfigured()) return { sent: 0, failed: 0 };
  const { data } = await db().from("scheduled_emails").select("*").eq("club_id", CLUB_ID).eq("channel", "email").eq("status", "en_attente").lte("send_at", now.toISOString()).order("send_at").limit(60);
  let sent = 0;
  let failed = 0;
  const campaigns = new Map<string, { subject: string; body: string; count: number }>();
  for (const e of (data ?? []) as any[]) {
    // Rappel de tournoi (« tournoi-relance:<réponse>:<n> ») : annulé si la famille a donné sa réponse finale entre-temps.
    if (String(e.ref ?? "").startsWith("tournoi-relance:")) {
      const responseId = String(e.ref).split(":")[1];
      const { data: tr } = await db().from("tournament_responses").select("response, lodging").eq("id", responseId).maybeSingle();
      const row = tr as { response: string | null; lodging: string | null } | null;
      if (!row || hasFinalAnswer(row.response, row.lodging)) {
        await db().from("scheduled_emails").update({ status: "annule" }).eq("id", e.id).eq("status", "en_attente");
        continue;
      }
    }
    // Rappel du bulletin (« bulletin-rappel:<courriel>:<n> », JP 16 déc. 2026) : annulé si le parent a déjà répondu
    // au questionnaire qui ouvre le bulletin.
    if (String(e.ref ?? "").startsWith("bulletin-rappel:")) {
      const email = String(e.ref).split(":")[1] ?? "";
      const { data: done } = await db().from("survey_invites").select("id, survey:surveys!inner(kind)").eq("survey.kind", "bulletin").ilike("parent_email", exactEmail(email)).not("responded_at", "is", null).limit(1);
      if (done?.length) {
        await db().from("scheduled_emails").update({ status: "annule" }).eq("id", e.id).eq("status", "en_attente");
        continue;
      }
    }
    // Rappel de paiement d'une place de tournoi (« tournoi-paiement:<réponse> ») : annulé si la place n'est plus offerte (payée, retirée).
    if (String(e.ref ?? "").startsWith("tournoi-paiement:")) {
      const { data: tr } = await db().from("tournament_responses").select("offer_status").eq("id", String(e.ref).split(":")[1]).maybeSingle();
      if ((tr as { offer_status?: string } | null)?.offer_status !== "offerte") {
        await db().from("scheduled_emails").update({ status: "annule" }).eq("id", e.id).eq("status", "en_attente");
        continue;
      }
    }
    // Relance d'un club pour une plage de match (« match-relance:<plage>:<club>:<n> ») : annulée si la plage est payée
    // ou n'est plus réservée pour ce club.
    if (String(e.ref ?? "").startsWith("match-relance:")) {
      const [, slotId, orgKey] = String(e.ref).split(":");
      const { data: sl } = await db().from("match_slots").select("planned_org_key").eq("id", slotId).maybeSingle();
      const { data: paid } = await db().from("match_slot_bookings").select("id").eq("slot_id", slotId).eq("status", "paid").limit(1);
      if ((sl as { planned_org_key?: string | null } | null)?.planned_org_key !== orgKey || (paid ?? []).length) {
        await db().from("scheduled_emails").update({ status: "annule" }).eq("id", e.id).eq("status", "en_attente");
        continue;
      }
    }
    // Promotion d'un programme à dates fixes (« programme-promo:<slug>:<courriel>:<n> », JP 17 déc. 2026) : annulée si
    // la famille s'y est inscrite (ou mise en liste d'attente) entre-temps, ou si le programme est plein.
    if (String(e.ref ?? "").startsWith("programme-promo:")) {
      const [, slug, email] = String(e.ref).split(":");
      const { data: reg } = await db().from("session_program_registrations").select("id").eq("program_slug", slug).ilike("parent_email", exactEmail(email ?? "")).in("status", ["paid", "confirmed", "waitlist", "pending"]).limit(1);
      const { data: prog } = await db().from("session_programs").select("max_capacity").eq("slug", slug).maybeSingle();
      const held = prog ? await import("@/lib/private-programs-repo").then((m) => m.countHeldPlaces(slug)).catch(() => 0) : 0;
      if (reg?.length || (prog && held >= Number((prog as { max_capacity: number }).max_capacity))) {
        await db().from("scheduled_emails").update({ status: "annule" }).eq("id", e.id).eq("status", "en_attente");
        continue;
      }
    }
    // Rappel d'une offre personnelle (« offre-rappel:<jeton> », JP 21 déc. 2026) : annulé si elle est payée ou expirée.
    if (String(e.ref ?? "").startsWith("offre-rappel:")) {
      const { data: offer } = await db().from("special_offers").select("paid_at, expires_at").eq("token", String(e.ref).slice("offre-rappel:".length)).maybeSingle();
      const o = offer as { paid_at: string | null; expires_at: string } | null;
      if (!o || o.paid_at || Date.parse(o.expires_at) <= now.getTime()) {
        await db().from("scheduled_emails").update({ status: "annule" }).eq("id", e.id).eq("status", "en_attente");
        continue;
      }
    }
    // Envoi de masse : Christine reçoit un seul exemplaire (JP, 21 déc. 2026), pas une copie de chaque courriel.
    if (e.cc && e.campaign && /christinedurand/i.test(String(e.cc))) {
      const since = new Date(now.getTime() - 14 * 86_400_000).toISOString();
      const [{ count }, { data: copied }] = await Promise.all([
        db().from("scheduled_emails").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).eq("campaign", e.campaign).gte("created_at", since),
        db().from("scheduled_emails").select("id").eq("club_id", CLUB_ID).eq("campaign", e.campaign).eq("status", "envoye").ilike("cc", "%christinedurand%").gte("sent_at", since).neq("id", e.id).limit(1)
      ]);
      if ((count ?? 0) >= MASS_FROM && copied?.length) {
        e.cc = null;
        await db().from("scheduled_emails").update({ cc: null }).eq("id", e.id);
      }
    }
    // Réservé avant l'envoi : un deuxième passage en même temps ne l'enverra pas deux fois.
    const { data: claimed } = await db().from("scheduled_emails").update({ status: "envoye", sent_at: new Date().toISOString() }).eq("id", e.id).eq("status", "en_attente").select("id");
    if (!claimed?.length) continue;
    try {
      const res = await getResendClient().emails.send({ from: env.resendFrom, to: e.to_email, ...(e.cc ? { cc: e.cc } : {}), subject: e.subject, html: e.html, ...(e.text_body ? { text: e.text_body } : {}) } as never);
      const err = (res as { error?: { message: string } | null })?.error;
      if (err) throw new Error(err.message);
      sent++;
      await markSurveyInviteSent(e.ref);
      const c = campaigns.get(e.campaign ?? e.subject) ?? { subject: e.subject, body: e.text_body ?? "", count: 0 };
      c.count++;
      campaigns.set(e.campaign ?? e.subject, c);
    } catch (err) {
      failed++;
      await db().from("scheduled_emails").update({ status: "echec", sent_at: null, error: err instanceof Error ? err.message.slice(0, 500) : "erreur" }).eq("id", e.id);
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  for (const [campaign, c] of campaigns) {
    await logCommunication({ senderRole: "admin", targetType: "parents", targetLabel: `Envoi programmé : ${campaign}`, targetCriteria: {} as never, subject: c.subject, body: c.body.slice(0, 4000), recipientCount: c.count }).catch(() => null);
  }
  return { sent, failed };
}

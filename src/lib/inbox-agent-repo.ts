import Anthropic from "@anthropic-ai/sdk";

import { getAcademyKnowledge, proposeKnowledgeEntry, todayIso } from "@/lib/academy-knowledge-repo";
import { longDate, frTime, localDay, localClock } from "@/lib/academy-knowledge";
import { logAudit } from "@/lib/audit-repo";
import { CLUB_ID } from "@/lib/club";
import { getFamilySchedule } from "@/lib/family-schedule";
import {
  automatedReason,
  BODY_PURGE_DAYS,
  CATEGORY_LABEL,
  CHRISTINE_EMAIL,
  isTeamAddress,
  finalStatus,
  guardDraft,
  isPlainThanks,
  addressingOf,
  scopeOf,
  LOOKBACK_DAYS,
  lowEmail,
  OUR_ADDRESSES,
  readCheck,
  readSettings,
  readWriter,
  referencesFor,
  replySubject,
  sendWindowOpen,
  sensitiveTopic,
  jpOnlyTopic,
  themeOf,
  gmailLabel,
  replyDueAt,
  replyRound,
  wordCount,
  otherChildrenIn,
  forbiddenToShare,
  reusableAnswer,
  shareableText,
  FOLLOW_UP_CATEGORIES,
  type Theme,
  SETTINGS_KEY,
  SIGN_OFF,
  splitQuoted,
  STATUS_LABEL,
  taskRef,
  VERIFIER_RULES,
  VERIFIER_SCHEMA,
  WRITER_RULES,
  WRITER_SCHEMA,
  type AgentSettings,
  type Category,
  type DraftCheck,
  type InboxStatus,
  type Route,
  type SenderKind,
  type WriterOutput
} from "@/lib/inbox-agent";
import { decisionsForWriter, similarDecisions, type JpDecision } from "@/lib/jp-decisions";
import { getDecisions, rememberReply } from "@/lib/jp-decisions-repo";
import { getMailConfig } from "@/lib/mail-config";
import { markRepliedAsRead } from "@/lib/inbox-mark-read";
import { logOutreach } from "@/lib/outreach";
import { exactEmail } from "@/lib/parent-password";
import { getResendClient } from "@/lib/resend";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Agent administratif des courriels (JP, 16 déc. 2026 ; P8.5.01, A01, AU16) : lecture d'info@, reconnaissance des
 *  familles, rédaction et relecture des réponses, envoi dans le fil. Règles pures : inbox-agent.ts.
 *  Mode assistant par défaut : rien ne part sans le clic de JP (ou de la gérante pour une réponse d'information) ;
 *  l'interrupteur « Envoi automatique » de JP laisse partir seules, de 5 h à minuit, les réponses d'information
 *  certaines et vérifiées. Argent, information confidentielle, sécurité, annulation : toujours JP (jpOnlyTopic). */

function db() {
  return getSupabaseAdminClient() as any;
}

const MODEL = "claude-opus-5-5";
const PENDING: InboxStatus[] = ["nouveau", "a_rediger", "a_approuver", "attend_jp", "pret"];
const APPROVAL_TASK = "courriels:a-approuver";
const ADMIN_URL = "https://www.newvalkyria.com/admin/communications/courriels";

export const canWriteWithClaude = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

export interface InboxRow {
  /** Décisions de JP dans des situations semblables (écran de JP seulement). */
  past?: JpDecision[];
  id: string;
  message_id: string;
  thread_id: string | null;
  from_email: string;
  from_name: string | null;
  subject: string | null;
  received_at: string;
  references_header: string | null;
  body_text: string | null;
  quoted_text: string | null;
  sender_kind: SenderKind;
  sender: SenderInfo | null;
  category: Category | null;
  route: Route | null;
  reason: string | null;
  status: InboxStatus;
  draft_subject: string | null;
  draft_body: string | null;
  draft_facts: { fact: string; source: string }[] | null;
  draft_check: DraftCheck | null;
  drafted_by: string | null;
  drafted_at: string | null;
  approved_by: string | null;
  sent_at: string | null;
  sent_by: string | null;
  error: string | null;
  theme?: Theme | null;
  prev_outbound_at?: string | null;
  reply_round?: number | null;
}

export interface SenderInfo {
  kind: SenderKind;
  label: string;
  /** Ce que l'agent sait de cette personne (inscriptions, horaire, derniers envois), en lignes simples. */
  lines: string[];
  parentName: string | null;
  girls: string[];
}

/* ── Réglages ─────────────────────────────────────────────── */

export async function getAgentSettings(): Promise<AgentSettings> {
  const { data } = await db().from("app_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
  return readSettings(data?.value ?? null);
}

export async function setAgentSettings(patch: { autoSend?: boolean; paused?: boolean }, by: string): Promise<AgentSettings> {
  const cur = await getAgentSettings();
  const now = new Date().toISOString();
  const next: AgentSettings = {
    ...cur,
    ...(typeof patch.autoSend === "boolean" ? { autoSend: patch.autoSend, autoSendSince: patch.autoSend ? cur.autoSendSince ?? now : null } : {}),
    ...(typeof patch.paused === "boolean" ? { paused: patch.paused } : {}),
    updatedBy: by,
    updatedAt: now
  };
  const row = { club_id: CLUB_ID, key: SETTINGS_KEY, value: JSON.stringify(next), updated_at: now };
  const { data } = await db().from("app_settings").select("key").eq("key", SETTINGS_KEY).maybeSingle();
  const { error } = data ? await db().from("app_settings").update(row).eq("key", SETTINGS_KEY) : await db().from("app_settings").insert(row);
  if (error) throw new Error(error.message);
  // Interrupteur éteint : ce qui attendait l'envoi automatique redevient un brouillon à approuver.
  if (patch.autoSend === false) await db().from("inbox_messages").update({ status: "a_approuver", updated_at: now }).eq("club_id", CLUB_ID).eq("status", "pret");
  return next;
}

/* ── Qui écrit ────────────────────────────────────────────── */

const fullName = (a: unknown, b: unknown) => [a, b].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ");
const REG_STATUS: Record<string, string> = { paid: "payée", pending: "en attente de paiement", cancelled: "annulée", canceled: "annulée", waitlist: "liste d'attente", unavailable: "indisponible" };

/** Reconnaît l'expéditeur dans toutes les tables de l'académie (familles, éducateurs, partenaires, prospects) et
 *  rassemble ce que l'agent peut dire de lui. Seulement ses propres données, jamais celles d'une autre famille. */
export async function recognizeSender(email: string): Promise<SenderInfo> {
  const e = exactEmail(lowEmail(email));
  const [coach, staff, regs, sessions, sportEtudes, boys, prospects, clubs, sponsors, partners, outreach] = await Promise.all([
    db().from("coaches").select("first_name, last_name, role, status").ilike("email", e).limit(1).maybeSingle(),
    db().from("staff_members").select("full_name, role").ilike("email", e).limit(1).maybeSingle(),
    db().from("registrations").select("id, season_id, program_id, time_slot_template_id, status, is_trial, trial_date, player_first_name, player_last_name, parent_name, created_at").ilike("parent_email", e).order("created_at", { ascending: false }).limit(12),
    db().from("session_program_registrations").select("program_slug, status, player_first_name, player_last_name, parent_name").ilike("parent_email", e).limit(10),
    db().from("sport_etudes_registrations").select("status, player_first_name, player_last_name, parent_first_name, parent_last_name, target_sport_etudes_program").ilike("parent_email", e).limit(5),
    db().from("boys_trials").select("program_slug, trial_date, status, player_first_name, player_last_name, parent_name").ilike("parent_email", e).limit(5),
    db().from("trial_prospects").select("first_name, last_name, status, trial_on, parent_name").ilike("parent_email", e).limit(5),
    db().from("match_team_profiles").select("org_name, team_label, contact_name").ilike("contact_email", e).is("archived_at", null).limit(3),
    db().from("sponsors").select("company_name, contact_name, status").ilike("contact_email", e).limit(2),
    db().from("partnership_offers").select("company_name, contact_name, status").ilike("contact_email", e).limit(2),
    db().from("outreach_log").select("sent_at, subject, campaign, kind").ilike("parent_email", e).order("sent_at", { ascending: false }).limit(5)
  ]);
  const lines: string[] = [];
  const girls = new Set<string>();
  let parentName: string | null = null;
  let kind: SenderKind = "inconnu";
  let label = "Personne inconnue de l'académie";

  if (coach.data || staff.data) {
    kind = "educateur";
    label = coach.data ? `Éducateur : ${fullName(coach.data.first_name, coach.data.last_name)}${coach.data.role ? ` (${coach.data.role})` : ""}` : `Équipe : ${staff.data.full_name}${staff.data.role ? ` (${staff.data.role})` : ""}`;
    lines.push(label);
  }

  const regRows = (regs.data ?? []) as any[];
  if (regRows.length) {
    const seasonIds = [...new Set(regRows.map((r) => r.season_id).filter(Boolean))];
    const progIds = [...new Set(regRows.map((r) => r.program_id).filter(Boolean))];
    const slotIds = [...new Set(regRows.map((r) => r.time_slot_template_id).filter(Boolean))];
    const [{ data: seasons }, { data: progs }, { data: slots }] = await Promise.all([
      seasonIds.length ? db().from("seasons").select("id, label, is_active").in("id", seasonIds) : Promise.resolve({ data: [] }),
      progIds.length ? db().from("programs").select("id, season_id, name").in("id", progIds) : Promise.resolve({ data: [] }),
      slotIds.length ? db().from("time_slot_templates").select("id, day, start_time, end_time, location").in("id", slotIds) : Promise.resolve({ data: [] })
    ]);
    const season = new Map(((seasons ?? []) as any[]).map((s) => [s.id, s]));
    const prog = new Map(((progs ?? []) as any[]).map((p) => [`${p.season_id}|${p.id}`, p.name]));
    const slot = new Map(((slots ?? []) as any[]).map((s) => [s.id, s]));
    for (const r of regRows) {
      parentName = parentName ?? (r.parent_name || null);
      girls.add(String(r.player_first_name ?? "").trim());
      const s = season.get(r.season_id);
      const sl = slot.get(r.time_slot_template_id);
      const what = r.is_trial ? `essai${r.trial_date ? ` le ${longDate(String(r.trial_date))}` : ""}` : `programme ${prog.get(`${r.season_id}|${r.program_id}`) ?? r.program_id ?? "—"}`;
      lines.push(`Inscription de ${fullName(r.player_first_name, r.player_last_name)} · saison ${s?.label ?? "—"}${s?.is_active ? " (en cours)" : ""} · ${what}${sl ? ` · plage ${sl.day} de ${[frTime(sl.start_time), frTime(sl.end_time)].filter(Boolean).join(" à ")}${sl.location ? `, ${sl.location}` : ""}` : ""} · ${REG_STATUS[r.status] ?? r.status}`);
    }
    // L'horaire réel de MonClubSportif pour les filles payées de la saison en cours.
    const activeIds = regRows.filter((r) => r.status === "paid" && !r.is_trial && season.get(r.season_id)?.is_active).map((r) => r.id);
    const schedule = await getFamilySchedule(activeIds).catch(() => []);
    for (const g of schedule) {
      const p = g.practices.slice(0, 6).map((x) => `${longDate(x.date)} ${[frTime(x.start), frTime(x.end)].filter(Boolean).join(" à ")} (${x.group}${x.place ? `, ${x.place}` : ""})`);
      const m = g.matches.slice(0, 4).map((x) => `${longDate(x.date)} ${frTime(x.start) ?? ""} contre ${x.opponent ?? "adversaire à confirmer"}${x.place ? `, ${x.place}` : ""}`);
      lines.push(`Horaire de ${g.firstName} (MonClubSportif) : ${p.length ? `prochaines pratiques : ${p.join(" ; ")}` : "aucune pratique dans les 14 prochains jours"}${m.length ? ` · prochains matchs : ${m.join(" ; ")}` : ""}`);
    }
  }
  const sessionRows = (sessions.data ?? []) as any[];
  if (sessionRows.length) {
    const slugs = [...new Set(sessionRows.map((r) => r.program_slug))];
    const today = todayIso();
    const [{ data: progs }, { data: dates }] = await Promise.all([
      db().from("session_programs").select("slug, name, program_kind, presentation").in("slug", slugs),
      db().from("session_program_dates").select("program_slug, session_date, start_time, end_time, location").in("program_slug", slugs).gte("session_date", today).order("session_date").limit(40)
    ]);
    const name = new Map(((progs ?? []) as any[]).map((p) => [p.slug, p.name]));
    for (const r of sessionRows) {
      parentName = parentName ?? (r.parent_name || null);
      girls.add(String(r.player_first_name ?? "").trim());
      const next = ((dates ?? []) as any[]).filter((d) => d.program_slug === r.program_slug).slice(0, 4).map((d) => `${longDate(String(d.session_date))} ${[frTime(d.start_time), frTime(d.end_time)].filter(Boolean).join(" à ")}${d.location ? `, ${d.location}` : ""}`);
      lines.push(`Programme à dates fixes de ${fullName(r.player_first_name, r.player_last_name)} : ${name.get(r.program_slug) ?? r.program_slug} · ${REG_STATUS[r.status] ?? r.status}${next.length ? ` · prochaines dates : ${next.join(" ; ")}` : ""}`);
    }
    // Les consignes du tournoi où sa fille est inscrite (route, hôtel, déroulement), sans les lignes d'argent.
    for (const p of (progs ?? []) as any[]) {
      const info = p.program_kind === "tournoi" ? String(p.presentation?.tournament?.info ?? "") : "";
      const text = shareableText(info.replace(/\n{2,}/g, "\n")).replace(/\n/g, " ").trim();
      if (text) lines.push(`Consignes du tournoi ${p.name} : ${text.slice(0, 1800)}`);
    }
  }
  for (const r of (sportEtudes.data ?? []) as any[]) {
    parentName = parentName ?? (fullName(r.parent_first_name, r.parent_last_name) || null);
    girls.add(String(r.player_first_name ?? "").trim());
    lines.push(`Sport-Études : ${fullName(r.player_first_name, r.player_last_name)} · ${r.target_sport_etudes_program ?? ""} · ${REG_STATUS[r.status] ?? r.status}`);
  }
  for (const r of (boys.data ?? []) as any[]) {
    parentName = parentName ?? (r.parent_name || null);
    girls.add(String(r.player_first_name ?? "").trim());
    lines.push(`Essai garçons : ${fullName(r.player_first_name, r.player_last_name)} · ${r.program_slug}${r.trial_date ? ` · ${longDate(String(r.trial_date))}` : ""} · ${r.status}`);
  }
  if (regRows.length || sessionRows.length || (sportEtudes.data ?? []).length || (boys.data ?? []).length) {
    if (kind === "inconnu") kind = "famille";
    label = kind === "educateur" ? label : `Famille${parentName ? ` de ${parentName}` : ""}`;
  }
  if (kind === "inconnu" && (prospects.data ?? []).length) {
    kind = "prospect";
    const p = (prospects.data as any[])[0];
    label = `Prospect : ${fullName(p.first_name, p.last_name) || "fille à suivre"}`;
    for (const x of prospects.data as any[]) lines.push(`Fille à suivre : ${fullName(x.first_name, x.last_name)} · ${x.status}${x.trial_on ? ` · essai prévu le ${longDate(String(x.trial_on))}` : ""}`);
    parentName = p.parent_name ?? null;
  }
  const partnerRows = [...((clubs.data ?? []) as any[]).map((c) => `Club adverse : ${c.org_name}${c.team_label ? ` (${c.team_label})` : ""}`), ...((sponsors.data ?? []) as any[]).map((s) => `Commanditaire : ${s.company_name} (${s.status})`), ...((partners.data ?? []) as any[]).map((s) => `Offre de partenariat : ${s.company_name} (${s.status})`)];
  if (partnerRows.length) {
    if (kind === "inconnu") {
      kind = "partenaire";
      label = partnerRows[0];
    }
    lines.push(...partnerRows);
  }
  for (const o of (outreach.data ?? []) as any[]) lines.push(`Notre envoi du ${longDate(localDay(o.sent_at))} : ${o.subject ?? o.campaign} (${o.kind})`);
  return { kind, label, lines, parentName, girls: [...girls].filter(Boolean) };
}

/* ── Lecture de la boîte ──────────────────────────────────── */

interface Envelope {
  uid: number;
  messageId: string;
  threadId: string;
  gmailId: string | null;
  from: string;
  fromName: string | null;
  subject: string | null;
  date: Date;
  inReplyTo: string | null;
  references: string | null;
  headers: Record<string, string>;
  to: string[];
  cc: string[];
}

function parseHeaderBlock(buf: Buffer | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const text = String(buf ?? "").replace(/\r?\n[ \t]+/g, " ");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z-]+):\s*(.*)$/);
    if (m) out[m[1].toLowerCase()] = m[2].trim();
  }
  return out;
}

function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)[^>]*>/gi, "\n")
    .replace(/<blockquote[\s\S]*$/i, "\n> (texte cité)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface SyncResult {
  scanned: number;
  automated: number;
  added: number;
  answeredElsewhere: number;
  ignored: number;
  labeled?: number;
  skipped?: string;
}

/** Pose l'étiquette Gmail du thème sur les courriels gardés qui ne l'ont pas encore (boîte déjà ouverte). */
async function labelInGmail(client: any, uidOf: Map<string, number>): Promise<number> {
  const { data, error } = await db().from("inbox_messages").select("id, message_id, theme, sender_kind, sender, status, subject, body_text").eq("club_id", CLUB_ID).is("labeled_at", null).gte("received_at", new Date(Date.now() - (LOOKBACK_DAYS + 1) * 86_400_000).toISOString()).limit(300);
  if (error) throw new Error(error.message);
  const groups = new Map<string, { uids: number[]; ids: string[] }>();
  for (const r of (data ?? []) as any[]) {
    const uid = uidOf.get(r.message_id);
    if (!uid) continue;
    const theme: Theme = r.theme ?? themeOf({ kind: r.sender_kind, status: r.status, subject: r.subject, fresh: r.body_text ?? "", partnerKind: String(r.sender?.label ?? "").startsWith("Club adverse") || (r.sender?.lines ?? []).some((l: string) => l.startsWith("Club adverse")) ? "club" : "autre" });
    const label = gmailLabel(theme);
    const g = groups.get(label) ?? { uids: [], ids: [] };
    g.uids.push(uid);
    g.ids.push(r.id);
    groups.set(label, g);
    if (!r.theme) await db().from("inbox_messages").update({ theme }).eq("id", r.id);
  }
  let n = 0;
  for (const [label, g] of groups) {
    const ok = await client.messageFlagsAdd(g.uids, [label], { uid: true, useLabels: true });
    if (!ok) continue;
    await db().from("inbox_messages").update({ labeled_at: new Date().toISOString() }).in("id", g.ids);
    n += g.ids.length;
  }
  return n;
}

/** Relit les 10 derniers jours d'info@ (lecture seule, tous les messages) et range les courriels de personnes. Un
 *  courriel déjà répondu dans Gmail (un message d'info@ plus récent dans le même fil) est noté « déjà répondu ». */
export async function syncInbox(opts: { lookbackDays?: number } = {}): Promise<SyncResult> {
  const cfg = await getMailConfig().catch(() => null);
  if (!cfg?.user || !cfg?.password) return { scanned: 0, automated: 0, added: 0, answeredElsewhere: 0, ignored: 0, skipped: "Boîte info@ non configurée." };
  const { ImapFlow } = await import("imapflow");
  const { simpleParser } = await import("mailparser");
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: cfg.user, pass: cfg.password }, logger: false });
  const ours = new Set([...OUR_ADDRESSES, lowEmail(cfg.user)]);
  const result: SyncResult = { scanned: 0, automated: 0, added: 0, answeredElsewhere: 0, ignored: 0 };
  const inserts: any[] = [];
  const replies: { row: any; reply: string }[] = [];
  const lastOutbound = new Map<string, number>();
  const outboundTimes = new Map<string, number[]>();
  const inboundTimes = new Map<string, number[]>();
  await client.connect();
  try {
    const all = (await client.list()).find((b: any) => b.specialUse === "\\All")?.path ?? "INBOX";
    const lock = await client.getMailboxLock(all);
    try {
      const uids = ((await client.search({ since: new Date(Date.now() - (opts.lookbackDays ?? LOOKBACK_DAYS) * 86_400_000) }, { uid: true })) || []) as number[];
      const envs: Envelope[] = [];
      if (uids.length) {
        for await (const msg of client.fetch(uids, { envelope: true, threadId: true, internalDate: true, headers: ["list-unsubscribe", "auto-submitted", "precedence", "x-autoreply", "references"] }, { uid: true })) {
          const from = lowEmail(msg.envelope?.from?.[0]?.address);
          envs.push({
            uid: msg.uid,
            messageId: msg.envelope?.messageId ?? `uid-${msg.uid}`,
            threadId: String(msg.threadId ?? msg.envelope?.messageId ?? msg.uid),
            gmailId: msg.emailId ? String(msg.emailId) : null,
            from,
            fromName: msg.envelope?.from?.[0]?.name || null,
            subject: msg.envelope?.subject ?? null,
            date: new Date(msg.internalDate ?? msg.envelope?.date ?? Date.now()),
            inReplyTo: msg.envelope?.inReplyTo ?? null,
            references: null,
            headers: parseHeaderBlock(msg.headers as Buffer | undefined),
            to: (msg.envelope?.to ?? []).map((a: any) => lowEmail(a.address)),
            cc: (msg.envelope?.cc ?? []).map((a: any) => lowEmail(a.address))
          });
        }
      }
      result.scanned = envs.length;
      for (const e of envs) {
        e.references = e.headers.references ?? null;
        if (ours.has(e.from)) {
          lastOutbound.set(e.threadId, Math.max(lastOutbound.get(e.threadId) ?? 0, e.date.getTime()));
          outboundTimes.set(e.threadId, [...(outboundTimes.get(e.threadId) ?? []), e.date.getTime()]);
        } else inboundTimes.set(e.threadId, [...(inboundTimes.get(e.threadId) ?? []), e.date.getTime()]);
      }
      const inbound = envs.filter((e) => !ours.has(e.from));
      const humans = inbound.filter((e) => {
        const why = automatedReason(e.from, e.subject, { listUnsubscribe: e.headers["list-unsubscribe"], autoSubmitted: e.headers["auto-submitted"], precedence: e.headers.precedence, xAutoreply: e.headers["x-autoreply"] });
        if (why) result.automated++;
        return !why;
      });
      const { data: known } = humans.length ? await db().from("inbox_messages").select("message_id").eq("club_id", CLUB_ID).in("message_id", humans.map((h) => h.messageId)) : { data: [] };
      const seen = new Set(((known ?? []) as any[]).map((k) => k.message_id));
      const fresh = humans.filter((h) => !seen.has(h.messageId));
      const senders = new Map<string, SenderInfo>();
      for (const h of fresh) {
        let body = "";
        for await (const msg of client.fetch([h.uid], { source: true }, { uid: true })) {
          const parsed = await simpleParser(msg.source as Buffer).catch(() => null);
          body = parsed?.text?.trim() || (typeof parsed?.html === "string" ? htmlToText(parsed.html) : "");
        }
        const { fresh: text, quoted } = splitQuoted(body);
        if (!senders.has(h.from)) senders.set(h.from, await recognizeSender(h.from).catch(() => ({ kind: "inconnu" as SenderKind, label: "Personne inconnue de l'académie", lines: [], parentName: null, girls: [] })));
        const sender = senders.get(h.from)!;
        const answered = (lastOutbound.get(h.threadId) ?? 0) > h.date.getTime();
        const weWrote = lastOutbound.has(h.threadId);
        const scope = scopeOf({ kind: sender.kind, weWrote, addressing: addressingOf(h.to, h.cc, [...ours]), internal: isTeamAddress(h.from), subject: h.subject, fresh: text });
        const kind = scope.kind;
        const forced = scope.status === "nouveau" ? jpOnlyTopic(h.subject, text) : null;
        const before = (outboundTimes.get(h.threadId) ?? []).filter((t) => t <= h.date.getTime());
        const prevOutbound = before.length ? new Date(Math.max(...before)).toISOString() : null;
        const theme = themeOf({ kind, status: scope.status, subject: h.subject, fresh: text, partnerKind: sender.label.startsWith("Club adverse") || sender.lines.some((l) => l.startsWith("Club adverse")) ? "club" : "autre" });
        const status: InboxStatus = answered ? "repondu_ailleurs" : scope.status;
        if (answered) result.answeredElsewhere++;
        else if (scope.status !== "nouveau") result.ignored++;
        inserts.push({
          club_id: CLUB_ID,
          message_id: h.messageId,
          gmail_id: h.gmailId,
          thread_id: h.threadId,
          from_email: h.from,
          from_name: h.fromName,
          subject: h.subject,
          received_at: h.date.toISOString(),
          in_reply_to: h.inReplyTo,
          references_header: h.references,
          body_text: text.slice(0, 8000),
          quoted_text: quoted.slice(0, 4000),
          sender_kind: kind,
          sender: { ...sender, kind },
          category: forced?.category ?? null,
          route: forced ? "jp" : null,
          reason: forced?.reason ?? scope.reason,
          status,
          theme,
          prev_outbound_at: prevOutbound,
          reply_round: replyRound(h.date.getTime(), inboundTimes.get(h.threadId) ?? [], outboundTimes.get(h.threadId) ?? [])
        });
      }
      if (inserts.length) {
        const { data, error } = await db().from("inbox_messages").upsert(inserts, { onConflict: "club_id,message_id", ignoreDuplicates: true }).select("id");
        if (error) throw new Error(error.message);
        result.added = (data ?? []).length;
      }
      // JP a répondu dans Gmail à un courriel qui l'attendait : on lit sa réponse pour retenir sa façon de faire.
      const { data: waiting } = await db().from("inbox_messages").select("thread_id, received_at, subject, body_text, category, from_name, sender").eq("club_id", CLUB_ID).or("status.eq.attend_jp,and(status.eq.a_rediger,route.eq.jp)");
      for (const w of ((waiting ?? []) as any[]).slice(0, 10)) {
        const at = Date.parse(w.received_at);
        const mine = envs.filter((e) => e.threadId === w.thread_id && ours.has(e.from) && e.date.getTime() > at).sort((a, b) => a.date.getTime() - b.date.getTime())[0];
        if (!mine) continue;
        for await (const msg of client.fetch([mine.uid], { source: true }, { uid: true })) {
          const parsed = await simpleParser(msg.source as Buffer).catch(() => null);
          replies.push({ row: w, reply: splitQuoted(parsed?.text ?? "").fresh });
        }
      }
      // Étiquette Gmail « NV/<thème> » sur chaque courriel gardé (JP, 18 déc. 2026). Un échec n'arrête pas l'agent.
      const uidOf = new Map(envs.map((e) => [e.messageId, e.uid]));
      result.labeled = await labelInGmail(client, uidOf).catch((e) => {
        console.error("[inbox-agent] étiquettes", e instanceof Error ? e.message : e);
        return 0;
      });
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => null);
  }
  for (const x of replies) await rememberReply(x.row, x.reply, "gmail");
  // Déjà répondu dans Gmail (par JP ou quelqu'un d'autre) : sorti de la file, tâche cochée.
  const { data: pending } = await db().from("inbox_messages").select("id, message_id, thread_id, received_at").eq("club_id", CLUB_ID).in("status", PENDING);
  for (const p of (pending ?? []) as any[]) {
    if ((lastOutbound.get(p.thread_id) ?? 0) > Date.parse(p.received_at)) {
      await db().from("inbox_messages").update({ status: "repondu_ailleurs", updated_at: new Date().toISOString() }).eq("id", p.id).in("status", PENDING);
      await syncRefTask(taskRef(p.message_id), { title: "Courriel", done: true, doneNote: "Répondu dans Gmail." }).catch(() => null);
      result.answeredElsewhere++;
    }
  }
  await groupThreads();
  return result;
}

/** Deux messages de la même personne dans le même fil sans réponse : on répond au plus récent, qui reprend l'autre. */
async function groupThreads(): Promise<void> {
  const { data } = await db().from("inbox_messages").select("id, message_id, thread_id, received_at, status").eq("club_id", CLUB_ID).in("status", PENDING).order("received_at", { ascending: false });
  const latest = new Set<string>();
  for (const r of (data ?? []) as any[]) {
    if (!r.thread_id) continue;
    if (!latest.has(r.thread_id)) {
      latest.add(r.thread_id);
      continue;
    }
    await db().from("inbox_messages").update({ status: "remplace", updated_at: new Date().toISOString() }).eq("id", r.id);
    await syncRefTask(taskRef(r.message_id), { title: "Courriel", done: true, doneNote: "Regroupé avec un message plus récent du même fil." }).catch(() => null);
  }
}

/* ── Rédaction et relecture ───────────────────────────────── */

const COLS = "id, message_id, thread_id, from_email, from_name, subject, received_at, references_header, body_text, quoted_text, sender_kind, sender, category, route, reason, status, draft_subject, draft_body, draft_facts, draft_check, drafted_by, drafted_at, approved_by, sent_at, sent_by, error, theme, prev_outbound_at, reply_round";

/** Le dossier d'un courriel donné à l'IA (API ou tâche programmée) : la personne, le courriel reçu, les messages
 *  précédents du même fil encore sans réponse et le mot-clé sensible trouvé. */
export async function caseFile(row: InboxRow): Promise<{ text: string; sources: string[]; forced: ReturnType<typeof jpOnlyTopic> }> {
  const { data: earlier } = row.thread_id ? await db().from("inbox_messages").select("received_at, body_text").eq("club_id", CLUB_ID).eq("thread_id", row.thread_id).eq("status", "remplace").order("received_at") : { data: [] };
  const sender = row.sender ?? { kind: row.sender_kind, label: "—", lines: [], parentName: null, girls: [] };
  const forced = jpOnlyTopic(row.subject, row.body_text ?? "");
  const delicate = forced ? null : sensitiveTopic(row.subject, row.body_text ?? "");
  // La mémoire de JP : pour une réponse qui peut partir seule, jamais une décision d'argent ou confidentielle.
  const past = similarDecisions(await getDecisions().catch(() => [] as JpDecision[]), { subject: row.subject, body: row.body_text, category: forced?.category ?? delicate?.category ?? null }, { money: Boolean(forced) });
  const memory = decisionsForWriter(past, Boolean(forced));
  const previous = ((earlier ?? []) as any[]).map((e) => `(${String(e.received_at).slice(0, 16).replace("T", " ")}) ${e.body_text ?? ""}`);
  const text = [
    "# Qui écrit",
    sender.label,
    ...sender.lines.map((l) => `- ${l}`),
    sender.parentName ? `Prénom et nom du parent connus : ${sender.parentName}` : "",
    "",
    ...(previous.length ? ["# Messages précédents de cette personne dans le même fil (sans réponse)", ...previous, ""] : []),
    "# Courriel reçu (à traiter)",
    `De : ${row.from_name ?? ""} <${row.from_email}>`,
    `Reçu le : ${longDate(localDay(row.received_at))} à ${frTime(localClock(row.received_at))}`,
    `Sujet : ${row.subject ?? ""}`,
    row.body_text?.trim() || "(courriel vide)",
    "",
    ...(row.quoted_text?.trim() ? ["# Texte cité dans le courriel (souvent notre message précédent)", row.quoted_text.slice(0, 3000), ""] : []),
    forced ? `# Sujet réservé à JP détecté sans IA : ${forced.reason} (route = jp obligatoire)` : "",
    delicate ? `# Sujet délicat (${delicate.reason}) : réponds avec soin d'après la base ; JP recevra une tâche de suivi.` : "",
    memory ? `\n${memory}` : ""
  ]
    .filter((l) => l !== null)
    .join("\n");
  const sources = [sender.label, ...sender.lines, sender.parentName ?? "", row.subject ?? "", row.body_text ?? "", row.quoted_text ?? "", ...previous];
  return { text, sources, forced };
}

async function askJson(system: string, user: string, schema: Record<string, unknown>, effort: "low" | "medium" | "high"): Promise<unknown> {
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort, format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content: user }]
  });
  if (response.stop_reason === "refusal") throw new Error("Refus de l'IA.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text);
}

/** Noms complets des enfants connus, pour qu'aucun ne se retrouve dans la réponse à une autre famille. */
async function knownChildren(): Promise<string[]> {
  const rows = await Promise.all(["registrations", "session_program_registrations", "sport_etudes_registrations", "boys_trials"].map((t) => db().from(t).select("player_first_name, player_last_name").order("created_at", { ascending: false }).limit(1000)));
  if (rows.some((x: any) => x.error)) throw new Error("Lecture des noms impossible.");
  return rows.flatMap((x: any) => ((x.data ?? []) as any[]).map((p) => fullName(p.player_first_name, p.player_last_name)));
}

/** Garde complète d'un brouillon : règles pures + noms d'autres enfants. Vérification impossible = rien ne part. */
async function fullGuard(row: InboxRow, body: string, route: Route, sources: string[]): Promise<string[]> {
  const problems = guardDraft({ body, route, sources, from: row.from_email });
  if (route !== "information") return problems;
  const others = await knownChildren().then((n) => otherChildrenIn(body, row.sender?.lines ?? [], n)).catch(() => null);
  if (!others) problems.push("Noms des autres joueuses pas vérifiés.");
  else if (others.length) problems.push("Nomme une autre joueuse.");
  return problems;
}

/** Range une réponse rédigée (et relue) : garde sans IA, statut, tâche de JP. Commun à l'API et à la tâche programmée. */
async function finalize(row: InboxRow, out: WriterOutput, checkRaw: unknown, by: string, sources: string[], knowledge: string, settings: AgentSettings): Promise<InboxStatus> {
  const guard = out.route === "sans_reponse" ? [] : await fullGuard(row, out.body, out.route, [knowledge, ...sources]);
  const check: DraftCheck | null = checkRaw ? { ...readCheck(checkRaw, by), guard } : out.route === "sans_reponse" ? null : { answersQuestion: false, allFactsSupported: false, unsupported: [], verdict: "jp", notes: "Pas relu.", guard, by };
  const decided = finalStatus({ route: out.route, certain: out.certain, check, autoSend: settings.autoSend, senderKind: row.sender_kind });
  const reason = [out.reason, decided.reason].filter(Boolean).join(" · ") || null;
  const now = new Date().toISOString();
  await db()
    .from("inbox_messages")
    .update({
      route: out.route,
      category: out.category,
      reason,
      status: decided.status,
      draft_subject: replySubject(row.subject),
      draft_body: out.route === "sans_reponse" ? null : out.body,
      draft_facts: out.facts,
      draft_check: check,
      drafted_by: by,
      drafted_at: now,
      error: null,
      updated_at: now
    })
    .eq("id", row.id);
  await syncMessageTask({ ...row, status: decided.status, category: out.category, reason });
  return decided.status;
}

/** Tâche de JP pour un courriel qui l'attend (argent, plainte, santé, sécurité, pas certain), cochée toute seule une
 *  fois répondu, réglé ou répondu dans Gmail. */
async function syncMessageTask(row: Pick<InboxRow, "message_id" | "from_name" | "from_email" | "subject" | "status" | "category" | "reason">): Promise<void> {
  const ref = taskRef(row.message_id);
  if (row.status !== "attend_jp") {
    await syncRefTask(ref, { title: "Courriel", done: true, doneNote: STATUS_LABEL[row.status] }).catch(() => null);
    return;
  }
  const who = row.from_name || row.from_email;
  await syncRefTask(ref, {
    title: `Urgence · courriel de ${who} à répondre (${CATEGORY_LABEL[row.category ?? "autre"] ?? "à vérifier"}) : ${row.subject ?? "(sans sujet)"}`.slice(0, 240),
    details: `${row.reason ?? ""}\nBrouillon prêt à corriger et envoyer : ${ADMIN_URL}`.trim(),
    due: todayIso()
  }).catch((e) => console.error("[inbox-agent] tâche", e instanceof Error ? e.message : e));
}

/** Rédige et relit avec l'API Claude (clé ANTHROPIC_API_KEY dans Vercel) les courriels pas encore rédigés. Sans clé :
 *  ils attendent la tâche programmée de l'app Claude (run.sh courriels-contexte / courriels-brouillons). Un simple
 *  merci est classé sans IA. */
export async function draftPending(opts: { deadline?: number; max?: number } = {}): Promise<{ drafted: number; thanks: number; waiting: number; errors: string[] }> {
  const { data } = await db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).in("status", ["nouveau", "a_rediger"]).order("received_at").limit(opts.max ?? (canWriteWithClaude() ? 8 : 60));
  const rows = (data ?? []) as InboxRow[];
  const out = { drafted: 0, thanks: 0, waiting: 0, errors: [] as string[] };
  if (!rows.length) return out;
  const settings = await getAgentSettings();
  const kb = canWriteWithClaude() ? await getAcademyKnowledge() : null;
  for (const row of rows) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    const file = await caseFile(row);
    if (!file.forced && isPlainThanks(row.body_text ?? "")) {
      await finalize(row, { route: "sans_reponse", category: "remerciement", certain: true, reason: "Simple merci : pas de réponse à faire.", body: "", facts: [] }, null, "Règle (sans IA)", file.sources, "", settings);
      out.thanks++;
      continue;
    }
    if (!kb) {
      if (row.status === "nouveau") {
        const now = new Date().toISOString();
        await db().from("inbox_messages").update({ status: "a_rediger", route: file.forced ? "jp" : row.route, category: file.forced?.category ?? row.category, reason: file.forced?.reason ?? row.reason, updated_at: now }).eq("id", row.id);
        if (file.forced) await syncMessageTask({ ...row, status: "attend_jp", category: file.forced.category, reason: `${file.forced.reason} : brouillon en préparation.` });
      }
      out.waiting++;
      continue;
    }
    try {
      const writerRaw = await askJson(WRITER_RULES.join("\n"), `# Base de connaissances de l'académie\n${kb.text}\n\n${file.text}\n\nRéponds en JSON selon le schéma.`, WRITER_SCHEMA as unknown as Record<string, unknown>, "medium");
      const writer = readWriter(writerRaw, file.forced);
      let checkRaw: unknown = null;
      if (writer.route !== "sans_reponse") {
        checkRaw = await askJson(
          VERIFIER_RULES.join("\n"),
          `# Base de connaissances de l'académie\n${kb.text}\n\n${file.text}\n\n# Brouillon à relire\n${writer.body}\n\n# Faits que l'auteur dit avoir utilisés\n${writer.facts.map((f) => `- ${f.fact} [${f.source}]`).join("\n") || "(aucun)"}\n\nRéponds en JSON selon le schéma.`,
          VERIFIER_SCHEMA as unknown as Record<string, unknown>,
          "high"
        );
      }
      await finalize(row, writer, checkRaw, "Claude (API)", file.sources, kb.text, settings);
      out.drafted++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      out.errors.push(msg);
      await db().from("inbox_messages").update({ status: "a_rediger", error: msg.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", row.id);
    }
  }
  return out;
}

/** Pour la tâche programmée de l'app Claude (sans clé d'API) : les courriels à rédiger, la base et les règles. */
export async function getAgentCaseFiles(max = 10): Promise<{ consigne: string[]; relecture: string[]; schemaReponse: unknown; schemaRelecture: unknown; base: string; courriels: { id: string; dossier: string }[] }> {
  const { data } = await db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).in("status", ["nouveau", "a_rediger"]).order("received_at").limit(max);
  const kb = await getAcademyKnowledge();
  const courriels = [];
  for (const row of (data ?? []) as InboxRow[]) courriels.push({ id: row.id, dossier: (await caseFile(row)).text });
  return {
    consigne: [
      ...WRITER_RULES,
      "Pour CHAQUE courriel : 1) rédige (champs du schéma « schemaReponse ») ; 2) relis toi-même ton brouillon avec les règles « relecture » comme si tu ne l'avais pas écrit, et remplis « relecture » (schéma « schemaRelecture »).",
      'Envoie le tout à : scripts/agents/run.sh courriels-brouillons - <<\'JSON\' [ { "id": "…", "route": …, "category": …, "certain": …, "reason": …, "body": …, "facts": [...], "relecture": { … } } ] JSON',
      `Le corps finit toujours par la ligne « ${SIGN_OFF} ». Rien ne part d'ici : le site décide (mode assistant, interrupteur de JP).`
    ],
    relecture: VERIFIER_RULES,
    schemaReponse: WRITER_SCHEMA,
    schemaRelecture: VERIFIER_SCHEMA,
    base: kb.text,
    courriels
  };
}

/** Reçoit les brouillons écrits et relus par la tâche programmée ; la garde sans IA et le statut se décident ici. */
export async function submitAgentDrafts(items: unknown, by = "Claude (tâche programmée)"): Promise<{ saved: { id: string; status: InboxStatus }[]; refused: { id: string; reason: string }[] }> {
  if (!Array.isArray(items)) throw new Error("Il faut un tableau JSON.");
  const settings = await getAgentSettings();
  const kb = await getAcademyKnowledge();
  const saved: { id: string; status: InboxStatus }[] = [];
  const refused: { id: string; reason: string }[] = [];
  for (const it of items as any[]) {
    const id = String(it?.id ?? "");
    const { data: row } = await db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
    if (!row) {
      refused.push({ id, reason: "Courriel inconnu." });
      continue;
    }
    if (!["nouveau", "a_rediger"].includes(row.status)) {
      refused.push({ id, reason: `Déjà traité (${STATUS_LABEL[row.status as InboxStatus]}).` });
      continue;
    }
    const file = await caseFile(row as InboxRow);
    const writer = readWriter(it, file.forced);
    if (writer.route !== "sans_reponse" && !writer.body) {
      refused.push({ id, reason: "Brouillon vide." });
      continue;
    }
    const status = await finalize(row as InboxRow, writer, writer.route === "sans_reponse" ? null : it?.relecture ?? null, by, file.sources, kb.text, settings);
    saved.push({ id, status });
  }
  if (saved.length) await syncApprovalTask();
  return { saved, refused };
}

/* ── Envoi ────────────────────────────────────────────────── */

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const linkify = (s: string) => s.replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`);
function textToHtml(text: string): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1f1d2b">${text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${linkify(escapeHtml(p)).replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`;
}

async function sendRow(row: InboxRow, body: string, subject: string, by: string): Promise<void> {
  const res = (await getResendClient().emails.send({
    to: row.from_email,
    ...(row.sender_kind === "partenaire" ? { cc: CHRISTINE_EMAIL } : {}),
    subject,
    text: body,
    html: textToHtml(body),
    headers: { "In-Reply-To": row.message_id, References: referencesFor(row.message_id, row.references_header) }
  } as never)) as { data: { id?: string } | null; error: { message: string } | null };
  const now = new Date().toISOString();
  if (res.error) {
    await db().from("inbox_messages").update({ error: `Envoi refusé : ${res.error.message}`.slice(0, 500), updated_at: now }).eq("id", row.id);
    throw new Error(`Envoi refusé : ${res.error.message}`);
  }
  await db().from("inbox_messages").update({ status: "envoye", draft_body: body, draft_subject: subject, sent_at: now, sent_by: by, error: null, updated_at: now }).eq("id", row.id);
  const girls = row.sender?.girls ?? [];
  await logOutreach({ parentEmail: row.from_email, parentName: row.sender?.parentName ?? row.from_name, playerName: girls.join(", ") || null, campaign: "courriels-agent", subject, kind: "reponse", notes: `Réponse à « ${row.subject ?? ""} » (${by})` }).catch(() => null);
  await logAudit({ actorRole: "agent", actorLabel: by, action: "inbox_reply_sent", entityType: "inbox_messages", entityId: row.id, entityLabel: row.subject, after: { to: row.from_email, subject, category: row.category } }).catch(() => null);
  await syncMessageTask({ ...row, status: "envoye" });
  await markThreadRead(row);
}

/** Après un envoi réussi : le courriel répondu (et les plus anciens du même fil que la réponse couvre) passe à « lu »
 *  dans Gmail. Un échec ne défait pas l'envoi : il est noté sur la ligne. */
async function markThreadRead(row: InboxRow): Promise<void> {
  const ids = [row.message_id];
  if (row.thread_id) {
    const { data } = await db().from("inbox_messages").select("message_id").eq("club_id", CLUB_ID).eq("thread_id", row.thread_id).eq("status", "remplace");
    for (const r of (data ?? []) as any[]) ids.push(r.message_id);
  }
  const res = await markRepliedAsRead(ids);
  if (res.error || res.marked === 0) {
    await db().from("inbox_messages").update({ error: `Réponse envoyée, mais pas marquée lue dans Gmail : ${res.error ?? "courriel introuvable"}`.slice(0, 500) }).eq("id", row.id);
  }
}

/** Le clic de JP (ou de la gérante pour une réponse d'information) : envoie le brouillon, corrigé ou non. L'argent, les
 *  plaintes, la santé, la sécurité et les annulations : JP seulement. */
export async function approveAndSend(input: { id: string; body?: string | null; subject?: string | null; by: string; role: "admin" | "gerante" }): Promise<void> {
  const { data: row } = await db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).eq("id", input.id).maybeSingle();
  if (!row) throw new Error("Courriel introuvable.");
  if (!["a_approuver", "attend_jp", "pret"].includes(row.status)) throw new Error(`Rien à envoyer : ${STATUS_LABEL[row.status as InboxStatus]}.`);
  if (row.route === "jp" && input.role !== "admin") throw new Error("Ce courriel est réservé à JP (argent, confidentiel, sécurité, annulation) : JP l'envoie lui-même.");
  const body = String(input.body ?? row.draft_body ?? "").trim();
  if (body.length < 20) throw new Error("Le texte est vide.");
  if (/\[À COMPLÉTER PAR JP\]/i.test(body)) throw new Error("Il reste « [À COMPLÉTER PAR JP] » dans le texte.");
  const subject = String(input.subject ?? row.draft_subject ?? replySubject(row.subject)).trim();
  await db().from("inbox_messages").update({ approved_by: input.by, approved_at: new Date().toISOString() }).eq("id", row.id);
  await sendRow(row as InboxRow, body, subject, input.by);
  // La façon de répondre de JP est retenue pour la prochaine situation semblable : quand le courriel l'attendait, ou
  // quand il a réécrit la réponse préparée.
  if (input.role === "admin" && (row.status === "attend_jp" || body !== String(row.draft_body ?? "").trim())) await rememberReply(row as InboxRow, body, "clic");
  // L'agent ne savait pas, quelqu'un a répondu : la réponse est proposée pour la boîte de contexte (jamais l'argent ni le
  // confidentiel) ; elle ne sert à l'agent qu'une fois acceptée.
  if (row.status === "attend_jp" && !jpOnlyTopic(row.subject, row.body_text ?? "") && !forbiddenToShare(body)) {
    await proposeKnowledgeEntry({ title: String(row.subject ?? "Question d'une famille").replace(/^\s*((re|tr|fwd?)\s*:\s*)+/i, ""), answer: reusableAnswer(body) }).catch((e) => console.error("[inbox-agent] boîte de contexte", e instanceof Error ? e.message : e));
  }
}

/** Envoi automatique (interrupteur de JP) : seulement les réponses d'information prêtes, de 5 h à minuit. */
export async function sendReadyReplies(now = new Date()): Promise<{ sent: number; held: string | null; errors: string[] }> {
  const settings = await getAgentSettings();
  if (!settings.autoSend) return { sent: 0, held: "Envoi automatique éteint (mode assistant).", errors: [] };
  if (!sendWindowOpen(now)) return { sent: 0, held: "Hors des heures d'envoi (5 h à minuit).", errors: [] };
  const { data } = await db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).eq("status", "pret").eq("route", "information").neq("sender_kind", "partenaire").order("received_at").limit(15);
  let sent = 0;
  const errors: string[] = [];
  for (const row of (data ?? []) as InboxRow[]) {
    if (now.getTime() < replyDueAt({ receivedAt: row.received_at, round: row.reply_round ?? 0, words: wordCount(row.draft_body), seed: row.id })) continue;
    // Dernière vérification juste avant l'envoi : argent, confidentiel ou autre personne = les urgences de JP.
    const reserved = jpOnlyTopic(row.subject, row.body_text ?? "") ?? jpOnlyTopic(null, row.draft_body ?? "");
    if (reserved) {
      const { data: moved } = await db().from("inbox_messages").update({ status: "attend_jp", route: "jp", category: reserved.category, reason: reserved.reason, updated_at: new Date().toISOString() }).eq("id", row.id).eq("status", "pret").select("id");
      if ((moved ?? []).length) await syncMessageTask({ ...row, status: "attend_jp", category: reserved.category, reason: reserved.reason });
      continue;
    }
    // Réservée avant l'envoi : deux passages en même temps n'envoient jamais deux fois.
    const { data: claimed } = await db().from("inbox_messages").update({ status: "a_approuver", updated_at: new Date().toISOString() }).eq("id", row.id).eq("status", "pret").select("id");
    if (!(claimed ?? []).length) continue;
    try {
      await sendRow(row, row.draft_body ?? "", row.draft_subject ?? replySubject(row.subject), "Agent des courriels (envoi automatique)");
      sent++;
      await followUpTask(row).catch(() => null);
    } catch (e) {
      await db().from("inbox_messages").update({ status: "pret" }).eq("id", row.id).eq("status", "a_approuver");
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { sent, held: null, errors };
}

/** Réponse délicate envoyée seule (plainte, santé, question d'argent) : JP reçoit une tâche pour suivre. */
async function followUpTask(row: InboxRow): Promise<void> {
  const delicate = sensitiveTopic(row.subject, row.body_text ?? "");
  const category = delicate?.category ?? row.category;
  if (!category || !FOLLOW_UP_CATEGORIES.includes(category)) return;
  await syncRefTask(`courriel-suivi:${row.message_id}`.slice(0, 300), {
    title: `Suivi (${CATEGORY_LABEL[category]}) : réponse envoyée à ${row.from_name || row.from_email}`.slice(0, 240),
    details: `L'agent a répondu seul à « ${row.subject ?? "(sans sujet)"} ». Relire et faire le suivi si besoin : ${ADMIN_URL}#rapport`,
    due: todayIso()
  });
}

/* ── Passage rapide (toutes les 2 minutes) ─────────────────── */

const LOCK_KEY = "agent_courriels_verrou";
const LOCK_MINUTES = 4;

/** Un seul passage à la fois (le rapide toutes les 2 minutes et l'horaire ne se marchent pas dessus). */
async function takeLock(): Promise<boolean> {
  const now = new Date();
  const stale = new Date(now.getTime() - LOCK_MINUTES * 60_000).toISOString();
  const { data: row } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", LOCK_KEY).maybeSingle();
  if (!row) {
    const { error } = await db().from("app_settings").insert({ club_id: CLUB_ID, key: LOCK_KEY, value: now.toISOString(), updated_at: now.toISOString() });
    return !error;
  }
  const { data } = await db().from("app_settings").update({ value: now.toISOString(), updated_at: now.toISOString() }).eq("club_id", CLUB_ID).eq("key", LOCK_KEY).eq("value", row.value).lt("value", stale).select("key");
  return (data ?? []).length > 0;
}

async function releaseLock(): Promise<void> {
  await db().from("app_settings").update({ value: new Date(0).toISOString() }).eq("club_id", CLUB_ID).eq("key", LOCK_KEY);
}

const MARK_KEY = "agent_courriels_repere";

/** Où en est la boîte : change à chaque courriel reçu ou envoyé. null = pas lisible, on fait le passage complet. */
async function mailboxMark(): Promise<string | null> {
  const cfg = await getMailConfig().catch(() => null);
  if (!cfg?.user || !cfg?.password) return null;
  const { ImapFlow } = await import("imapflow");
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: cfg.user, pass: cfg.password }, logger: false });
  try {
    await client.connect();
    const all = (await client.list()).find((b: any) => b.specialUse === "\\All")?.path ?? "INBOX";
    const st = await client.status(all, { uidNext: true, uidValidity: true });
    return st && st.uidNext ? `${st.uidValidity ?? ""}:${st.uidNext}` : null;
  } catch {
    return null;
  } finally {
    await client.logout().catch(() => null);
  }
}

async function saveMark(mark: string): Promise<void> {
  await db().from("app_settings").upsert({ club_id: CLUB_ID, key: MARK_KEY, value: mark, updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
}

/** Un passage complet seulement si la boîte a bougé, ou si une réponse est prête à partir (ou à rédiger avec la clé). */
async function quickPassNeeded(mark: string): Promise<boolean> {
  const waiting = canWriteWithClaude() ? ["pret", "nouveau", "a_rediger"] : ["pret", "nouveau"];
  const [{ data: row }, { count, error }] = await Promise.all([
    db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", MARK_KEY).maybeSingle(),
    db().from("inbox_messages").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).in("status", waiting)
  ]);
  return Boolean(error) || (count ?? 0) > 0 || String(row?.value ?? "") !== mark;
}

/** Toutes les 2 minutes (pg_cron « nv-courriels-rapide ») : les 2 derniers jours d'info@, brouillons, envoi de ce qui
 *  peut partir (délais de replyDueAt). Rien ne part de minuit à 5 h : le passage horaire relit tout. */
export async function runInboxQuick(opts: { deadline?: number } = {}) {
  const settings = await getAgentSettings();
  if (settings.paused) return { paused: true };
  // La nuit, rien ne part : le passage horaire suffit (un site moins occupé coûte moins cher et ne dépasse pas sa limite).
  if (!sendWindowOpen(new Date())) return { skipped: "Hors des heures d'envoi (5 h à minuit)." };
  const mark = await mailboxMark();
  if (mark && !(await quickPassNeeded(mark))) return { skipped: "Rien de nouveau dans la boîte." };
  if (!(await takeLock())) return { skipped: "Un autre passage est en cours." };
  try {
    const sync = await syncInbox({ lookbackDays: 2 }).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    const drafts = canWriteWithClaude() ? await draftPending({ deadline: opts.deadline, max: 4 }).catch((e) => ({ error: e instanceof Error ? e.message : String(e) })) : { waiting: "tâche programmée" };
    const sent = await sendReadyReplies().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    if (!("error" in sent) && sent.sent) await syncApprovalTask();
    // Repère d'avant la lecture : un courriel arrivé pendant le passage sera vu au suivant.
    if (mark && !("error" in sync)) await saveMark(mark);
    return { sync, drafts, sent };
  } finally {
    await releaseLock();
  }
}

/** « Rien à répondre » ou « Réglé autrement » : sort le courriel de la file. */
export async function dismissMessage(id: string, by: string, note?: string | null): Promise<void> {
  const { data: row } = await db().from("inbox_messages").select("id, message_id, from_name, from_email, subject, category, reason, route, status, body_text, sender").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!row) throw new Error("Courriel introuvable.");
  await db().from("inbox_messages").update({ status: "sans_reponse", approved_by: by, reason: note ? `${note} (${by})` : `Réglé sans réponse par ${by}`, updated_at: new Date().toISOString() }).eq("id", id);
  await syncMessageTask({ ...row, status: "sans_reponse" });
  // « JP » seulement : son choix de ne pas répondre à un courriel qui l'attendait est aussi une décision.
  if (by === "JP" && row.status === "attend_jp") await rememberReply(row, null, "clic");
}

/** « Rédiger de nouveau » : le brouillon est effacé et refait au prochain passage (ou tout de suite avec la clé). */
export async function redraftMessage(id: string): Promise<void> {
  await db().from("inbox_messages").update({ status: "nouveau", draft_body: null, draft_check: null, draft_facts: null, drafted_by: null, drafted_at: null, error: null, updated_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", id).in("status", ["a_approuver", "attend_jp", "pret", "a_rediger", "sans_reponse", "ignore"]);
}

/** Une seule tâche de JP qui compte les brouillons à approuver (mode assistant), cochée toute seule à zéro. */
async function syncApprovalTask(): Promise<number> {
  const { count } = await db().from("inbox_messages").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).eq("status", "a_approuver");
  const n = count ?? 0;
  await syncRefTask(APPROVAL_TASK, n ? { title: `Approuver ${n} réponse${n > 1 ? "s" : ""} préparée${n > 1 ? "s" : ""} par l'agent des courriels`, details: `Relire, corriger au besoin et envoyer d'un clic : ${ADMIN_URL}`, due: todayIso() } : { title: "Réponses à approuver", done: true, doneNote: "Plus rien à approuver." }).catch(() => null);
  return n;
}

/** Loi 25 : le texte des courriels de plus de 120 jours est effacé (on garde qui, quand, le sujet et le statut). */
async function purgeOldBodies(): Promise<void> {
  const before = new Date(Date.now() - BODY_PURGE_DAYS * 86_400_000).toISOString();
  await db().from("inbox_messages").update({ body_text: null, quoted_text: null, draft_body: null, draft_facts: null, sender: null }).eq("club_id", CLUB_ID).lt("received_at", before).not("body_text", "is", null);
}

/** Le passage horaire (cron « courriels ») : lire, rédiger, envoyer ce qui peut partir, tâches, purge. */
export async function runInboxAgent(opts: { deadline?: number } = {}) {
  const settings = await getAgentSettings();
  if (settings.paused) return { paused: true };
  // Le passage rapide peut être en train de rouler : on attend un peu, puis on relit quand même (rien n'est envoyé
  // deux fois grâce à la réservation de chaque réponse).
  let locked = await takeLock();
  for (let i = 0; !locked && i < 6; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    locked = await takeLock();
  }
  try {
    const sync = await syncInbox().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    const drafts = await draftPending({ deadline: opts.deadline }).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    const sent = await sendReadyReplies().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
    const toApprove = await syncApprovalTask();
    await purgeOldBodies().catch(() => null);
    return { sync, drafts, sent, toApprove, mode: settings.autoSend ? "automatique" : "assistant", ai: canWriteWithClaude() ? "API" : "tâche programmée" };
  } finally {
    if (locked) await releaseLock();
  }
}

/* ── Écran admin et Aujourd'hui ───────────────────────────── */

export async function getInboxBoard(days = 30, opts: { decisions?: boolean } = {}) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [{ data }, settings, kb, { data: runs }] = await Promise.all([
    db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).or(`received_at.gte.${since},status.in.(${PENDING.join(",")})`).order("received_at", { ascending: false }).limit(300),
    getAgentSettings(),
    getAcademyKnowledge(),
    db().from("cron_runs").select("ran_at, ok, source").eq("name", "courriels").order("ran_at", { ascending: false }).limit(1)
  ]);
  // Ce que JP a décidé dans des cas semblables, à côté de chaque courriel qui attend (JP seulement : il y a de l'argent).
  const memory = opts.decisions ? await getDecisions().catch(() => [] as JpDecision[]) : [];
  const rows = ((data ?? []) as InboxRow[]).map((r) => (memory.length && PENDING.includes(r.status) ? { ...r, past: similarDecisions(memory, { subject: r.subject, body: r.body_text, category: r.category }, { money: true, max: 2 }) } : r));
  return { rows, settings, knowledge: kb, ai: canWriteWithClaude(), lastRun: (runs ?? [])[0] ?? null };
}

/** Pour Aujourd'hui : les courriels qui attendent JP et les brouillons à approuver. */
export async function getInboxAlerts(): Promise<{ waitingJp: InboxRow[]; toApprove: number; toWrite: number; sentAlone24h: number }> {
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [{ data }, { count }] = await Promise.all([
    db().from("inbox_messages").select(COLS).eq("club_id", CLUB_ID).in("status", ["attend_jp", "a_approuver", "a_rediger", "nouveau"]).order("received_at", { ascending: false }).limit(50),
    db().from("inbox_messages").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).eq("status", "envoye").gte("sent_at", since).like("sent_by", "Agent%")
  ]);
  const rows = (data ?? []) as InboxRow[];
  return { waitingJp: rows.filter((r) => r.status === "attend_jp" || (r.route === "jp" && r.status === "a_rediger")), toApprove: rows.filter((r) => r.status === "a_approuver").length, toWrite: rows.filter((r) => r.status === "a_rediger" || r.status === "nouveau").length, sentAlone24h: count ?? 0 };
}

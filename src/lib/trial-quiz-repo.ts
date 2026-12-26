import { markConversions, playerKey, type AcqRecord } from "@/lib/acquisition-core";
import { logOutreach } from "@/lib/outreach";
import type { FunnelCount, QuizFacts } from "@/lib/season-bets";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { groupName, isoDay, leadDraftLine, parseSavedQuiz, postalCode, quizActivities, slotLabel, type LeadContact, type LeadDraft, type QuizActivity, type SavedQuiz } from "@/lib/trial-quiz";

/** « Trouver son groupe », côté base (règles pures : trial-quiz.ts) : l'horaire réel, ce que la famille a répondu, les
 *  lettres à poster. La date choisie est un souhait : l'équipe la confirme dans la liste des prospects. */

const db = () => getSupabaseAdminClient() as any;
export const torontoDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
export const LETTER_CAMPAIGN = "Lettre par la poste";

/** Les pratiques de groupe des filles des 35 prochains jours. */
export async function getQuizActivities(): Promise<QuizActivity[]> {
  const today = torontoDay();
  const until = new Date(Date.parse(`${today}T12:00:00Z`) + 35 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await db().from("coach_activities").select("id, activity_date, start_time, end_time, title, activity_type, location, organization, mcs_cancelled").gte("activity_date", today).lte("activity_date", until).order("activity_date").order("start_time");
  if (error) throw new Error(error.message);
  return quizActivities(
    ((data ?? []) as any[])
      .filter((a) => !a.mcs_cancelled)
      .map((a) => ({ id: a.id, date: String(a.activity_date).slice(0, 10), start: String(a.start_time ?? "").slice(0, 5), end: a.end_time ? String(a.end_time).slice(0, 5) : null, title: String(a.title ?? ""), type: String(a.activity_type ?? ""), location: a.location ?? null, organization: a.organization }))
  );
}

/** Garde le niveau, l'adresse et les réponses avec l'essai. La date souhaitée est relue dans l'horaire, jamais crue sur parole. */
export async function saveTrialAnswers(registrationId: string, input: { level?: string | null; address?: string | null; postal?: string | null; mailConsent?: boolean; quiz?: unknown }): Promise<SavedQuiz | null> {
  let quiz = parseSavedQuiz(input.quiz);
  if (quiz) {
    const act = quiz.wishActivityId ? (await getQuizActivities()).find((a) => a.id === quiz!.wishActivityId) : null;
    quiz = { ...quiz, status: act ? "date" : "attente", wishActivityId: act?.id ?? null, wish: act ? `${groupName(act)} · ${slotLabel(act)}` : null };
  }
  const address = (input.address ?? "").trim().slice(0, 200) || null;
  const code = postalCode(input.postal);
  const { error } = await db()
    .from("registrations")
    .update({ player_level: (input.level ?? "").trim().slice(0, 40) || null, postal_address: address, postal_code: code, mail_consent_at: input.mailConsent && address && code ? new Date().toISOString() : null, trial_quiz: quiz })
    .eq("id", registrationId);
  if (error) throw new Error(error.message);
  return quiz;
}

export interface QuizFamily {
  id: string;
  parentName: string;
  parentEmail: string;
  girl: string;
  city: string | null;
  createdAt: string;
  quiz: SavedQuiz;
  /** Adresse seulement si la famille a accepté de recevoir une lettre. */
  address: { street: string; city: string; postal: string } | null;
  postedAt: string | null;
}
export async function getQuizFamilies(): Promise<QuizFamily[]> {
  const { data, error } = await db().from("registrations").select("id, parent_name, parent_email, player_first_name, player_last_name, city, created_at, trial_quiz, postal_address, postal_code, mail_consent_at, season_id").not("trial_quiz", "is", null).neq("season_id", "demo").order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as any[]).flatMap((r) => {
    const quiz = parseSavedQuiz(r.trial_quiz);
    return quiz ? [{ r, quiz }] : [];
  });
  const ids = rows.map((x) => x.r.id);
  const { data: logs } = ids.length ? await db().from("outreach_log").select("registration_id, sent_at").eq("campaign", LETTER_CAMPAIGN).in("registration_id", ids) : { data: [] };
  const posted = new Map(((logs ?? []) as any[]).map((l) => [l.registration_id, String(l.sent_at)]));
  return rows.map(({ r, quiz }) => ({
    id: r.id,
    parentName: r.parent_name ?? "",
    parentEmail: r.parent_email ?? "",
    girl: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim(),
    city: r.city ?? null,
    createdAt: String(r.created_at),
    quiz,
    address: r.mail_consent_at && r.postal_address && r.postal_code ? { street: r.postal_address, city: r.city ?? "", postal: r.postal_code } : null,
    postedAt: posted.get(r.id) ?? null
  }));
}

export async function markLetterPosted(registrationId: string): Promise<void> {
  const f = (await getQuizFamilies()).find((x) => x.id === registrationId);
  if (!f?.address) throw new Error("Cette famille n'a pas accepté de recevoir une lettre.");
  if (f.postedAt) return;
  await logOutreach({ parentEmail: f.parentEmail, parentName: f.parentName, playerName: f.girl, registrationId, campaign: LETTER_CAMPAIGN, subject: "Lettre de bienvenue", kind: "relance" });
}

/** Le souhait et le niveau de chaque essai, pour la liste des prospects. */
export async function getQuizzes(ids: string[]): Promise<Map<string, SavedQuiz>> {
  if (!ids.length) return new Map();
  const { data } = await db().from("registrations").select("id, trial_quiz").in("id", ids).not("trial_quiz", "is", null);
  return new Map(((data ?? []) as any[]).flatMap((r) => { const q = parseSavedQuiz(r.trial_quiz); return q ? [[r.id as string, q] as const] : []; }));
}
export const dayOptions = (acts: QuizActivity[]) => [...new Set(acts.map((a) => isoDay(a.date)))].sort();

/** Le quiz contre l'ancien formulaire d'essai, cette saison : demandes, essais passés, inscriptions payées. */
export async function getQuizFacts(): Promise<QuizFacts> {
  const { data: season, error: e0 } = await db().from("seasons").select("id").eq("is_active", true).limit(1).maybeSingle();
  if (e0 || !season) throw new Error(e0?.message ?? "Aucune saison en cours.");
  const [regs, others, converted] = await Promise.all([
    db().from("registrations").select("id, season_id, status, is_trial, parent_name, parent_email, player_first_name, player_last_name, created_at, trial_date, trial_quiz").neq("season_id", "demo").order("created_at").limit(5000),
    db().from("session_program_registrations").select("id, status, parent_name, parent_email, player_first_name, player_last_name, created_at").eq("status", "paid").limit(5000),
    db().from("audit_log").select("entity_id").eq("action", "trial_converted").limit(5000)
  ]);
  for (const r of [regs, others, converted]) if (r.error) throw new Error(r.error.message);
  const rec = (table: AcqRecord["table"], r: any): AcqRecord => ({ table, id: r.id, program: "", playerFirst: r.player_first_name ?? "", playerLast: r.player_last_name ?? "", parentName: r.parent_name ?? "", parentEmail: r.parent_email ?? "", parentPhone: null, createdAt: String(r.created_at), source: null, detail: null, hasBusiness: null, businessName: null });
  const rows = (regs.data ?? []) as any[];
  const fromTrial = new Set(((converted.data ?? []) as any[]).map((x) => String(x.entity_id)));
  const paid = [...rows.filter((r) => r.status === "paid" && !r.is_trial).map((r) => rec("registrations", r)), ...((others.data ?? []) as any[]).map((r) => rec("session_program_registrations", r))];
  const today = torontoDay();
  const mature = new Date(Date.parse(`${today}T12:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
  // Une fille une seule fois (sa première demande) ; un essai annulé reste une demande qui n'a pas marché.
  const seen = new Set<string>();
  const trials = rows.filter((r) => {
    const key = playerKey(r.player_first_name, r.player_last_name);
    if (r.season_id !== season.id || !(r.is_trial || fromTrial.has(String(r.id))) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const count = (list: any[]): FunnelCount => {
    const marked = markConversions(list.map((r) => ({ ...rec("registrations", r), trialDate: r.trial_date ? String(r.trial_date).slice(0, 10) : null })), paid);
    const old = marked.filter((t) => t.createdAt.slice(0, 10) <= mature);
    return { requests: marked.length, trials: marked.filter((t) => t.trialDate && t.trialDate < today).length, signed: marked.filter((t) => t.converted).length, matureRequests: old.length, matureSigned: old.filter((t) => t.converted).length };
  };
  return { quiz: count(trials.filter((r) => r.trial_quiz)), form: count(trials.filter((r) => !r.trial_quiz)) };
}

/* ── Le tunnel de l'académie (/academie) : la fiche existe dès les coordonnées ── */

const LEAD_ACTOR = "Page de l'académie";
const UNFINISHED = "L'appeler : essai commencé, pas fini";
const byToken = async (token: string) => {
  const { data, error } = await db().from("trial_prospects").select("id, first_name, birth_year, linked_ref, partner_code").eq("draft_token", token).maybeSingle();
  if (error) throw new Error(error.message);
  return data && !data.partner_code ? data : null;
};

/** `token` est choisi par l'appareil de la famille : envoyer deux fois ne crée rien en double. Une famille déjà cliente ne
 *  devient pas un prospect ; une fiche déjà connue est complétée d'une note, jamais remplacée. */
export async function startQuizLead(token: string, c: LeadContact, from: string): Promise<void> {
  const now = new Date().toISOString();
  const mine = await byToken(token);
  if (mine) {
    if (mine.linked_ref) return;
    await db().from("trial_prospects").update({ ...(c.name ? { parent_name: c.name } : {}), ...(c.email ? { parent_email: c.email } : {}), ...(c.phone ? { parent_phone: c.phone } : {}), draft_at: now, updated_at: now }).eq("id", mine.id);
    return;
  }
  const note = `A laissé ses coordonnées sur la page de l'académie (${from}).`;
  let id: string | null;
  if (c.email) {
    const { recordLead } = await import("@/lib/content-machine-repo");
    id = (await recordLead({ parentName: c.name || null, parentEmail: c.email, parentPhone: c.phone, girlFirstName: null, birthYear: null }, { note, via: `Page de l'académie · ${from}`, nextStep: UNFINISHED, source: "reseaux", actor: LEAD_ACTOR })).prospectId;
  } else {
    const { saveProspect } = await import("@/lib/trial-prospects-repo");
    const tomorrow = new Date(Date.parse(`${torontoDay()}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    id = (await saveProspect({ patch: { via: `Page de l'académie · ${from}`, parentName: c.name, parentPhone: c.phone, owner: "JP", status: "a-contacter", nextStep: UNFINISHED, nextStepOn: tomorrow, source: "reseaux" }, note, actor: LEAD_ACTOR })).id;
  }
  if (!id) return;
  // Une fiche déjà reliée à un essai ou à une académie partenaire garde sa propre suite.
  const { error } = await db().from("trial_prospects").update({ draft_token: token, draft: {}, draft_at: now }).eq("id", id).is("partner_code", null).is("linked_ref", null);
  if (error) throw new Error(error.message);
}

/** Chaque réponse, au fur et à mesure. On remplit seulement ce qui était vide sur la fiche. */
export async function saveQuizLead(token: string, d: LeadDraft): Promise<void> {
  const lead = await byToken(token);
  if (!lead || lead.linked_ref) return;
  const now = new Date().toISOString();
  const { error } = await db().from("trial_prospects").update({ draft: d, draft_at: now, updated_at: now, ...(d.girl && !lead.first_name ? { first_name: d.girl } : {}), ...(d.birthYear && !lead.birth_year ? { birth_year: d.birthYear } : {}) }).eq("id", lead.id).is("linked_ref", null);
  if (error) throw new Error(error.message);
}

/** L'essai est demandé : la fiche suit son inscription, et la tâche dit quoi faire ensuite. */
export async function finishQuizLead(token: string, registrationId: string, girl: { first: string; last: string }, d: LeadDraft, wish: string | null): Promise<void> {
  const lead = await byToken(token);
  if (!lead || lead.linked_ref) return;
  const { saveProspect } = await import("@/lib/trial-prospects-repo");
  await saveProspect({ id: lead.id, patch: { firstName: girl.first, lastName: girl.last, ...(d.birthYear ? { birthYear: d.birthYear } : {}), nextStep: wish ? "Confirmer la date d'essai demandée" : "L'appeler : aucun groupe à l'horaire pour elle", nextStepOn: torontoDay() }, note: `Essai demandé. ${leadDraftLine(d)}${wish ? `. Date souhaitée : ${wish}` : ""}`, actor: LEAD_ACTOR });
  const { error } = await db().from("trial_prospects").update({ linked_ref: `registrations:${registrationId}`, draft: d }).eq("id", lead.id);
  if (error) throw new Error(error.message);
}

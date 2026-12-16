import { exactEmail } from "@/lib/parent-password";
import { createHash, randomBytes } from "node:crypto";

import { GATE_INTRO, GATE_QUESTIONS, gateKey, gateTitle, hasEarlyAccess, isGoogleReviewUrl, meetingRef } from "@/lib/bulletin-gate";
import { BULLETIN_PRESENCE_KEY, parseBulletinPresences } from "@/lib/bulletin-presence";
import { ADDED_BULLETINS_KEY, bulletinKey, hasNoBulletin, bulletinReadiness, CONFIRMED_BULLETINS_KEY, isLateJoiner, type QueueGirl, isHeldForFamily, parseConfirmedBulletins, parseHeldBulletins, HELD_BULLETINS_KEY, periodRange, seasonDates, type BulletinPeriod } from "@/lib/bulletin-report";
import { CLUB_ID } from "@/lib/club";
import { REVIEW_CAMPAIGN } from "@/lib/google-review";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import type { Survey, SurveyInvite, SurveyResponse } from "@/lib/surveys-repo";

/** Le sondage avant le bulletin (P4.8.18, P3.8.19). Règles : bulletin-gate.ts. Le sondage est un vrai sondage de
 *  Voix des familles (`surveys`), un par saison et par bulletin, à l'identifiant fixe (`gateSurveyId`). */

function db() {
  return getSupabaseAdminClient() as any;
}

const EARLY_KEY = "bulletin_apercu_courriels";
export const GOOGLE_LINK_TASK = "avis-google:lien";

async function readSetting(key: string): Promise<string | null> {
  const { data } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", key).maybeSingle();
  return typeof data?.value === "string" ? data.value : null;
}

function parseJson(v: string | null): unknown {
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

/** Les bulletins que JP garde fermés aux familles (réglage « bulletins_retenus »). */
export async function getHeldBulletins(): Promise<BulletinPeriod[]> {
  return parseHeldBulletins(await readSetting(HELD_BULLETINS_KEY));
}

/** Les bulletins déjà confirmés un par un par JP (« registrationId:période »). */
export async function getConfirmedBulletins(): Promise<Set<string>> {
  return parseConfirmedBulletins(await readSetting(CONFIRMED_BULLETINS_KEY));
}

/** Filles ajoutées à la main à la file des bulletins (`bulletins_ajoutes`). */
export async function getAddedBulletins(): Promise<Set<string>> {
  return parseConfirmedBulletins(await readSetting(ADDED_BULLETINS_KEY));
}

/** Heure d'ouverture des bulletins confirmés (réglage « bulletins_ouverture », date ISO ; JP, 15 déc. 2026 : rien n'est
 *  remis avant 22 h, même un bulletin confirmé). Avant cette heure, aucun bulletin confirmé n'est remis. */
export const BULLETIN_OPENING_KEY = "bulletins_ouverture";
export async function getReleasedBulletins(now = Date.now()): Promise<Set<string>> {
  const [opening, confirmed] = await Promise.all([readSetting(BULLETIN_OPENING_KEY), getConfirmedBulletins()]);
  const at = opening ? Date.parse(opening.replace(/^"|"$/g, "")) : NaN;
  return Number.isFinite(at) && now < at ? new Set<string>() : confirmed;
}

/** L'heure d'ouverture des bulletins est-elle passée (`bulletins_ouverture`) ? Sans réglage : ouverts. */
export async function areBulletinsOpen(now = Date.now()): Promise<boolean> {
  const opening = await readSetting(BULLETIN_OPENING_KEY);
  const at = opening ? Date.parse(opening.replace(/^"|"$/g, "")) : NaN;
  return !Number.isFinite(at) || now >= at;
}

/** Ce bulletin est-il encore retenu pour sa famille ? */
export async function isBulletinHeld(registrationId: string, period: BulletinPeriod): Promise<boolean> {
  const [held, confirmed] = await Promise.all([getHeldBulletins(), getReleasedBulletins()]);
  return isHeldForFamily(held, confirmed, registrationId, period);
}

/** JP confirme (ou retire) un bulletin : il est remis à sa famille malgré la retenue de sa période. */
export async function setBulletinConfirmed(registrationId: string, period: BulletinPeriod, confirmed: boolean): Promise<void> {
  const set = await getConfirmedBulletins();
  const key = bulletinKey(registrationId, period);
  if (confirmed) set.add(key);
  else set.delete(key);
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: CONFIRMED_BULLETINS_KEY, value: JSON.stringify([...set]) }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

/** Ce compte voit-il les bulletins avant leur date de remise (comptes de test) ? */
export async function getEarlyAccess(email: string | null | undefined): Promise<boolean> {
  return hasEarlyAccess(email, parseJson(await readSetting(EARLY_KEY)));
}

/** La saison en cours (`seasons.is_active`) : un seul sondage par bulletin pour toute la saison. */
export async function activeSeasonId(): Promise<string> {
  const { data } = await db().from("seasons").select("id").eq("is_active", true).maybeSingle();
  return data?.id ?? "automne-hiver-2026";
}

export async function getGoogleReviewUrl(): Promise<string | null> {
  const v = (await readSetting("google_review_url"))?.trim() ?? "";
  return isGoogleReviewUrl(v) ? v : null;
}

/** L'identifiant du sondage d'une saison et d'un bulletin, toujours le même (dérivé de la clé) : deux parents qui ouvrent
 *  le bulletin au même instant ne peuvent pas créer deux sondages (la 2e création tombe sur la clé primaire). */
export function gateSurveyId(seasonId: string, period: BulletinPeriod): string {
  const h = createHash("sha1").update(`nv-bulletin-gate:${CLUB_ID}:${gateKey(seasonId, period)}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Le sondage d'une saison et d'un bulletin. `create` : le crée (questions de bulletin-gate.ts) s'il n'existe pas. */
export async function getGateSurvey(seasonId: string, period: BulletinPeriod, opts: { create?: boolean } = {}): Promise<Survey | null> {
  const id = gateSurveyId(seasonId, period);
  const read = async () => ((await db().from("surveys").select("*").eq("id", id).eq("club_id", CLUB_ID).maybeSingle()).data as Survey | null) ?? null;
  const found = await read();
  if (found || !opts.create) return found;
  const season = seasonDates(seasonId);
  // La ligne revient de l'insertion : une 2e lecture identique serait servie de la mémoire du rendu (fetch mémorisé par Next).
  const { data: created, error } = await db()
    .from("surveys")
    .insert({
      id,
      club_id: CLUB_ID,
      kind: "bulletin",
      title: gateTitle(period, season.label),
      intro: GATE_INTRO,
      questions: GATE_QUESTIONS,
      status: "envoye",
      sent_at: `${periodRange(seasonId, period, season.start).to}T13:00:00Z`,
      audience_label: "Chaque parent, avant d'ouvrir le bulletin de sa fille (espace famille)",
      auto_reminders: false
    })
    .select("*")
    .maybeSingle();
  if (created) return created as Survey;
  if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
  // Créé au même instant par un autre parent : relu avec une autre requête (pas celle mémorisée plus haut).
  const { data: other } = await db().from("surveys").select("id, club_id, kind, title, intro, questions, status, audience_label, project_label, closes_on, created_at, sent_at").eq("id", id).maybeSingle();
  return (other as Survey | null) ?? null;
}

export interface GateForParent {
  survey: Survey;
  invite: SurveyInvite;
  response: (SurveyResponse & { google_clicked_at?: string | null }) | null;
}

/** L'invitation de ce parent (une par courriel et par sondage, créée la première fois qu'il ouvre le bulletin) et sa réponse. */
export async function getGateForParent(input: { seasonId: string; period: BulletinPeriod; email: string; parentName: string | null; playerNames: string[] }): Promise<GateForParent | null> {
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@")) return null;
  const survey = await getGateSurvey(input.seasonId, input.period, { create: true });
  if (!survey) return null;
  const find = async () => {
    const { data } = await db().from("survey_invites").select("*").eq("survey_id", survey.id).ilike("parent_email", exactEmail(email)).limit(1).maybeSingle();
    return (data as SurveyInvite | null) ?? null;
  };
  let invite = await find();
  if (!invite) {
    const { data: created, error } = await db().from("survey_invites").insert({
      survey_id: survey.id,
      token: randomBytes(12).toString("base64url"),
      parent_email: email,
      parent_name: input.parentName || null,
      player_names: input.playerNames.join(", ") || null,
      segment: "Espace famille",
      sent_at: new Date().toISOString()
    }).select("*").maybeSingle();
    if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
    invite = (created as SurveyInvite | null) ?? ((await db().from("survey_invites").select("id, survey_id, token, parent_email, parent_name, player_names, segment, sent_at, reminder_count, last_reminded_at, opened_at, responded_at").eq("survey_id", survey.id).eq("parent_email", email).maybeSingle()).data as SurveyInvite | null);
    if (!invite) return null;
  }
  const { data: response } = await db().from("survey_responses").select("*").eq("invite_id", invite.id).maybeSingle();
  return { survey, invite, response: response ?? null };
}

/** Le parent a cliqué « Laisser cet avis sur Google » : noté dans sa réponse, et le courriel d'avis Google programmé
 *  2 h après sa réponse (google-review.ts) est annulé, pour ne pas lui redemander ce qu'il vient de faire. */
export async function markGateGoogleClick(responseId: string, email: string): Promise<void> {
  await db().from("survey_responses").update({ google_clicked_at: new Date().toISOString() }).eq("id", responseId).is("google_clicked_at", null);
  await db().from("scheduled_emails").update({ status: "annule" }).eq("club_id", CLUB_ID).eq("campaign", REVIEW_CAMPAIGN).eq("status", "en_attente").ilike("to_email", email.trim().toLowerCase());
}

/** Tâche de JP tant que le lien d'avis de la fiche Google manque (le bouton reste caché sans lui) ; cochée toute seule
 *  dès que le lien est enregistré dans Avis et témoignages. */
export async function syncGoogleLinkTask(): Promise<void> {
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  const url = await getGoogleReviewUrl();
  await syncRefTask(GOOGLE_LINK_TASK, {
    title: "Ajouter le lien d'avis de la fiche Google (P3.8.19)",
    details:
      "Sans ce lien, le bouton « Laisser cet avis sur Google » reste caché aux parents qui donnent 9 ou 10 au sondage du bulletin du 15 décembre.\n" +
      "1. Créer la fiche Google de l'académie si ce n'est pas fait (P3.8.06).\n" +
      "2. Dans la fiche : « Demander des avis », copier le lien (il commence par https://g.page/r/… ou https://search.google.com/local/writereview?placeid=…).\n" +
      "3. Admin → Voix des familles → Avis et témoignages : coller le lien Google et enregistrer. La tâche se coche toute seule.",
    due: "2026-12-08",
    done: !!url,
    doneNote: url ? "Lien enregistré dans Avis et témoignages." : null
  });
}

export interface GateStats {
  survey: Survey;
  invited: number;
  responded: number;
  high: number;
  googleClicks: number;
}

/** Pour l'admin : les sondages de bulletin et leurs chiffres (vus, répondus, 9-10, clics Google). */
export async function listGateStats(): Promise<GateStats[]> {
  const season = await activeSeasonId();
  const ids = (["mi-saison", "fin-saison"] as BulletinPeriod[]).map((p) => gateSurveyId(season, p));
  const [{ data: surveys }, { data: invites }, { data: responses }] = await Promise.all([
    db().from("surveys").select("*").in("id", ids).eq("club_id", CLUB_ID),
    db().from("survey_invites").select("survey_id").in("survey_id", ids),
    db().from("survey_responses").select("survey_id, recommend_score, google_clicked_at").in("survey_id", ids)
  ]);
  return ((surveys ?? []) as Survey[])
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((s) => {
      const res = ((responses ?? []) as any[]).filter((r) => r.survey_id === s.id);
      return {
        survey: s,
        invited: ((invites ?? []) as any[]).filter((i) => i.survey_id === s.id).length,
        responded: res.length,
        high: res.filter((r) => typeof r.recommend_score === "number" && r.recommend_score >= 9).length,
        googleClicks: res.filter((r) => r.google_clicked_at).length
      };
    });
}

/** Le sondage de ce parent connecté pour un bulletin : sa famille (inscriptions reliées), son courriel de compte. */
export async function getParentGate(userId: string, period: BulletinPeriod): Promise<(GateForParent & { email: string }) | null> {
  const { getFamilyRegistrations, getParentAccount } = await import("@/lib/parent-repo");
  const [account, family, seasonId] = await Promise.all([getParentAccount(userId), getFamilyRegistrations(userId).catch(() => []), activeSeasonId()]);
  if (!account?.email || !family.length) return null;
  const gate = await getGateForParent({
    seasonId,
    period,
    email: account.email,
    parentName: account.fullName || null,
    playerNames: family.map((f) => `${f.firstName} ${f.lastName}`.trim())
  });
  return gate ? { ...gate, email: account.email } : null;
}


/** Les filles qui ont un bulletin à remettre pour cette période (pas les arrivées tardives ni celles sans assez de
 *  pratiques), par ordre de prénom, avec celles que JP a déjà confirmées. Même règle que le bulletin (`bulletinReadiness`). */
export async function getBulletinQueue(period: BulletinPeriod): Promise<QueueGirl[]> {
  const seasonId = await activeSeasonId();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const range = periodRange(seasonId, period, today);
  const [{ data: regs }, presenceRaw, confirmed, added] = await Promise.all([
    db().from("registrations").select("id, player_first_name, player_last_name, created_at, program_id").eq("season_id", seasonId).eq("status", "paid"),
    readSetting(BULLETIN_PRESENCE_KEY),
    getConfirmedBulletins(),
    getAddedBulletins()
  ]);
  const presences = parseBulletinPresences(presenceRaw);
  const ids = ((regs ?? []) as any[]).map((r) => r.id as string);
  const evaluated = new Map<string, Set<string>>();
  for (let from = 0; ids.length; from += 1000) {
    const { data, error } = await db()
      .from("player_evaluations")
      .select("registration_id, activity_id, ratings, activity:coach_activities!inner(activity_date)")
      .in("registration_id", ids)
      .gte("activity.activity_date", range.from)
      .lte("activity.activity_date", range.to)
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const e of (data ?? []) as any[]) {
      if (!Object.values(e.ratings ?? {}).some((v) => Number(v) >= 1 && Number(v) <= 5)) continue;
      if (!evaluated.has(e.registration_id)) evaluated.set(e.registration_id, new Set());
      evaluated.get(e.registration_id)!.add(e.activity_id);
    }
    if ((data ?? []).length < 1000) break;
  }
  return ((regs ?? []) as any[])
    .filter((r) => {
      if (hasNoBulletin(r.program_id)) return false;
      const late = period === "mi-saison" && isLateJoiner(r.created_at ? String(r.created_at).slice(0, 10) : null, range.to);
      const present = presences[`${r.id}:${period}`]?.present;
      return bulletinReadiness(evaluated.get(r.id)?.size ?? 0, present, late, added.has(bulletinKey(r.id, period))).ready;
    })
    .map((r) => ({ id: r.id as string, name: `${String(r.player_first_name ?? "").trim()} ${String(r.player_last_name ?? "").trim()}`.trim(), confirmed: confirmed.has(bulletinKey(r.id, period)) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

/** Le parent a-t-il déjà demandé une rencontre pour ce bulletin ? (tâche `rencontre:<bulletin>:<courriel>`, ouverte ou faite) */
export async function hasMeetingRequest(period: BulletinPeriod, email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const { data } = await db().from("team_tasks").select("id").eq("club_id", CLUB_ID).eq("ref", meetingRef(period, email)).limit(1);
  return !!data?.length;
}


/** Le sondage du bulletin que ce parent doit encore remplir avant d'ouvrir le reste de son espace (JP, 16 déc. 2026),
 *  ou null. Bulletins ouverts, au moins une fille qui a un bulletin (pas le 2013-2012, pas un essai), le dernier sondage
 *  de bulletin de la saison encore ouvert et sans réponse de ce courriel. */
export async function getPendingGatePeriod(userId: string): Promise<BulletinPeriod | null> {
  if (!(await areBulletinsOpen().catch(() => false))) return null;
  const { getFamilyRegistrations, getParentAccount } = await import("@/lib/parent-repo");
  const [account, family, seasonId] = await Promise.all([getParentAccount(userId).catch(() => null), getFamilyRegistrations(userId).catch(() => []), activeSeasonId()]);
  const email = account?.email?.trim().toLowerCase();
  if (!email || !family.length) return null;
  const { data: regs } = await db().from("registrations").select("program_id").in("id", family.map((f) => f.registrationId));
  if (!((regs ?? []) as { program_id: string | null }[]).some((r) => !hasNoBulletin(r.program_id))) return null;
  for (const period of ["fin-saison", "mi-saison"] as BulletinPeriod[]) {
    const survey = await getGateSurvey(seasonId, period);
    if (!survey) continue;
    if (survey.status === "ferme") return null;
    const { data } = await db().from("survey_invites").select("responded_at").eq("survey_id", survey.id).ilike("parent_email", exactEmail(email)).limit(1).maybeSingle();
    return data?.responded_at ? null : period;
  }
  return null;
}

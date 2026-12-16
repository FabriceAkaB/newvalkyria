import { CLUB_ID } from "@/lib/club";
import { scheduleEmails } from "@/lib/scheduled-emails";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Avis Google et Facebook automatiques (Mandalart P3.8.09, JP 18 nov. 2026 ; JP 15 déc. 2026 : « je veux beaucoup d'avis,
 *  bons comme mauvais », donc chaque famille qui répond à un sondage, quelle que soit sa note) : 2 heures plus tard, un court
 *  courriel avec les liens pour laisser son avis sur Google et sur Facebook. Demander à tous (jamais seulement aux familles
 *  contentes) respecte la règle de Google. Éteint tant qu'aucun lien n'est enregistré (app_settings « google_review_url »,
 *  « facebook_review_url ») ; une seule demande par courriel, jamais deux. Passe par les envois programmés (annulables). */

export const REVIEW_MIN_SCORE = 0;
export const REVIEW_CAMPAIGN = "Avis Google";

export function shouldAskReview(_score: number | null, url: string | null, alreadyAsked: boolean): boolean {
  return !!url && /^https:\/\//.test(url) && !alreadyAsked;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function reviewEmail(parentName: string | null, playerNames: string | null, url: string | null, facebookUrl: string | null = null) {
  const first = String(parentName ?? "").trim().split(/\s+/)[0];
  const who = playerNames ? ` avec ${playerNames.split(",")[0].trim().split(/\s+/)[0]}` : "";
  const subject = "Votre avis sur New Valkyria, en 30 secondes ?";
  const links = [url ? { label: "Laisser un avis Google", href: url } : null, facebookUrl ? { label: "Laisser un avis Facebook", href: facebookUrl } : null].filter(Boolean) as { label: string; href: string }[];
  const where = links.length > 1 ? "sur Google et sur Facebook" : url ? "sur Google" : "sur Facebook";
  const text = `Bonjour${first ? ` ${first}` : ""},\n\nMerci d'avoir répondu à notre sondage.\n\nVotre avis public compte beaucoup pour nous, qu'il soit très positif ou qu'il nous dise quoi améliorer : il aide d'autres familles à nous connaître et nous aide à progresser. Si vous avez 30 secondes, laissez-le ${where} :\n${links.map((l) => `${l.label} : ${l.href}`).join("\n")}\n\nMerci de faire partie de l'aventure${who}!\n\nL'équipe New Valkyria`;
  const btn = (l: { label: string; href: string }) => `<p><a href="${l.href}" style="display:inline-block;background:#5b2a86;color:#fff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:bold">${l.label}</a></p>`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px"><p>Bonjour${first ? ` ${esc(first)}` : ""},</p><p>Merci d'avoir répondu à notre sondage.</p><p>Votre avis public compte beaucoup pour nous, qu'il soit très positif ou qu'il nous dise quoi améliorer : il aide d'autres familles à nous connaître et nous aide à progresser. Si vous avez 30 secondes, laissez-le ${where} :</p>${links.map(btn).join("")}<p>Merci de faire partie de l'aventure${esc(who)}!</p><p>L'équipe New Valkyria</p></div>`;
  return { subject, text, html };
}

/** Lien « recommander » de la page Facebook (app_settings « facebook_review_url ») ; null tant qu'il n'est pas enregistré. */
export async function getFacebookReviewUrl(): Promise<string | null> {
  const db = getSupabaseAdminClient() as any;
  const { data: setting } = await db.from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "facebook_review_url").maybeSingle();
  const url = typeof setting?.value === "string" ? setting.value : null;
  return url && /^https:\/\//.test(url) ? url : null;
}

/** Lien « laisser un avis » de la fiche Google (app_settings « google_review_url ») ; null tant qu'il n'est pas enregistré. */
export async function getGoogleReviewUrl(): Promise<string | null> {
  const db = getSupabaseAdminClient() as any;
  const { data: setting } = await db.from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "google_review_url").maybeSingle();
  const url = typeof setting?.value === "string" ? setting.value : (setting?.value?.url ?? null);
  return url && /^https:\/\//.test(url) ? url : null;
}

/** Appelé après chaque réponse de sondage ; ne bloque jamais la réponse de la famille. */
export async function maybeAskGoogleReview(input: { email: string | null; parentName: string | null; playerNames: string | null; score: number | null }): Promise<boolean> {
  const email = String(input.email ?? "").trim().toLowerCase();
  if (!email) return false;
  const db = getSupabaseAdminClient() as any;
  const [url, fb] = await Promise.all([getGoogleReviewUrl(), getFacebookReviewUrl()]);
  const { count } = await db.from("scheduled_emails").select("id", { count: "exact", head: true }).eq("campaign", REVIEW_CAMPAIGN).ilike("to_email", email).neq("status", "annule");
  if (!shouldAskReview(input.score, url ?? fb, (count ?? 0) > 0)) return false;
  const mail = reviewEmail(input.parentName, input.playerNames, url, fb);
  await scheduleEmails([{ sendAt: new Date(Date.now() + 2 * 3_600_000).toISOString(), to: email, subject: mail.subject, html: mail.html, text: mail.text, campaign: REVIEW_CAMPAIGN, parentName: input.parentName, playerName: input.playerNames }]);
  return true;
}

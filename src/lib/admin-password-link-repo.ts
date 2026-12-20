import { createHash, randomBytes } from "node:crypto";

import { checkAdminPassword, storeAccessCode } from "@/lib/admin-auth";
import { ADMIN_LINK_HOURS, adminPasswordProblem, linkUsable, parseLinkRow } from "@/lib/admin-password-link";
import { CLUB_ID } from "@/lib/club";
import { env } from "@/lib/env";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lien envoyé à la gérante pour choisir elle-même son mot de passe : une seule fois, 24 heures, jamais le code admin.
 *  Un seul lien vivant à la fois (app_settings « admin_password_link »), gardé haché. */
const KEY = "admin_password_link";
const GERANTE = { name: "Christine", email: "Christinedurand.2@hotmail.com" };

function db() {
  return getSupabaseAdminClient() as any;
}
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function read(): Promise<string | null> {
  const { data } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  return typeof data?.value === "string" ? data.value : null;
}

export async function sendGerantePasswordLink(): Promise<{ to: string }> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const value = JSON.stringify({ hash: hash(token), role: "gerante", expiresAt: new Date(now + ADMIN_LINK_HOURS * 3_600_000).toISOString() });
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value, updated_at: new Date(now).toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  const url = `${env.publicSiteUrl}/acces/${token}`;
  const p = (s: string) => `<p>${s}</p>`;
  const { getResendClient } = await import("@/lib/resend");
  const res = (await getResendClient().emails.send({
    from: env.resendFrom,
    to: GERANTE.email,
    subject: "Choisis ton nouveau mot de passe de l'admin New Valkyria",
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${p(`Bonjour ${GERANTE.name},`)}${p("Voici ton lien pour choisir toi-même un mot de passe plus simple pour l'admin, sans copier-coller.")}<p><a href="${url}" style="display:inline-block;background:#5b2a86;color:#fff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:bold">Choisir mon mot de passe</a></p>${p("Il faut au moins 8 caractères. Deux ou trois mots collés avec un chiffre, c'est facile à retenir.")}<p style="font-size:13px;color:#666">Le lien est valide 24 heures et sert une seule fois. Ne le transfère à personne : il ouvre ton accès. Ton mot de passe actuel fonctionne jusqu'à ce que tu en choisisses un nouveau.</p>${p("L'équipe New Valkyria")}</div>`,
    text: `Bonjour ${GERANTE.name},\n\nVoici ton lien pour choisir toi-même un mot de passe plus simple pour l'admin : ${url}\n\nIl faut au moins 8 caractères. Deux ou trois mots collés avec un chiffre, c'est facile à retenir.\n\nLe lien est valide 24 heures et sert une seule fois. Ne le transfère à personne : il ouvre ton accès. Ton mot de passe actuel fonctionne jusqu'à ce que tu en choisisses un nouveau.\n\nL'équipe New Valkyria`
  } as never)) as { error: { message: string } | null };
  if (res.error) throw new Error("Le courriel n'est pas parti. Réessaie.");
  return { to: GERANTE.email };
}

export async function isPasswordLinkValid(token: string): Promise<boolean> {
  return /^[A-Za-z0-9_-]{30,64}$/.test(token) && linkUsable(parseLinkRow(await read()), hash(token));
}

/** Enregistre le mot de passe choisi. Le lien est pris en une seule fois : deux clics ne peuvent pas s'en servir deux fois. */
export async function consumePasswordLink(token: string, password: string): Promise<string | null> {
  const value = await read();
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token) || !linkUsable(parseLinkRow(value), hash(token))) return "Ce lien n'est plus valide : demande un nouveau lien à JP.";
  const next = password.trim();
  const problem = adminPasswordProblem(next);
  if (problem) return problem;
  const other = await checkAdminPassword(next);
  if (other && other !== "gerante") return "Ce mot de passe n'est pas accepté : choisis-en un autre.";
  const { data: taken } = await db().from("app_settings").delete().eq("club_id", CLUB_ID).eq("key", KEY).eq("value", value).select("key");
  if (!taken?.length) return "Ce lien a déjà servi : demande un nouveau lien à JP.";
  try {
    await storeAccessCode("gerante", next);
  } catch {
    await db().from("app_settings").insert({ club_id: CLUB_ID, key: KEY, value });
    return "Pas enregistré. Réessaie.";
  }
  // Les connexions ouvertes avec l'ancien mot de passe sont fermées.
  await db().from("admin_sessions").delete().eq("role", "gerante");
  return null;
}

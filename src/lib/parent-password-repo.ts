import { createHash, randomBytes } from "node:crypto";

import { env } from "@/lib/env";
import { parentPasswordProblem, RESET_HOURS, RESETS_PER_HOUR, resetUsable, exactEmail } from "@/lib/parent-password";
import { getParentAccount, signInParent } from "@/lib/parent-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Mot de passe oublié et changement de mot de passe d'un parent (JP, 1er déc. 2026). Le jeton n'est gardé que haché. */

function db() {
  return getSupabaseAdminClient() as any;
}
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function userByEmail(email: string): Promise<{ id: string; email: string; firstName: string } | null> {
  const e = email.trim().toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const u = (data?.users ?? []).find((x: any) => String(x.email ?? "").toLowerCase() === e);
    if (u) return { id: u.id, email: e, firstName: String(u.user_metadata?.full_name ?? "").trim().split(" ")[0] };
    if ((data?.users ?? []).length < 200) return null;
  }
  return null;
}

/** Envoie le lien (2 heures). Ne dit jamais si un compte existe ; au plus 3 liens par heure. */
export async function sendParentReset(email: string): Promise<void> {
  const u = await userByEmail(email);
  if (!u) return;
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await db().from("parent_password_resets").select("token_hash", { count: "exact", head: true }).eq("user_id", u.id).gte("created_at", since);
  if ((count ?? 0) >= RESETS_PER_HOUR) return;
  const token = randomBytes(32).toString("base64url");
  const { error } = await db().from("parent_password_resets").insert({ token_hash: hash(token), user_id: u.id, email: u.email, expires_at: new Date(Date.now() + RESET_HOURS * 3_600_000).toISOString() });
  if (error) throw new Error(error.message);
  const url = `${env.publicSiteUrl}/compte/mot-de-passe/${token}`;
  const { getResendClient } = await import("@/lib/resend");
  const hello = `Bonjour${u.firstName ? ` ${u.firstName}` : ""},`;
  await getResendClient().emails.send({
    from: env.resendFrom,
    to: u.email,
    subject: "Choisir un nouveau mot de passe — Espace famille New Valkyria",
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px"><p>${hello.replace(/[<>&]/g, "")}</p><p>Vous avez demandé un nouveau mot de passe pour votre espace famille.</p><p><a href="${url}" style="display:inline-block;background:#5b2a86;color:#fff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:bold">Choisir mon mot de passe</a></p><p style="font-size:13px;color:#666">Ce lien est valide 2 heures et sert une seule fois. Vous n'avez rien demandé ? Ignorez ce courriel : rien ne change.</p></div>`,
    text: `${hello}\n\nVous avez demandé un nouveau mot de passe pour votre espace famille : ${url}\n\nCe lien est valide 2 heures et sert une seule fois. Vous n'avez rien demandé ? Ignorez ce courriel.`
  } as never);
}

async function readReset(token: string) {
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token)) return null;
  const { data } = await db().from("parent_password_resets").select("*").eq("token_hash", hash(token)).maybeSingle();
  if (!data) return null;
  const account = await getParentAccount(data.user_id);
  return resetUsable(data, account?.email ?? null) ? { row: data, account: account! } : null;
}

export const checkParentReset = async (token: string): Promise<{ firstName: string } | null> => {
  const r = await readReset(token);
  return r ? { firstName: r.account.fullName.split(" ")[0] ?? "" } : null;
};

async function setPassword(userId: string, password: string): Promise<void> {
  const { error } = await db().auth.admin.updateUserById(userId, { password });
  if (error) throw new Error("Ce mot de passe n'a pas été accepté. Choisissez-en un autre.");
  // Toutes les connexions ouvertes ailleurs sont fermées.
  await db().from("parent_sessions").delete().eq("user_id", userId);
}

/** Le parent choisit son mot de passe avec le lien reçu. Le lien prouve que le courriel est bien le sien : confirmé. */
export async function consumeParentReset(token: string, password: string): Promise<{ userId: string } | { error: string }> {
  const r = await readReset(token);
  if (!r) return { error: "Ce lien n'est plus valide : demandez-en un nouveau." };
  const problem = parentPasswordProblem(password);
  if (problem) return { error: problem };
  // Pris en une seule fois : deux clics en même temps ne peuvent pas l'utiliser deux fois.
  const { data: taken } = await db().from("parent_password_resets").update({ used_at: new Date().toISOString() }).eq("token_hash", r.row.token_hash).is("used_at", null).select("user_id");
  if (!taken?.length) return { error: "Ce lien a déjà servi : demandez-en un nouveau." };
  try {
    await setPassword(r.row.user_id, password);
  } catch (e) {
    await db().from("parent_password_resets").update({ used_at: null }).eq("token_hash", r.row.token_hash);
    return { error: e instanceof Error ? e.message : "Erreur" };
  }
  const email = r.row.email as string;
  const { data: ok } = await db().from("parent_email_checks").select("token").eq("user_id", r.row.user_id).ilike("email", exactEmail(email)).not("verified_at", "is", null).limit(1);
  if (!ok?.length) await db().from("parent_email_checks").insert({ token: randomBytes(24).toString("base64url"), user_id: r.row.user_id, email, verified_at: new Date().toISOString() });
  return { userId: r.row.user_id };
}

/** Mon compte : changer son mot de passe (l'actuel est exigé). */
export async function changeParentPassword(userId: string, current: string, next: string): Promise<string | null> {
  const account = await getParentAccount(userId);
  if (!account?.email) return "Compte introuvable.";
  const r = await signInParent(account.email, current);
  if ("error" in r || r.userId !== userId) return "Le mot de passe actuel est incorrect.";
  const problem = parentPasswordProblem(next);
  if (problem) return problem;
  await setPassword(userId, next);
  return null;
}

/** Mon compte : changer le nom affiché. */
export async function renameParent(userId: string, fullName: string): Promise<string | null> {
  const name = fullName.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 120) return "Écrivez votre nom complet.";
  const { data } = await db().auth.admin.getUserById(userId);
  const { error } = await db().auth.admin.updateUserById(userId, { user_metadata: { ...(data?.user?.user_metadata ?? {}), full_name: name } });
  return error ? "Pas enregistré. Réessayez." : null;
}

import { photoPath } from "@/lib/player-photos";
import { randomBytes } from "crypto";
import { createClient } from "@supabase/supabase-js";

import { env } from "@/lib/env";
import { exactEmail } from "@/lib/parent-password";
import { getSecondParents } from "@/lib/second-parent";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

function auth() {
  return (getSupabaseAdminClient() as any).auth;
}

/** `signInWithPassword` mute la session active du client Supabase qui l'appelle —
 *  sur le client admin partagé (mis en cache), ça ferait passer toutes les requêtes
 *  suivantes de service_role à l'utilisateur qui vient de se connecter, et casserait
 *  les policies RLS "service_role only" des requêtes suivantes. On utilise donc un
 *  client jetable, jamais réutilisé, uniquement pour cet appel. */
function freshAuthClient() {
  return createClient(env.supabaseUrl!, env.supabaseServiceRoleKey!, {
    auth: { persistSession: false, autoRefreshToken: false }
  }).auth;
}

const SESSION_TTL_DAYS = 30;

/* ── Comptes ───────────────────────────────────────────────────── */

export async function signUpParent(
  email: string,
  password: string,
  fullName: string
): Promise<{ userId: string } | { error: string }> {
  const { data, error } = await auth().admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName }
  });
  if (error) {
    if (error.message?.toLowerCase().includes("already")) {
      return { error: "Un compte existe déjà avec ce courriel." };
    }
    return { error: error.message ?? "Impossible de créer le compte." };
  }
  return { userId: data.user.id as string };
}

export async function signInParent(email: string, password: string): Promise<{ userId: string } | { error: string }> {
  const { data, error } = await freshAuthClient().signInWithPassword({ email, password });
  if (error || !data?.user) {
    return { error: "Courriel ou mot de passe incorrect." };
  }
  return { userId: data.user.id as string };
}

export async function getParentAccount(userId: string): Promise<{ email: string; fullName: string } | null> {
  const { data, error } = await auth().admin.getUserById(userId);
  if (error || !data?.user) return null;
  return {
    email: data.user.email ?? "",
    fullName: (data.user.user_metadata?.full_name as string) ?? ""
  };
}

/* ── Sessions ──────────────────────────────────────────────────── */

export async function createParentSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await db().from("parent_sessions").insert({ token, user_id: userId, expires_at: expiresAt });
  if (error) throw new Error(error.message);
  return token;
}

export async function getParentSessionUserId(token: string): Promise<string | null> {
  const { data, error } = await db().from("parent_sessions").select("user_id, expires_at").eq("token", token).maybeSingle();
  if (error || !data) return null;
  if (new Date(data.expires_at as string).getTime() < Date.now()) return null;
  return data.user_id as string;
}

export async function deleteParentSession(token: string): Promise<void> {
  await db().from("parent_sessions").delete().eq("token", token);
}

/* ── Enfants ───────────────────────────────────────────────────── */

export interface Child {
  id: string;
  parent_user_id: string;
  first_name: string;
  last_name: string;
  dob: string;
  level: string | null;
  club: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
  /** Entité joueuse canonique — jamais reliée automatiquement (rapprochement
   *  nom/DOB saisi par un parent trop risqué sans confirmation humaine).
   *  Reste null tant qu'un futur écran de confirmation ne l'a pas posé. */
  player_id: string | null;
}

export async function getChildrenForParent(userId: string): Promise<Child[]> {
  const { data, error } = await db()
    .from("children")
    .select("*")
    .eq("parent_user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Child[];
}

export async function createChild(
  userId: string,
  input: { firstName: string; lastName: string; dob: string; level: string | null; club: string | null }
): Promise<string> {
  const { data, error } = await db()
    .from("children")
    .insert({
      parent_user_id: userId,
      first_name: input.firstName,
      last_name: input.lastName,
      dob: input.dob,
      level: input.level,
      club: input.club
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function updateChild(
  id: string,
  userId: string,
  patch: Partial<{ firstName: string; lastName: string; dob: string; level: string | null; club: string | null }>
): Promise<void> {
  const columnPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.firstName !== undefined) columnPatch.first_name = patch.firstName;
  if (patch.lastName !== undefined) columnPatch.last_name = patch.lastName;
  if (patch.dob !== undefined) columnPatch.dob = patch.dob;
  if (patch.level !== undefined) columnPatch.level = patch.level;
  if (patch.club !== undefined) columnPatch.club = patch.club;

  const { error } = await db().from("children").update(columnPatch).eq("id", id).eq("parent_user_id", userId);
  if (error) throw new Error(error.message);
}

export async function deleteChild(id: string, userId: string): Promise<void> {
  const { error } = await db().from("children").delete().eq("id", id).eq("parent_user_id", userId);
  if (error) throw new Error(error.message);
}

export async function setChildPhoto(id: string, userId: string, photoUrl: string): Promise<void> {
  const { error } = await db()
    .from("children")
    .update({ photo_url: photoUrl, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("parent_user_id", userId);
  if (error) throw new Error(error.message);
}

/* ── Rattachement à une inscription réelle (entité joueuse) ───────
 *  Jamais automatique — le parent doit confirmer lui-même quelle joueuse
 *  (retrouvée parmi les vraies inscriptions de son compte) correspond à
 *  ce profil enfant. Voir l'audit du 12 août 2026 : fusionner ça en
 *  silence serait risqué (fratrie, orthographe différente...). ── */

export interface PlayerCandidate {
  playerId: string;
  firstName: string;
  lastName: string;
  dob: string | null;
  registrationCount: number;
}

export async function getPlayerCandidatesForEmail(parentEmail: string): Promise<PlayerCandidate[]> {
  const { data, error } = await db()
    .from("registrations")
    .select("player_id, player_first_name, player_last_name, player_dob")
    .eq("parent_email", parentEmail)
    // Payée seulement : une inscription jamais payée au nom d'une autre fille ne relie à rien (JP, 30 nov. 2026).
    .eq("status", "paid")
    .not("player_id", "is", null);
  if (error) throw new Error(error.message);

  const byPlayer = new Map<string, PlayerCandidate>();
  for (const r of (data ?? []) as any[]) {
    const existing = byPlayer.get(r.player_id);
    if (existing) existing.registrationCount += 1;
    else byPlayer.set(r.player_id, { playerId: r.player_id, firstName: r.player_first_name, lastName: r.player_last_name, dob: r.player_dob, registrationCount: 1 });
  }
  return Array.from(byPlayer.values());
}

/** Confirme qu'un profil enfant correspond à cette joueuse — scopé au
 *  compte du parent connecté, jamais modifiable pour un autre parent. */
export async function linkChildToPlayer(childId: string, userId: string, playerId: string): Promise<void> {
  const { error } = await db()
    .from("children")
    .update({ player_id: playerId, updated_at: new Date().toISOString() })
    .eq("id", childId)
    .eq("parent_user_id", userId);
  if (error) throw new Error(error.message);
}

export async function unlinkChildFromPlayer(childId: string, userId: string): Promise<void> {
  const { error } = await db()
    .from("children")
    .update({ player_id: null, updated_at: new Date().toISOString() })
    .eq("id", childId)
    .eq("parent_user_id", userId);
  if (error) throw new Error(error.message);
}

export interface PlayerRegistrationSummary {
  id: string;
  seasonId: string;
  programId: string | null;
  categoryId: string | null;
  status: string;
  isTrial: boolean;
}

/** Toutes les inscriptions (toutes saisons) d'une joueuse déjà reliée à un
 *  profil enfant — c'est ce qui permet d'afficher calendrier/présences/
 *  évaluations/paiements sans jamais exposer les inscriptions d'une autre
 *  famille : l'appelant doit avoir vérifié au préalable que ce player_id
 *  appartient bien à un enfant du parent connecté. */
export async function getRegistrationsForPlayer(playerId: string): Promise<PlayerRegistrationSummary[]> {
  const { data, error } = await db()
    .from("registrations")
    .select("id, season_id, program_id, category_id, status, is_trial")
    .eq("player_id", playerId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({
    id: r.id,
    seasonId: r.season_id,
    programId: r.program_id,
    categoryId: r.category_id,
    status: r.status,
    isTrial: r.is_trial
  }));
}

const CHILD_PHOTO_BUCKET = "child-photos" as const;

export async function uploadChildPhoto(id: string, userId: string, file: File): Promise<string> {
  const supabase = getSupabaseAdminClient() as any;
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${userId}/${id}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(CHILD_PHOTO_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: true });
  if (uploadError) throw new Error(uploadError.message);

  // Stockage privé (Loi 25) : l'adresse du site vérifie que c'est bien cette famille qui regarde.
  const publicUrl = photoPath(CHILD_PHOTO_BUCKET, path);

  await setChildPhoto(id, userId, publicUrl);
  return publicUrl;
}

/* ── Courriel confirmé (avant de voir quoi que ce soit d'un enfant) ───────────
 * Un compte se crée sans vérifier le courriel : n'importe qui pourrait taper celui d'un parent. Tant que le lien reçu
 * par courriel n'est pas cliqué, le compte ne voit ni les inscriptions de ce courriel, ni les vidéos, ni les bulletins
 * d'une joueuse qu'il voudrait relier. */

export async function isParentEmailVerified(userId: string, email: string): Promise<boolean> {
  if (!email) return false;
  const { data } = await db().from("parent_email_checks").select("token").eq("user_id", userId).ilike("email", exactEmail(email)).not("verified_at", "is", null).limit(1);
  return Boolean(data?.length);
}

/** Courriel du compte, seulement s'il est confirmé (sinon null). */
export async function getVerifiedParentEmail(userId: string): Promise<string | null> {
  const account = await getParentAccount(userId);
  if (!account?.email) return null;
  return (await isParentEmailVerified(userId, account.email)) ? account.email : null;
}

/** Envoie le lien de confirmation (un nouveau à chaque demande, au plus un par 2 minutes). */
export async function sendParentEmailCheck(userId: string): Promise<{ sent: boolean; email: string | null }> {
  const account = await getParentAccount(userId);
  if (!account?.email) return { sent: false, email: null };
  const { data: recent } = await db().from("parent_email_checks").select("token").eq("user_id", userId).gte("created_at", new Date(Date.now() - 120_000).toISOString()).limit(1);
  if (recent?.length) return { sent: false, email: account.email };
  const token = randomBytes(24).toString("base64url");
  const { error } = await db().from("parent_email_checks").insert({ token, user_id: userId, email: account.email.toLowerCase() });
  if (error) throw new Error(error.message);
  const url = `${env.publicSiteUrl}/api/compte/confirmer?t=${token}`;
  const { getResendClient } = await import("@/lib/resend");
  await getResendClient().emails.send({
    from: env.resendFrom,
    to: account.email,
    subject: "Confirmez votre courriel — Espace parent New Valkyria",
    html: `<p>Bonjour${account.fullName ? ` ${account.fullName}` : ""},</p><p>Pour protéger les renseignements de votre enfant, confirmez que ce courriel est bien le vôtre :</p><p><a href="${url}" style="display:inline-block;background:#5b2a86;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700">Confirmer mon courriel</a></p><p>Ensuite, votre espace parent affiche les inscriptions, le bulletin et les matchs filmés de votre fille.</p><p>Vous n'avez pas créé de compte ? Ignorez ce message.</p>`
  } as never);
  return { sent: true, email: account.email };
}

/** Lien cliqué : le courriel est confirmé (le lien vaut 7 jours). Rend l'utilisateur, ou null si le lien est invalide. */
export async function confirmParentEmailCheck(token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const { data } = await db().from("parent_email_checks").select("user_id, created_at, verified_at").eq("token", token).maybeSingle();
  if (!data) return null;
  if (!data.verified_at) {
    if (Date.now() - Date.parse(data.created_at) > 7 * 86_400_000) return null;
    await db().from("parent_email_checks").update({ verified_at: new Date().toISOString() }).eq("token", token);
  }
  return data.user_id as string;
}

export interface FamilyRegistration {
  registrationId: string;
  playerId: string | null;
  firstName: string;
  lastName: string;
  seasonId: string | null;
}

/** Les inscriptions de la saison de chaque fille de la famille (une par joueuse : la plus récente payée, hors essai) :
 *  celles des profils reliés, et celles au courriel confirmé du compte (l'autre parent a pu relier l'enfant, ou
 *  personne ne l'a encore fait). Sert au fil, aux points, au bulletin. */
export async function getFamilyRegistrations(userId: string): Promise<FamilyRegistration[]> {
  const [children, email] = await Promise.all([getChildrenForParent(userId), getVerifiedParentEmail(userId)]);
  const playerIds = children.map((c) => c.player_id).filter((x): x is string => Boolean(x));
  const cols = "id, player_id, player_first_name, player_last_name, season_id, created_at";
  // Le deuxième parent : son courriel n'est pas sur l'inscription, l'équipe l'a relié à sa fille.
  const second = email ? ((await getSecondParents())[email.trim().toLowerCase()] ?? []) : [];
  const [{ data: linked }, { data: byEmail }, { data: bySecond }] = await Promise.all([
    playerIds.length
      ? db().from("registrations").select(cols).in("player_id", playerIds).eq("status", "paid").eq("is_trial", false).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    email
      ? db().from("registrations").select(cols).ilike("parent_email", email.replace(/([\\%_])/g, "\\$1")).eq("status", "paid").eq("is_trial", false).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    second.length ? db().from("registrations").select(cols).in("id", second).eq("status", "paid").eq("is_trial", false) : Promise.resolve({ data: [] })
  ]);
  const out = new Map<string, FamilyRegistration>();
  for (const r of [...((linked ?? []) as any[]), ...((byEmail ?? []) as any[]), ...((bySecond ?? []) as any[])]) {
    const first = String(r.player_first_name ?? "").trim();
    const last = String(r.player_last_name ?? "").trim();
    const key = `${first} ${last}`.toLowerCase();
    if (!out.has(key)) out.set(key, { registrationId: r.id, playerId: r.player_id ?? null, firstName: first, lastName: last, seasonId: r.season_id ?? null });
  }
  return [...out.values()];
}

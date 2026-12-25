import { clubPart, findLogo, isUnknownOpponent, clubByInitials } from "@/lib/match-faces-core";
import { orgKey } from "@/lib/match-slots-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Logos des clubs qui réservent des matchs : un logo par club (org_key), ajouté par JP dans l'admin et montré partout
 *  où le club apparaît (admin, page de son match, page des arbitres). Stockage public « club-logos ». */

const BUCKET = "club-logos";
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

function db() {
  return getSupabaseAdminClient() as any;
}

let ready = false;
async function ensureBucket() {
  if (ready) return;
  const { error } = await db().storage.getBucket(BUCKET);
  if (error) {
    const { error: e } = await db().storage.createBucket(BUCKET, { public: true, allowedMimeTypes: LOGO_TYPES, fileSizeLimit: LOGO_MAX_BYTES });
    if (e && !/already exists/i.test(e.message)) throw new Error(e.message);
  }
  ready = true;
}

/** Vérifie le fichier (PNG, JPG ou WebP, 2 Mo maximum) ; renvoie l'erreur à afficher ou null. */
export function logoProblem(file: { type: string; size: number }): string | null {
  if (!LOGO_TYPES.includes(file.type)) return "Choisissez une image PNG, JPG ou WebP.";
  if (file.size > LOGO_MAX_BYTES) return "Image trop lourde (2 Mo maximum).";
  if (file.size === 0) return "Fichier vide.";
  return null;
}

/** Enregistre le logo du club de cette équipe ; toutes les équipes du même club le reçoivent. */
export async function setClubLogo(profileId: string, file: File): Promise<string> {
  const { data: profile } = await db().from("match_team_profiles").select("id, org_key").eq("id", profileId).maybeSingle();
  if (!profile) throw new Error("Équipe introuvable.");
  return setClubLogoByKey(String(profile.org_key), file);
}

/** Le logo d'un club d'après sa clé, même s'il n'a encore aucune équipe (carnet des clubs, académies partenaires). */
export async function setClubLogoByKey(key: string, file: File): Promise<string> {
  const problem = logoProblem(file);
  if (problem) throw new Error(problem);
  await ensureBucket();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${key.replace(/[^a-z0-9-]/g, "-").slice(0, 60) || "club"}-${Date.now()}.${ext}`;
  const { error } = await db().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw new Error(error.message);
  const url = db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl as string;
  for (const table of ["match_team_profiles", "match_clubs"]) {
    const { error: upErr } = await db().from(table).update({ logo_url: url }).eq("org_key", key);
    if (upErr) throw new Error(upErr.message);
  }
  return url;
}

export async function clearClubLogo(profileId: string): Promise<void> {
  const { data: profile } = await db().from("match_team_profiles").select("org_key").eq("id", profileId).maybeSingle();
  if (!profile) throw new Error("Équipe introuvable.");
  await db().from("match_team_profiles").update({ logo_url: null }).eq("org_key", profile.org_key);
  await db().from("match_clubs").update({ logo_url: null }).eq("org_key", profile.org_key);
}

/** Le logo de chaque club, par org_key. */
export async function getClubLogos(): Promise<Map<string, string>> {
  const [{ data: book }, { data }] = await Promise.all([
    db().from("match_clubs").select("org_key, logo_url").not("logo_url", "is", null),
    db().from("match_team_profiles").select("org_key, logo_url").not("logo_url", "is", null)
  ]);
  return new Map([...((book ?? []) as any[]), ...((data ?? []) as any[])].map((r) => [r.org_key, r.logo_url]));
}

/** Le logo d'un club d'après son nom, où qu'il soit écrit (MonClubSportif, fiche du match, réservation). */
export async function getLogoFinder(): Promise<(name: string | null | undefined) => string | null> {
  const [{ data }, { data: book }] = await Promise.all([db().from("match_team_profiles").select("org_key, logo_url"), db().from("match_clubs").select("org_key, logo_url")]);
  const clubs = [...((data ?? []) as any[]), ...((book ?? []) as any[])].map((r) => ({ key: String(r.org_key ?? ""), logo: (r.logo_url as string | null) ?? null }));
  return (name) => {
    if (isUnknownOpponent(name)) return null;
    const part = clubPart(name);
    const key = orgKey(part);
    // « ESM » = « E.S.M. Canada » : un sigle court qui commence le nom d'un seul club. Jamais un simple mot commun
    // (« Saint-Jérôme » prenait le blason de Saint-Louis) : un mauvais blason est pire que des initiales.
    return findLogo(key, clubs) ?? findLogo(clubByInitials(key, clubs), clubs);
  };
}

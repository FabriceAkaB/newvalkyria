import { normalizeAccounts, type AcademyAccount } from "@/lib/academy-accounts";
import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Comptes de l'académie gardés dans `app_settings` « comptes_academie » (JSON en texte). Sans réglage : la liste de départ. */
const KEY = "comptes_academie";
const db = () => getSupabaseAdminClient() as any;

export async function getAcademyAccounts(): Promise<AcademyAccount[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.value) return normalizeAccounts(null);
  try {
    return normalizeAccounts(typeof data.value === "string" ? JSON.parse(data.value) : data.value);
  } catch {
    return normalizeAccounts(null);
  }
}

export async function saveAcademyAccounts(input: unknown): Promise<AcademyAccount[]> {
  const accounts = normalizeAccounts(Array.isArray(input) ? input : []);
  const { error } = await db()
    .from("app_settings")
    .upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(accounts), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return accounts;
}

import { randomUUID } from "crypto";

import { CLUB_ID } from "@/lib/club";
import { decryptSecret, encryptSecret } from "@/lib/mail-config";
import { toRows, upsertEntry, type VaultEntry, type VaultRow } from "@/lib/password-vault";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le coffre entier est chiffré dans `app_settings` « coffre_mots_de_passe » : en base, rien ne se lit en clair
 *  (ni le service, ni l'identifiant, ni le mot de passe). */
const KEY = "coffre_mots_de_passe";
const db = () => getSupabaseAdminClient() as any;

async function load(): Promise<VaultEntry[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.value) return [];
  const parsed = JSON.parse(decryptSecret(String(data.value)));
  return Array.isArray(parsed) ? (parsed as VaultEntry[]) : [];
}

async function store(list: VaultEntry[]): Promise<void> {
  const { error } = await db()
    .from("app_settings")
    .upsert({ club_id: CLUB_ID, key: KEY, value: encryptSecret(JSON.stringify(list)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function listVault(): Promise<VaultRow[]> {
  return toRows(await load());
}

export async function saveVaultEntry(input: Partial<VaultEntry>): Promise<VaultRow[]> {
  const list = upsertEntry(await load(), input, new Date().toISOString(), () => randomUUID());
  await store(list);
  return toRows(list);
}

export async function deleteVaultEntry(id: string): Promise<VaultRow[]> {
  const list = (await load()).filter((e) => e.id !== id);
  await store(list);
  return toRows(list);
}

export async function revealVaultPassword(id: string): Promise<{ service: string; password: string } | null> {
  const e = (await load()).find((x) => x.id === id);
  return e ? { service: e.service, password: e.password } : null;
}

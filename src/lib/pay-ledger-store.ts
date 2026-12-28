import { CLUB_ID } from "@/lib/club";
import { normalizeLedger, type Ledger } from "@/lib/pay-ledger";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lecture et écriture du registre des versements (`app_settings` « paie_versements »). Séparé de `pay-ledger-repo.ts`
 *  parce que le calcul de la paie le lit. */

const KEY = "paie_versements";
const db = () => getSupabaseAdminClient() as any;

/** Une lecture ratée lance une erreur : jamais un registre vide, une paie déjà versée paraîtrait encore due. */
export async function getLedger(): Promise<Ledger> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeLedger(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
}

export async function saveLedger(ledger: Ledger): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(ledger), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

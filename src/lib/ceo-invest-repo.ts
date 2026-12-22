import { normalizeInvest, type InvestPlan } from "@/lib/ceo-invest";
import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Investir sur soi : `app_settings` « investissement_pdg », admin seulement. */

const KEY = "investissement_pdg";
const db = () => getSupabaseAdminClient() as any;

export async function getInvest(): Promise<InvestPlan | null> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value ? normalizeInvest(typeof data.value === "string" ? JSON.parse(data.value) : data.value) : null;
}

export async function saveInvest(raw: unknown): Promise<InvestPlan> {
  const plan = normalizeInvest(raw);
  if (!plan.season || !plan.domains.length) throw new Error("Rien à enregistrer.");
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(plan), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return plan;
}

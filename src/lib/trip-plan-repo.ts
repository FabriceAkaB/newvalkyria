import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { eliteTrip, normalizeTrip, type TripPlan } from "@/lib/trip-plan";

/** Voyage 2028 : le plan dans `app_settings` « voyage_2028 », le devis en PDF dans le stockage privé « documents ». */

const KEY = "voyage_2028";
const db = () => getSupabaseAdminClient() as any;

export async function getTrip(): Promise<{ plan: TripPlan; documentUrl: string | null } | null> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.value) return null;
  const plan = eliteTrip(normalizeTrip(typeof data.value === "string" ? JSON.parse(data.value) : data.value));
  if (!plan.documentPath) return { plan, documentUrl: null };
  const { data: signed } = await db().storage.from("documents").createSignedUrl(plan.documentPath, 3600);
  return { plan, documentUrl: signed?.signedUrl ?? null };
}

export async function saveTrip(raw: unknown): Promise<void> {
  const current = await getTrip();
  // Le document ne se change pas depuis l'écran : une page ouverte depuis longtemps ne peut pas l'effacer.
  const next = { ...eliteTrip(normalizeTrip(raw)), ...(current ? { documentPath: current.plan.documentPath, documentName: current.plan.documentName } : {}) };
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

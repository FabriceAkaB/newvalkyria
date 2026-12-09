import { CLUB_ID } from "@/lib/club";
import { MAINTENANCE_KEY, readMaintenance, type MaintenanceSection } from "@/lib/family-maintenance";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Sections de l'espace famille en maintenance (voir family-maintenance.ts). Lecture impossible = maintenance gardée. */
export async function getFamilyMaintenance(): Promise<Set<MaintenanceSection>> {
  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db.from("app_settings").select("value").eq("key", MAINTENANCE_KEY).maybeSingle();
  if (error) return readMaintenance(null);
  return readMaintenance(data?.value ?? null);
}

export async function setFamilyMaintenance(section: MaintenanceSection, on: boolean): Promise<Set<MaintenanceSection>> {
  const cur = await getFamilyMaintenance();
  if (on) cur.add(section);
  else cur.delete(section);
  const db = getSupabaseAdminClient() as any;
  const row = { club_id: CLUB_ID, key: MAINTENANCE_KEY, value: JSON.stringify([...cur]), updated_at: new Date().toISOString() };
  const { data } = await db.from("app_settings").select("key").eq("key", MAINTENANCE_KEY).maybeSingle();
  const { error } = data ? await db.from("app_settings").update(row).eq("key", MAINTENANCE_KEY) : await db.from("app_settings").insert(row);
  if (error) throw error;
  return cur;
}

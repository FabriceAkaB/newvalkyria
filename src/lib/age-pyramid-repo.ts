import { ageCounts, type AgeCounts } from "@/lib/age-pyramid";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lecture seule : les dates de naissance des inscriptions payées de la saison active, rendues en totaux par année. */
export async function getAgeCounts(): Promise<AgeCounts | null> {
  const db = getSupabaseAdminClient() as any;
  const { data: season, error } = await db.from("seasons").select("id, label, starts_on").eq("is_active", true).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!season) return null;
  const { data, error: e2 } = await db.from("registrations").select("player_dob").eq("season_id", season.id).eq("status", "paid").limit(2000);
  if (e2) throw new Error(e2.message);
  const rows = ((data ?? []) as { player_dob: string | null }[]).map((r, i) => ({ id: String(i), player_dob: r.player_dob, category_label: null }));
  return ageCounts(String(season.label), rows, Number(String(season.starts_on ?? "").slice(0, 4)) || new Date().getFullYear());
}

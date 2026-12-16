import type { BulletinPeriod } from "@/lib/bulletin-report";
import { BULLETIN_PRESENCE_KEY, parseBulletinPresences, type BulletinPresence } from "@/lib/bulletin-presence";
import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** La présence MCS gardée pour un bulletin, si elle a été lue (lecture seule, sans le robot MonClubSportif). */
export async function getBulletinPresence(registrationId: string, period: BulletinPeriod): Promise<BulletinPresence | null> {
  const { data } = await (getSupabaseAdminClient() as any).from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", BULLETIN_PRESENCE_KEY).maybeSingle();
  return parseBulletinPresences(data?.value)[`${registrationId}:${period}`] ?? null;
}

import { CLUB_ID } from "@/lib/club";
import { marketView, readMarket, type Market, type MarketView } from "@/lib/market";
import { getEveryGirl } from "@/lib/player-clubs-repo";
import { getShields } from "@/lib/prelim-schedule-repo";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le relevé des effectifs publics (`app_settings` « marche_laurentides »), relié à nos joueuses à la lecture. */
export async function getMarket(): Promise<{ market: Market; view: MarketView; shields: Record<string, string> } | null> {
  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db.from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "marche_laurentides").maybeSingle();
  if (error) throw new Error(error.message);
  const market = readMarket(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
  if (!market) return null;
  const [girls, shields] = await Promise.all([getEveryGirl(await getActiveSeasonId()), getShields(Object.keys(market.girls)).catch(() => ({}))]);
  return { market, shields, view: marketView(market, girls.map((g) => ({ id: g.playerId, name: g.name, enrolled: !g.link }))) };
}

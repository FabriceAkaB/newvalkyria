import { CLUB_ID } from "@/lib/club";
import { marketView, readMarket, type Market, type MarketView } from "@/lib/market";
import { cityMarket, type CityMarket } from "@/lib/market-map";
import { getEveryGirl } from "@/lib/player-clubs-repo";
import { getShields } from "@/lib/prelim-schedule-repo";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Les filles de chaque ville (recensement), et le relevé des clubs (`app_settings` « marche_laurentides »), reliés à nos joueuses à la lecture. */
export async function getMarketPage(): Promise<{ map: { cities: CityMarket[]; unplaced: number }; board: { market: Market; view: MarketView; shields: Record<string, string> } | null }> {
  const db = getSupabaseAdminClient() as any;
  const [{ data, error }, girls] = await Promise.all([db.from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "marche_laurentides").maybeSingle(), getActiveSeasonId().then(getEveryGirl)]);
  if (error) throw new Error(error.message);
  const map = cityMarket(girls.map((g) => ({ city: g.city, enrolled: !g.link })));
  const market = readMarket(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
  if (!market) return { map, board: null };
  const shields = await getShields(Object.keys(market.girls)).catch(() => ({}));
  return { map, board: { market, shields, view: marketView(market, girls.map((g) => ({ id: g.playerId, name: g.name, enrolled: !g.link }))) } };
}

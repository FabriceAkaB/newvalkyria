import { cleanCare, readCare, type ClubCare } from "@/lib/club-care";
import { CLUB_ID } from "@/lib/club";
import { marketView, readMarket, type Market, type MarketView } from "@/lib/market";
import { cityMarket, type CityMarket } from "@/lib/market-map";
import { readReport, type PlayerReport } from "@/lib/market-players";
import { getEveryGirl } from "@/lib/player-clubs-repo";
import { getShields } from "@/lib/prelim-schedule-repo";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Les filles de chaque ville (recensement), et le relevé des clubs (`app_settings` « marche_laurentides »), reliés à nos joueuses à la lecture. */
export async function getMarketPage(): Promise<{ map: { cities: CityMarket[]; unplaced: number }; care: ClubCare[]; report: PlayerReport | null; board: { market: Market; view: MarketView; shields: Record<string, string> } | null }> {
  const db = getSupabaseAdminClient() as any;
  const [{ data, error }, girls, care, report] = await Promise.all([db.from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "marche_laurentides").maybeSingle(), getActiveSeasonId().then(getEveryGirl), getCare(), getReport()]);
  if (error) throw new Error(error.message);
  const map = cityMarket(girls.map((g) => ({ city: g.city, enrolled: !g.link })));
  const market = readMarket(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
  if (!market) return { map, care, report, board: null };
  const shields = await getShields(Object.keys(market.girls)).catch(() => ({}));
  return { map, care, report, board: { market, shields, view: marketView(market, girls.map((g) => ({ id: g.playerId, name: g.name, enrolled: !g.link }))) } };
}

/** Le relevé des joueuses par club que JP a fourni (le document est dans les fichiers du lancement). */
async function getReport(): Promise<PlayerReport | null> {
  const { data, error } = await (getSupabaseAdminClient() as any).from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "joueuses_par_club").maybeSingle();
  if (error) throw new Error(error.message);
  return readReport(data?.value);
}

const CARE = "clubs_encadrement";
export async function getCare(): Promise<ClubCare[]> {
  const { data, error } = await (getSupabaseAdminClient() as any).from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", CARE).maybeSingle();
  if (error) throw new Error(error.message);
  return readCare(data?.value);
}
/** Range ou enlève un seul club : les autres sont relus juste avant, donc jamais écrasés par une page ouverte depuis longtemps. */
export async function saveCare(raw: unknown, remove = false): Promise<ClubCare[]> {
  const next = cleanCare(raw);
  if (!next) throw new Error("Écris le nom du club.");
  const list = readCare([...(await getCare()).filter((c) => c.club !== next.club), ...(remove ? [] : [next])]);
  const { error } = await (getSupabaseAdminClient() as any).from("app_settings").upsert({ club_id: CLUB_ID, key: CARE, value: JSON.stringify(list), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return list;
}

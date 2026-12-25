import sitemap from "@/app/sitemap";
import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Annonce nos nouvelles pages à Bing (et aux IA qui s'en servent) par IndexNow : seulement quand la liste des pages a
 *  changé. Google n'utilise pas IndexNow : il relit notre plan du site tout seul. Clé publique par nature. */
export const INDEXNOW_KEY = "7c1e5b0d9f2a4c86b3d7e1f09a5c2468";

export async function announcePages(): Promise<{ sent: number }> {
  const db = getSupabaseAdminClient() as any;
  const urls = sitemap().map((u) => u.url);
  const { data } = await db.from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", "indexnow_pages").maybeSingle();
  const known = new Set<string>(data?.value ? JSON.parse(data.value) : []);
  const fresh = urls.filter((u) => !known.has(u));
  if (!fresh.length) return { sent: 0 };
  const res = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: "www.newvalkyria.com", key: INDEXNOW_KEY, keyLocation: `https://www.newvalkyria.com/${INDEXNOW_KEY}.txt`, urlList: fresh }), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`IndexNow : ${res.status}`);
  await db.from("app_settings").upsert({ club_id: CLUB_ID, key: "indexnow_pages", value: JSON.stringify(urls), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  return { sent: fresh.length };
}

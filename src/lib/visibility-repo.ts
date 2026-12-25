import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { growth, keywordRows, mergeReadings, NETWORKS, normalizeReport, rankSummary, standing, type RankReading, type SocialReading, type WeeklyReport, US } from "@/lib/visibility";

/** Notre visibilité, côté base : les relevés datés (`app_settings` « visibilite »). Règles : visibility.ts. */

const db = () => getSupabaseAdminClient() as any;
const KEY = "visibilite";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

async function load(): Promise<{ ranks: RankReading[]; social: SocialReading[]; report: WeeklyReport | null }> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = typeof data?.value === "string" ? JSON.parse(data.value) : data?.value;
  return { ranks: Array.isArray(v?.ranks) ? v.ranks : [], social: Array.isArray(v?.social) ? v.social : [], report: v?.report ?? null };
}

/** Range un relevé. Rien de reconnu = rien d'écrit. */
export async function saveVisibility(raw: unknown): Promise<{ ranks: number; social: number; report: boolean; errors: string[] }> {
  const day = today();
  const r = normalizeReport(raw, day);
  if (r.ranks.length || r.social.length || r.report) {
    const old = await load();
    const value = JSON.stringify({ ranks: mergeReadings(old.ranks, r.ranks, (x) => x.q), social: mergeReadings(old.social, r.social, (x) => `${x.account}|${x.network}`), report: r.report ?? old.report });
    const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value, updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
    if (error) throw new Error(error.message);
  }
  return { ranks: r.ranks.length, social: r.social.length, report: Boolean(r.report), errors: r.errors };
}

export async function getVisibility() {
  const [{ ranks, social, report }, tasks] = await Promise.all([load(), db().from("team_tasks").select("title, ref, status").or("ref.like.google:%,ref.like.seo:%,ref.like.reseaux:%").in("status", ["a_faire", "en_cours"])]);
  const rows = keywordRows(ranks);
  return { rows, summary: rankSummary(rows), report, networks: NETWORKS.map((n) => ({ ...standing(n, social), gained: growth(n, US, social) })), tasks: ((tasks.data ?? []) as any[]).map((t) => ({ title: String(t.title), ref: String(t.ref) })) };
}
export type Visibility = Awaited<ReturnType<typeof getVisibility>>;

import { currentPeriod, periodRange, type BulletinPeriod } from "@/lib/bulletin-report";
import { BULLETIN_PRESENCE_KEY, parseBulletinPresences, presenceFromMcs, type BulletinPresence, type McsPresenceCell } from "@/lib/bulletin-presence";
import { CLUB_ID } from "@/lib/club";
import { isCancelledTitle, isGameTitle, sameMemberName } from "@/lib/mcs-rules";
import { loadTeamTargets, openRobotSession } from "@/lib/mcs-robot-runner";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const db = () => getSupabaseAdminClient() as any;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

/** Relit dans MonClubSportif toutes les pratiques de la période, équipe par équipe, et garde la présence exacte de
 *  chaque fille de la saison active (JP, 15 déc. 2026). Les pratiques d'aujourd'hui et à venir ne comptent pas. */
export async function refreshBulletinPresences(periodArg?: BulletinPeriod): Promise<{ girls: number; teams: number; failed: string[]; unmatched: string[]; skipped?: string }> {
  const session = await openRobotSession();
  if (!session) return { girls: 0, teams: 0, failed: [], unmatched: [], skipped: "Compte robot MonClubSportif pas enregistré." };
  const { data: season } = await db().from("seasons").select("id").eq("is_active", true).maybeSingle();
  const seasonId = season?.id ?? "automne-hiver-2026";
  const period = periodArg ?? currentPeriod(seasonId, today());
  const range = periodRange(seasonId, period, today());
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const to = range.to < yesterday ? range.to : yesterday;
  const { data: regs } = await db()
    .from("registrations")
    .select("id, player_first_name, player_last_name, status, is_trial, created_at")
    .eq("season_id", seasonId)
    .not("status", "in", "(cancelled,unavailable)")
    .order("is_trial", { ascending: true })
    .order("created_at", { ascending: false });
  const regOf = (name: string) => ((regs ?? []) as any[]).find((r) => sameMemberName(name, String(r.player_first_name ?? "").trim(), String(r.player_last_name ?? "").trim()))?.id as string | undefined;
  const cells = new Map<string, McsPresenceCell[]>();
  const failed: string[] = [];
  const unmatched = new Set<string>();
  const teams = (await loadTeamTargets()).filter((t) => t.mcs_team_id && t.mcs_season_id);
  for (const t of teams) {
    try {
      const grid = await session.presencesBetween(t.mcs_team_id!, t.mcs_season_id!, range.from, to, 40);
      const events = new Map(grid.events.map((e) => [e.id, e]));
      for (const row of grid.rows) {
        const reg = regOf(row.name);
        if (!reg) {
          if (Object.keys(row.states).length) unmatched.add(row.name);
          continue;
        }
        const list = cells.get(reg) ?? [];
        for (const [id, state] of Object.entries(row.states)) {
          const e = events.get(Number(id));
          if (!e?.date) continue;
          list.push({ eventId: e.id, date: e.date, game: isGameTitle(e.title), cancelled: !!e.cancelled || isCancelledTitle(e.title), state });
        }
        cells.set(reg, list);
      }
    } catch (e) {
      failed.push(`${t.name} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  // Une lecture qui échoue ne remplace jamais les chiffres déjà gardés : on ne garde que du complet.
  if (failed.length) return { girls: 0, teams: teams.length, failed, unmatched: [...unmatched] };
  const { data: prev } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", BULLETIN_PRESENCE_KEY).maybeSingle();
  let rows: Record<string, BulletinPresence> = {};
  try {
    rows = (JSON.parse(prev?.value ?? "{}").rows ?? {}) as Record<string, BulletinPresence>;
  } catch {
    rows = {};
  }
  for (const k of Object.keys(rows)) if (k.endsWith(`:${period}`)) delete rows[k];
  let girls = 0;
  for (const [reg, list] of cells) {
    const p = presenceFromMcs(list, range.from, to);
    if (!p.total) continue;
    rows[`${reg}:${period}`] = p;
    girls++;
  }
  const value = JSON.stringify({ readAt: new Date().toISOString(), to, rows });
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: BULLETIN_PRESENCE_KEY, value }, { onConflict: "club_id,key" });
  if (error) throw new Error(`Présences du bulletin refusées par la base : ${error.message}`);
  return { girls, teams: teams.length, failed, unmatched: [...unmatched] };
}

/** La présence MCS gardée pour un bulletin, si elle a été lue. */
export async function getBulletinPresence(registrationId: string, period: BulletinPeriod): Promise<BulletinPresence | null> {
  const { data } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", BULLETIN_PRESENCE_KEY).maybeSingle();
  return parseBulletinPresences(data?.value)[`${registrationId}:${period}`] ?? null;
}

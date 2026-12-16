import { CLUB_ID } from "@/lib/club";
import { dueAt, uniqueMatches, videoTask, WATCH_DAYS, type WatchedMatch } from "@/lib/match-video-watch";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

const db = () => getSupabaseAdminClient() as any;
const TZ = "America/Toronto";
const dayOf = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
/** Minuit à Montréal pour une date (AAAA-MM-JJ), en ms. */
function dayStart(date: string): number {
  const noonUtc = Date.parse(`${date}T12:00:00Z`);
  const local = new Date(noonUtc).toLocaleString("en-US", { timeZone: TZ, hour12: false, hour: "2-digit", minute: "2-digit" });
  const [h, m] = local.split(":").map(Number);
  return noonUtc - ((h % 24) * 60 + m) * 60_000;
}

/** Chaque heure (cron `mcs-robot`) : une tâche pour JP par jour de match des filles dont la vidéo manque 6 h après. */
export async function syncMatchVideoTasks(now = Date.now()): Promise<{ days: number; open: number }> {
  const from = dayOf(now - WATCH_DAYS * 86_400_000);
  const to = dayOf(now);
  const [{ data: acts }, { data: slots }, { data: vids }] = await Promise.all([
    db().from("coach_activities").select("activity_date, start_time, end_time, title, activity_type, organization").in("activity_type", ["Match", "Tournoi"]).gte("activity_date", from).lte("activity_date", to),
    db().from("match_slots").select("id, slot_date, start_time, end_time, allowed_gender, internal_teams, match_slot_bookings(status, org_name)").gte("slot_date", from).lte("slot_date", to),
    db().from("match_videos").select("match_date").eq("club_id", CLUB_ID).eq("kind", "match").eq("published", true).gte("match_date", from).lte("match_date", to)
  ]);
  const list: WatchedMatch[] = [];
  for (const a of (acts ?? []) as any[]) {
    if (a.organization || /gar[cç]on/i.test(String(a.title ?? ""))) continue;
    if (!a.start_time) continue;
    list.push({ date: String(a.activity_date).slice(0, 10), start: String(a.start_time).slice(0, 5), end: a.end_time ? String(a.end_time).slice(0, 5) : null, label: String(a.title ?? "Match") });
  }
  for (const s of (slots ?? []) as any[]) {
    if (s.allowed_gender === "garcons" || !s.start_time) continue;
    const paid = ((s.match_slot_bookings ?? []) as any[]).find((b) => b.status === "paid");
    if (!paid && !s.internal_teams) continue;
    list.push({ date: String(s.slot_date).slice(0, 10), start: String(s.start_time).slice(0, 5), end: s.end_time ? String(s.end_time).slice(0, 5) : null, label: paid ? `contre ${paid.org_name}` : "match à l'interne" });
  }
  const byDay = new Map<string, WatchedMatch[]>();
  for (const m of uniqueMatches(list)) byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  const videos = new Map<string, number>();
  for (const v of (vids ?? []) as any[]) videos.set(String(v.match_date).slice(0, 10), (videos.get(String(v.match_date).slice(0, 10)) ?? 0) + 1);
  let open = 0;
  for (const [date, matches] of byDay) {
    const have = videos.get(date) ?? 0;
    const ref = `video-match:${date}`;
    if (have >= matches.length) {
      await syncRefTask(ref, { title: "", done: true, doneNote: "Vidéo publiée dans l'espace famille." });
      continue;
    }
    if (now < dueAt(matches, dayStart(date))) continue;
    const t = videoTask(date, matches, have);
    await syncRefTask(ref, { ...t, due: to, skipIfDone: true, assignee: "JP" });
    open++;
  }
  return { days: byDay.size, open };
}

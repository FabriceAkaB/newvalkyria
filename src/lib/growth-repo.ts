import { CLUB_ID } from "@/lib/club";
import { judge, lessons, type Decision, type Judged, type Reading } from "@/lib/growth";
import { visitStats, type ViewRow } from "@/lib/site-visits";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { trialDays } from "@/lib/trial-results";

/** Décisions et résultats, visites du site : côté base. Règles : growth.ts et site-visits.ts. */

const db = () => getSupabaseAdminClient() as any;
const dayOf = (v: string | Date) => new Date(v).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const today = () => dayOf(new Date());
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** PostgREST rend 1000 lignes à la fois : on lit tout. */
async function all(q: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: { message: string } | null }>, max = 30_000): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < max; i += 1000) {
    const { data, error } = await q(i, i + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function getViews(from: string): Promise<ViewRow[]> {
  const rows = await all((a, b) => db().from("site_views").select("visit, day, path, source, seconds, created_at").eq("club_id", CLUB_ID).gte("day", from).order("created_at").order("id").range(a, b));
  return rows.map((r) => ({ visit: r.visit, day: String(r.day).slice(0, 10), path: r.path, source: r.source, seconds: r.seconds, at: String(r.created_at) }));
}
export async function getVisitPage() {
  const now = today();
  const rows = await getViews(plus(now, -27));
  const { data } = await db().from("site_views").select("day").eq("club_id", CLUB_ID).order("day").limit(1);
  return { since: data?.[0]?.day ? String(data[0].day).slice(0, 10) : null, today: visitStats(rows.filter((r) => r.day === now)), week: visitStats(rows.filter((r) => r.day > plus(now, -7))), month: visitStats(rows), days: Array.from({ length: 28 }, (_, i) => plus(now, i - 27)).map((d) => ({ day: d, visits: new Set(rows.filter((r) => r.day === d).map((r) => r.visit)).size })) };
}

/** Les chiffres de chaque jour, relus dans nos vraies données. Les derniers jours se refont : un essai peut arriver tard. */
export async function recordMetrics(back = 3): Promise<number> {
  const to = today();
  const from = plus(to, -back);
  const since = `${from}T00:00:00-05:00`;
  const [views, regs, posts, conv] = await Promise.all([
    getViews(from),
    all((a, b) => db().from("registrations").select("id, status, is_trial, created_at, trial_notice_at").neq("season_id", "demo").or(`created_at.gte.${since},trial_notice_at.gte.${since}`).order("id").range(a, b)),
    all((a, b) => db().from("marketing_posts").select("id, posted_on").eq("club_id", CLUB_ID).gte("posted_on", from).order("id").range(a, b)),
    all((a, b) => db().from("audit_log").select("id, entity_id").eq("action", "trial_converted").order("id").range(a, b))
  ]);
  // Un essai devenu une inscription reste un essai demandé.
  const converted = new Set(conv.map((r) => String(r.entity_id)));
  const isTrial = (r: any) => r.is_trial || converted.has(String(r.id)) || Boolean(r.trial_notice_at);
  const firstView = (await db().from("site_views").select("day").eq("club_id", CLUB_ID).order("day").limit(1)).data?.[0]?.day;
  const out: { club_id: string; day: string; metric: string; value: number }[] = [];
  const put = (day: string, metric: string, value: number | null) => value !== null && out.push({ club_id: CLUB_ID, day, metric, value });
  for (let d = from; d <= to; d = plus(d, 1)) {
    // Avant le premier jour du compteur, on ne sait pas : pas de zéro inventé.
    if (firstView && d >= String(firstView).slice(0, 10)) {
      const s = visitStats(views.filter((v) => v.day === d));
      const from1 = (ids: string[]) => s.sources.filter((x) => ids.includes(x.id)).reduce((a, x) => a + x.visits, 0);
      put(d, "visites", s.visits);
      put(d, "visites_google", from1(["google"]));
      put(d, "visites_reseaux", from1(["instagram", "facebook", "tiktok", "youtube"]));
      if (s.visits) put(d, "temps_moyen", s.avgSeconds);
    }
    put(d, "essais", regs.filter((r) => isTrial(r) && dayOf(r.created_at) === d).length);
    put(d, "essais_dates", regs.filter((r) => isTrial(r) && r.trial_notice_at && dayOf(r.trial_notice_at) === d).length);
    put(d, "inscriptions", regs.filter((r) => !r.is_trial && r.status === "paid" && dayOf(r.created_at) === d).length);
    put(d, "publications", posts.filter((p) => String(p.posted_on).slice(0, 10) === d).length);
  }
  // Venue, absente, reportée : on relit 45 jours, parce qu'une présence se note parfois plus tard.
  const trials = await import("@/lib/acquisition-goals-repo").then((m) => m.getTrialRows()).catch(() => []);
  if (trials.length)
    for (const t of trialDays(trials, plus(to, -45), to)) {
      put(t.day, "essais_venues", t.came);
      put(t.day, "essais_absentes", t.missed);
      put(t.day, "essais_reportes", t.moved);
    }
  const v = await import("@/lib/visibility-repo").then((m) => m.getVisibility()).catch(() => null);
  if (v?.summary.on) put(v.summary.on, "google_page1", v.summary.page1);
  for (const n of v?.networks ?? []) if (n.ours !== null && n.on && (n.network === "instagram" || n.network === "facebook")) put(n.on, `abonnes_${n.network}`, n.ours);
  if (out.length) {
    const { error } = await db().from("growth_metrics").upsert(out, { onConflict: "club_id,day,metric" });
    if (error) throw new Error(error.message);
  }
  return out.length;
}

/** Ce qui a changé sur le site, noté tout seul : les messages de chaque mise en ligne. */
export async function syncChangelog(days = 4): Promise<number> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "site" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/FabriceAkaB/newvalkyria/commits?per_page=100&since=${plus(today(), -days)}T00:00:00Z`, { headers, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`journal du site : ${res.status}`);
  const rows = ((await res.json()) as any[]).map((c) => ({ club_id: CLUB_ID, kind: "changement", made_on: dayOf(c.commit.author.date), title: String(c.commit.message).split("\n")[0].slice(0, 300), created_by: "Site", ref: `commit:${c.sha}` })).filter((r) => !/^merge/i.test(r.title));
  if (!rows.length) return 0;
  const { error } = await db().from("growth_decisions").upsert(rows, { onConflict: "ref", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return rows.length;
}

const toDecision = (r: any): Decision => ({ id: r.id, madeOn: String(r.made_on).slice(0, 10), title: r.title, why: r.why ?? null, metric: r.metric ?? null, days: r.days, final: r.final ?? null, finalNote: r.final_note ?? null, by: r.created_by });
export async function getWeeklyIdeas(): Promise<{ on: string; pistes: string[] } | null> {
  const v = await (await import("@/lib/visibility-repo")).getVisibility().catch(() => null);
  return v?.report?.pistes?.length ? { on: v.report.on, pistes: v.report.pistes } : null;
}
export async function getGrowth(): Promise<{ judged: Judged[]; changes: { day: string; items: string[] }[]; readings: Reading[]; lessons: ReturnType<typeof lessons> }> {
  const now = today();
  const [d, c, m] = await Promise.all([
    db().from("growth_decisions").select("*").eq("club_id", CLUB_ID).eq("kind", "decision").order("made_on", { ascending: false }).limit(300),
    db().from("growth_decisions").select("made_on, title").eq("club_id", CLUB_ID).eq("kind", "changement").gte("made_on", plus(now, -14)).order("made_on", { ascending: false }).order("created_at").limit(400),
    all((a, b) => db().from("growth_metrics").select("day, metric, value").eq("club_id", CLUB_ID).gte("day", plus(now, -240)).order("day").order("metric").range(a, b))
  ]);
  if (d.error || c.error) throw new Error((d.error ?? c.error).message);
  const readings = m.map((r) => ({ day: String(r.day).slice(0, 10), metric: r.metric, value: Number(r.value) }));
  const decisions = (d.data as any[]).map(toDecision);
  const judged = decisions.map((x) => judge(x, readings, decisions, now));
  const by = new Map<string, string[]>();
  for (const r of c.data as any[]) by.set(String(r.made_on).slice(0, 10), [...(by.get(String(r.made_on).slice(0, 10)) ?? []), r.title]);
  return { judged, changes: [...by].map(([day, items]) => ({ day, items })), readings, lessons: lessons(judged) };
}

export async function addDecision(i: { title: string; why: string; metric: string | null; days: number; madeOn: string }, by: string): Promise<void> {
  const { error } = await db().from("growth_decisions").insert({ club_id: CLUB_ID, kind: "decision", made_on: i.madeOn, title: i.title, why: i.why || null, metric: i.metric, days: i.days, created_by: by });
  if (error) throw new Error(error.message);
}
export async function closeDecision(id: string, final: "garder" | "couper" | "neutre" | null, note: string): Promise<void> {
  const { error } = await db().from("growth_decisions").update({ final, final_note: note || null }).eq("id", id).eq("club_id", CLUB_ID).eq("kind", "decision");
  if (error) throw new Error(error.message);
}
export async function removeDecision(id: string): Promise<void> {
  const { error } = await db().from("growth_decisions").delete().eq("id", id).eq("club_id", CLUB_ID).eq("kind", "decision");
  if (error) throw new Error(error.message);
}

/** Chaque matin (cron `reseaux`) : les chiffres, le journal du site, et une tâche quand un verdict vient de tomber. */
export async function runGrowthDaily(): Promise<Record<string, unknown>> {
  const err = (e: unknown) => (e instanceof Error ? e.message : "erreur");
  const metrics = await recordMetrics().catch(err);
  const changes = await syncChangelog().catch(err);
  const pages = await import("@/lib/indexnow").then((m) => m.announcePages()).catch(err);
  await db().from("site_views").delete().lt("day", plus(today(), -400));
  const g = await getGrowth();
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  const fresh = g.judged.filter((j) => !j.final && (j.verdict === "garder" || j.verdict === "couper"));
  for (const j of fresh)
    await syncRefTask(`decision:${j.id}`, { title: `Verdict : ${j.title}`, details: `${j.verdict === "garder" ? "Ça a donné des résultats : on garde et on en remet." : "Les résultats ont baissé : on coupe ou on change."} Avant ${j.before}, après ${j.after}. Confirme dans /admin/decisions.`, due: today(), done: false, skipIfDone: true });
  for (const j of g.judged.filter((x) => x.final)) await syncRefTask(`decision:${j.id}`, { title: `Verdict : ${j.title}`, due: today(), done: true });
  return { metrics, changes, pages, verdicts: fresh.length };
}

import { CLUB_ID } from "@/lib/club";
import { getVeilleReports } from "@/lib/content-agents-repo";
import { getDailyContacts, getMachineSettings, listInbox } from "@/lib/content-machine-repo";
import { listContacts } from "@/lib/jp-hub-repo";
import { accountOf, addDays, freeDays, modules, nextCombos, normalizePieces, stepOf, type Combo, type MachineAccount, type Pieces, type PlanRow } from "@/lib/media-machine";
import { getBrand } from "@/lib/personal-brand-repo";
import { torontoDay } from "@/lib/social-board-core";
import { connectionStatuses } from "@/lib/social-connect";
import { getEvolution } from "@/lib/social-evolution-repo";
import { PERSO_ID } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** La machine, côté base : rien de nouveau n'est stocké, sauf les pièces de tournage (app_settings « machine_pieces »).
 *  Règles : media-machine.ts. JP Coach ne sort jamais pour la gérante. */
const db = () => getSupabaseAdminClient() as any;
const KEY = "machine_pieces";
const clubOf = (a: MachineAccount) => (a === "jpcoach" ? PERSO_ID : CLUB_ID);
const CONNECTIONS = { meta: "Instagram et Facebook", youtube: "YouTube", tiktok: "TikTok" } as const;

async function planRows(): Promise<PlanRow[]> {
  const { data, error } = await db().from("jp_video_shoots").select("id, title, hook, account, status, publish_state, shoot_on, publish_on, networks, post_kind").eq("club_id", CLUB_ID).limit(2000);
  if (error) throw new Error(error.message);
  const day = (d: unknown) => (d ? String(d).slice(0, 10) : null);
  return ((data ?? []) as any[]).map((r) => ({ id: r.id, title: r.title, hook: r.hook, account: r.account, status: r.status, publishState: r.publish_state, shootOn: day(r.shoot_on), publishOn: day(r.publish_on), networks: r.networks ?? [], postKind: r.post_kind }));
}

export async function getPieces(account: MachineAccount): Promise<Pieces> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", clubOf(account)).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizePieces(data?.value ? JSON.parse(data.value) : null);
}
export async function savePieces(account: MachineAccount, raw: unknown): Promise<Pieces> {
  const p = normalizePieces(raw);
  const { error } = await db().from("app_settings").upsert({ club_id: clubOf(account), key: KEY, value: JSON.stringify(p), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return p;
}

/** Les prochaines vidéos proposées et leur jour : JP Coach suit son rythme ; l'académie reprend après son calendrier. */
async function proposal(account: MachineAccount, rows: PlanRow[], n: number): Promise<(Combo & { date: string })[]> {
  const mine = rows.filter((r) => accountOf(r.account) === account);
  const today = torontoDay(new Date().toISOString());
  const combos = nextCombos(await getPieces(account), mine.map((r) => r.hook), n);
  let from = addDays(today, 3); // le temps de filmer et de monter
  let perDay = 1;
  if (account === "jpcoach") {
    const b = await getBrand();
    perDay = b.perDay;
    if (b.startOn > from) from = b.startOn;
  } else {
    const last = mine.map((r) => r.publishOn).filter((d): d is string => !!d).sort().at(-1);
    if (last && last >= from) from = addDays(last, 1);
  }
  const days = freeDays(mine.map((r) => r.publishOn), from, perDay, combos.length);
  return combos.map((c, i) => ({ ...c, date: days[i] }));
}

/** Met une semaine de vidéos au calendrier, comme idées à filmer. Recalculé ici : un double clic n'ajoute jamais deux fois
 *  la même accroche. */
export async function planWeek(account: MachineAccount, n = 7): Promise<number> {
  const list = await proposal(account, await planRows(), n);
  if (!list.length) return 0;
  const jp = account === "jpcoach";
  const { error } = await db().from("jp_video_shoots").insert(
    list.map((c) => ({ club_id: CLUB_ID, title: c.hook.slice(0, 120), series: "reseaux", status: "idee", hook: c.hook, message: `${c.body}\nAppel : ${c.call}`, publish_on: c.date, post_kind: "organique", networks: jp ? ["tiktok", "instagram", "youtube"] : ["instagram", "facebook"], filmed_by: jp ? "JP" : null, account, format: "Reel 30-45 s", note: "Machine : accroche × corps × appel" }))
  );
  if (error) throw new Error(error.message);
  return list.length;
}

export async function getMachine(admin: boolean, account: MachineAccount) {
  const today = torontoDay(new Date().toISOString());
  const quiet = <T,>(p: Promise<T>, or: T, what: string) => p.catch((e) => (console.error(`machine : ${what}`, e instanceof Error ? e.message : e), or));
  const [all, veille, settings, connections, contacts, hub, inbox, evolution, pieces] = await Promise.all([
    planRows(),
    quiet(getVeilleReports(), [], "veille"),
    getMachineSettings(),
    quiet(connectionStatuses(account === "jpcoach" ? "perso" : "academie"), [], "branchements"),
    quiet(getDailyContacts(), null, "contacts"),
    admin ? quiet(listContacts(), [], "page de JP") : null,
    quiet(listInbox(), [], "commentaires"),
    quiet(getEvolution(admin, 30), null, "familles"),
    getPieces(account)
  ]);
  const rows = all.filter((r) => accountOf(r.account) === account);
  const last = [...veille].sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
  const soon = (d: string | null) => !!d && d >= today && d < addDays(today, 14);
  const scope = account === "jpcoach" ? "perso" : "academie";
  const social = evolution?.clients.filter((c) => c.source === "reseaux" && c.scope === scope) ?? null;
  const yesterday = addDays(today, -1);
  return {
    today,
    rows,
    pieces,
    next: await proposal(account, all, 7),
    buzz: last,
    waiting: rows.filter((r) => stepOf(r) === "valider"),
    clients: social && { yesterday: social.filter((c) => c.day === yesterday).length, week: social.filter((c) => c.day > addDays(today, -7)).length, month: social.filter((c) => c.day > addDays(today, -30)).length },
    modules: modules({
      today,
      veilleDay: last?.day ?? null,
      veilleIdeas: last?.ideas.length ?? 0,
      scripts: all.filter((r) => accountOf(r.account) === account && r.status === "idee" && r.hook).length,
      toFilm: rows.filter((r) => stepOf(r) === "filmer" && (soon(r.publishOn) || soon(r.shootOn))).length,
      waitingOk: rows.filter((r) => stepOf(r) === "valider").length,
      contactsToday: contacts?.items.length ?? 0,
      contactsDone: contacts?.items.filter((c) => contacts.done[c.key]).length ?? 0,
      hubWaiting: hub && hub.filter((c) => c.status === "nouveau").length,
      inboxWaiting: inbox.filter((i) => i.status === "a_valider").length,
      publishOn: settings.publish,
      connected: connections.filter((c) => c.connected).map((c) => CONNECTIONS[c.id]),
      missing: connections.filter((c) => !c.connected).map((c) => CONNECTIONS[c.id])
    })
  };
}

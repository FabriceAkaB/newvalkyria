import { CLUB_ID } from "@/lib/club";
import { getActiveSeasonId, getSeasons } from "@/lib/season-admin-repo";
import {
  jerseyOrderQuantity,
  jerseyOrderTask,
  jerseySeasonOf,
  normalizeJerseySettings,
  upcomingJerseyOrders,
  type JerseyOrder,
  type JerseySeason,
  type JerseySettings
} from "@/lib/season-jersey";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Maillot de la saison (JP, 4 déc. 2026) : réglages (couleurs, coût, dates de commande) dans `app_settings`
 *  « maillots_saison », maillots à donner et remis cette saison (kit d'inscription), tâche « commander les maillots ». */

const KEY = "maillots_saison";
const db = () => getSupabaseAdminClient() as any;
const torontoToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

function parse(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function getJerseySettings(): Promise<JerseySettings> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeJerseySettings(parse(data?.value));
}

export async function saveJerseySettings(input: unknown): Promise<{ before: JerseySettings; after: JerseySettings }> {
  const before = await getJerseySettings();
  const after = normalizeJerseySettings(input);
  const { error } = await db()
    .from("app_settings")
    .upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(after), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return { before, after };
}

export interface JerseySeasonNow {
  seasonKey: string;
  seasonLabel: string;
  kind: JerseySeason;
  /** Filles inscrites (payées, hors essais) : un maillot chacune. */
  girls: number;
  /** Kits cochés « remis » dans Uniformes > Kit d'inscription. */
  delivered: number;
}

export interface JerseyOverview {
  settings: JerseySettings;
  current: JerseySeasonNow | null;
  orders: (JerseyOrder & { quantity: number })[];
}

/** La saison en cours (celle des uniformes et des paiements) et les deux prochaines commandes. */
export async function getJerseyOverview(today = torontoToday()): Promise<JerseyOverview> {
  const [settings, seasonId, seasons] = await Promise.all([getJerseySettings(), getActiveSeasonId(), getSeasons()]);
  let current: JerseySeasonNow | null = null;
  if (seasonId) {
    // Import à la demande : uniform-kits-repo lit aussi les réglages de ce fichier (libellé du maillot).
    const { getBaseUniformList } = await import("@/lib/uniform-kits-repo");
    const rows = await getBaseUniformList(seasonId);
    const label = seasons.find((s) => s.id === seasonId)?.label ?? seasonId;
    current = { seasonKey: seasonId, seasonLabel: label, kind: jerseySeasonOf(seasonId, label), girls: rows.length, delivered: rows.filter((r) => r.delivered).length };
  }
  const girls = current?.girls ?? 0;
  return { settings, current, orders: upcomingJerseyOrders(today, settings).map((o) => ({ ...o, quantity: jerseyOrderQuantity(girls) })) };
}

/** Tâche de JP « Commander les maillots de la saison … », 45 jours avant la date limite (cron `pratiques`).
 *  Une par saison et par année ; cochée ou annulée par JP, elle n'est jamais recréée. */
export async function syncJerseyOrderTasks(today = torontoToday()): Promise<{ tasks: string[] }> {
  const o = await getJerseyOverview(today);
  const tasks: string[] = [];
  for (const order of o.orders) {
    // La date limite a pu changer : une tâche déjà ouverte suit la nouvelle échéance (syncRefTask ne touche pas `due`).
    const { error: dueError } = await db()
      .from("team_tasks")
      .update({ due: order.orderBy, updated_at: new Date().toISOString() })
      .eq("club_id", CLUB_ID)
      .eq("ref", order.ref)
      .in("status", ["a_faire", "en_cours"])
      .neq("due", order.orderBy);
    if (dueError) throw new Error(dueError.message);
    const task = jerseyOrderTask(order, o.settings, o.current?.girls ?? 0, today);
    if (!task) continue;
    const { data: closed, error } = await db().from("team_tasks").select("id").eq("club_id", CLUB_ID).eq("ref", order.ref).not("status", "in", "(a_faire,en_cours)").limit(1);
    if (error) throw new Error(error.message);
    if (closed?.length) continue;
    await syncRefTask(order.ref, task);
    tasks.push(order.ref);
  }
  return { tasks };
}

import { CLUB_ID } from "@/lib/club";
import { JOURNEY_SEED, type JourneyNode, type NodeKind, type SeedNode } from "@/lib/customer-journey-core";
import { AUDIENCES, EXPERIENCE_SEEDS, type Audience } from "@/lib/experience-seeds";
import type { ItemStatus } from "@/lib/parcours-valkyria";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Expériences client : table customer_journey_nodes, un parcours par public (`audience`). La première ouverture range
 *  le gabarit de chaque public (JOURNEY_SEED pour le parent, EXPERIENCE_SEEDS pour les autres). */

const db = () => getSupabaseAdminClient() as any;
const COLS = "id, parent_id, sort_order, kind, title, detail, status, where_ref, improve_for, audience";

async function seed(nodes: SeedNode[], parentId: string | null, audience: Audience, from = 0): Promise<void> {
  for (const [i, n] of nodes.entries()) {
    const { data, error } = await db()
      .from("customer_journey_nodes")
      .insert({ club_id: CLUB_ID, parent_id: parentId, audience, improve_for: n.improveFor ?? null, sort_order: from + i * 10, kind: n.kind, title: n.title, detail: n.detail ?? null, status: n.status ?? "en-place", where_ref: n.where ?? null })
      .select("id")
      .single();
    if (error) throw error;
    if (n.children?.length) await seed(n.children, data.id, audience);
  }
}

export type ExperienceNode = JourneyNode & { audience: Audience };

/** Tous les parcours, tous les publics ; un public encore vide reçoit son gabarit à la première ouverture. */
export async function getExperiences(): Promise<ExperienceNode[]> {
  const read = async () => {
    const { data, error } = await db().from("customer_journey_nodes").select(COLS).eq("club_id", CLUB_ID).limit(1000);
    if (error) throw error;
    return (data ?? []) as ExperienceNode[];
  };
  const nodes = await read();
  const empty = AUDIENCES.filter((a) => !nodes.some((n) => n.audience === a.id));
  if (!empty.length) return nodes;
  for (const a of empty) await seed(a.id === "parent" ? JOURNEY_SEED : EXPERIENCE_SEEDS[a.id], null, a.id);
  return read();
}

export async function getJourney(audience: Audience = "parent"): Promise<ExperienceNode[]> {
  return (await getExperiences()).filter((n) => n.audience === audience);
}

/** Ce que l'académie fait vraiment pour les coachs (« en place »), affiché dans leur espace. */
export async function getCoachPerks(): Promise<{ title: string; detail: string | null }[]> {
  const { data, error } = await db().from("customer_journey_nodes").select("title, detail, sort_order").eq("club_id", CLUB_ID).eq("audience", "coach").eq("kind", "droit").eq("status", "en-place");
  if (error) throw error;
  return ((data ?? []) as any[]).map((n) => ({ title: n.title, detail: n.detail }));
}

export interface NodeInput {
  kind: NodeKind;
  title: string;
  detail?: string | null;
  status: ItemStatus;
  whereRef?: string | null;
  improveFor?: string | null;
}

const clean = (v: string | null | undefined) => (v ?? "").trim() || null;

export async function addNode(parentId: string | null, input: NodeInput, audience: Audience = "parent"): Promise<void> {
  const q = db().from("customer_journey_nodes").select("sort_order").eq("club_id", CLUB_ID).order("sort_order", { ascending: false }).limit(1);
  const { data: last } = parentId ? await q.eq("parent_id", parentId) : await q.is("parent_id", null).eq("audience", audience);
  // Un élément suit toujours le public de son étape.
  const { data: parent } = parentId ? await db().from("customer_journey_nodes").select("audience").eq("id", parentId).maybeSingle() : { data: null };
  const { error } = await db()
    .from("customer_journey_nodes")
    .insert({ club_id: CLUB_ID, audience: parent?.audience ?? audience, improve_for: clean(input.improveFor), parent_id: parentId, sort_order: (last?.[0]?.sort_order ?? 0) + 10, kind: input.kind, title: input.title.trim(), detail: clean(input.detail), status: input.status, where_ref: clean(input.whereRef) });
  if (error) throw error;
}

export async function updateNode(id: string, input: NodeInput): Promise<void> {
  const { error } = await db()
    .from("customer_journey_nodes")
    .update({ improve_for: clean(input.improveFor), kind: input.kind, title: input.title.trim(), detail: clean(input.detail), status: input.status, where_ref: clean(input.whereRef), updated_at: new Date().toISOString() })
    .eq("club_id", CLUB_ID)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteNode(id: string): Promise<void> {
  const { error } = await db().from("customer_journey_nodes").delete().eq("club_id", CLUB_ID).eq("id", id);
  if (error) throw error;
}

/** Monte ou descend un nœud parmi ses frères. */
export async function moveNode(id: string, dir: -1 | 1): Promise<void> {
  const { data: me } = await db().from("customer_journey_nodes").select("id, parent_id, sort_order, audience").eq("id", id).single();
  if (!me) return;
  const q = db().from("customer_journey_nodes").select("id, sort_order").eq("club_id", CLUB_ID);
  const { data: sibs } = me.parent_id ? await q.eq("parent_id", me.parent_id) : await q.is("parent_id", null).eq("audience", me.audience);
  const list = ((sibs ?? []) as { id: string; sort_order: number }[]).sort((a, b) => a.sort_order - b.sort_order);
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  for (const [k, s] of list.entries()) await db().from("customer_journey_nodes").update({ sort_order: k * 10 }).eq("id", s.id);
}

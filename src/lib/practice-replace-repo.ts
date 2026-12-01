import { registerDocument } from "@/lib/documents-repo";
import { listPractices } from "@/lib/practices-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Changer une pratique depuis l'admin (JP, 30 nov. 2026) : nouvelles diapos (PDF) pour une ou plusieurs pratiques, avec
 *  ou sans l'ancien plan bloc par bloc. L'ancienne version est gardée (`coach_activities.practice_versions`, diapos en
 *  catégorie « Ancienne pratique ») et se remet d'un bouton. Les éducateurs doivent relire une pratique changée. */

function db() {
  return getSupabaseAdminClient() as any;
}

const ACTIVE = "Pratique";
const OLD = "Ancienne pratique";
const DECK_FOLDER = "coach_activity/pratiques";
const KEEP = 8;

export interface PracticeVersion {
  at: string;
  by: string;
  docs: { id: string; fileName: string }[];
  blocks: Record<string, unknown>[];
}

export interface NewBlock {
  block_type: string;
  custom_title: string | null;
  exercise_id: string | null;
  duration_minutes: number;
  notes?: string | null;
  setup?: string | null;
  material?: string | null;
  roles?: string | null;
  key_points?: string | null;
  variants?: string | null;
  progressions?: string | null;
}

async function currentVersion(activityId: string, by: string): Promise<{ version: PracticeVersion; versions: PracticeVersion[] }> {
  const [{ data: act, error }, { data: docs, error: e2 }, { data: blocks, error: e3 }] = await Promise.all([
    db().from("coach_activities").select("id, practice_versions").eq("id", activityId).is("organization", null).maybeSingle(),
    db().from("documents").select("id, file_name").eq("entity_type", "coach_activity").eq("entity_id", activityId).eq("category", ACTIVE),
    db().from("activity_session_blocks").select("*").eq("activity_id", activityId).order("block_order")
  ]);
  if (error || e2 || e3) throw new Error((error ?? e2 ?? e3).message);
  if (!act) throw new Error("Pratique introuvable.");
  return { version: { at: new Date().toISOString(), by, docs: ((docs ?? []) as any[]).map((d) => ({ id: d.id, fileName: d.file_name })), blocks: (blocks ?? []) as any[] }, versions: (act.practice_versions ?? []) as PracticeVersion[] };
}

/** Garde la version actuelle, puis pose la nouvelle. `blocks: null` = le plan bloc par bloc actuel reste. */
async function swap(activityId: string, by: string, next: { docIds: string[] | null; blocks: Record<string, unknown>[] | null }): Promise<void> {
  const { version, versions } = await currentVersion(activityId, by);
  const now = new Date().toISOString();
  // D'abord la copie de secours : sans elle, rien n'est touché.
  if (version.docs.length || version.blocks.length) {
    const { error } = await db().from("coach_activities").update({ practice_versions: [version, ...versions].slice(0, KEEP), updated_at: now }).eq("id", activityId);
    if (error) throw new Error(error.message);
  }
  if (next.docIds) {
    const old = version.docs.map((d) => d.id).filter((id) => !next.docIds!.includes(id));
    if (old.length) {
      const { error } = await db().from("documents").update({ category: OLD }).in("id", old);
      if (error) throw new Error(error.message);
    }
    if (next.docIds.length) {
      const { error } = await db().from("documents").update({ category: ACTIVE }).in("id", next.docIds).eq("entity_id", activityId);
      if (error) throw new Error(error.message);
    }
  }
  if (next.blocks) {
    const ids = version.blocks.map((b) => b.id as string);
    if (ids.length) {
      const { error } = await db().from("activity_session_blocks").delete().in("id", ids);
      if (error) throw new Error(error.message);
    }
    if (next.blocks.length) {
      const { error } = await db().from("activity_session_blocks").insert(next.blocks.map((b, i) => ({ ...b, activity_id: activityId, block_order: i })));
      if (error) throw new Error(error.message);
    }
  }
  // La prise de connaissance se refait : c'est une autre pratique.
  const { error: e4 } = await db().from("coach_assignments").update({ practice_read_items: [], practice_read_at: null, updated_at: now }).eq("activity_id", activityId);
  if (e4) throw new Error(e4.message);
}

export interface ReplaceInput {
  activityIds: string[];
  path: string;
  fileName: string;
  /** Le plan bloc par bloc : gardé, vidé (les diapos suffisent), ou remplacé. */
  plan: "garder" | "vider" | NewBlock[] | ((activityId: string) => NewBlock[]);
  by: string;
}

export async function replacePractices(input: ReplaceInput): Promise<{ changed: number }> {
  const ids = [...new Set(input.activityIds)].filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (!ids.length) throw new Error("Choisis au moins une pratique.");
  if (!input.path.startsWith(`${DECK_FOLDER}/`)) throw new Error("Fichier manquant.");
  // Toutes les pratiques sont vérifiées avant d'en changer une seule.
  for (const id of ids) await currentVersion(id, input.by);
  for (const id of ids) {
    const docId = await registerDocument({ entityType: "coach_activity", entityId: id, category: OLD, fileName: input.fileName, storagePath: input.path, uploadedBy: input.by });
    const plan = typeof input.plan === "function" ? input.plan(id) : input.plan;
    await swap(id, input.by, { docIds: [docId], blocks: plan === "garder" ? null : plan === "vider" ? [] : (plan as unknown as Record<string, unknown>[]) });
  }
  return { changed: ids.length };
}

/** Remet une ancienne version (la version actuelle est gardée à son tour). */
export async function restorePractice(activityId: string, at: string, by: string): Promise<void> {
  const { versions } = await currentVersion(activityId, by);
  const v = versions.find((x) => x.at === at);
  if (!v) throw new Error("Cette version n'existe plus.");
  await swap(activityId, by, { docIds: v.docs.map((d) => d.id), blocks: v.blocks });
}

export interface PracticeChangeInfo {
  docs: { id: string; fileName: string }[];
  blocks: number;
  versions: { at: string; by: string; docs: string[]; blocks: number }[];
  /** Les autres pratiques de l'Académie de la même semaine (pour changer plusieurs pratiques d'un coup). */
  week: { id: string; label: string }[];
}

const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function getPracticeChangeInfo(activityId: string, date: string): Promise<PracticeChangeInfo> {
  const monday = shift(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));
  const [{ version, versions }, practices] = await Promise.all([currentVersion(activityId, "JP"), listPractices({ from: monday, to: shift(monday, 6) }).catch(() => [])]);
  const seen = new Set<string>([activityId]);
  const week: PracticeChangeInfo["week"] = [];
  for (const p of practices) {
    if (p.organization || !p.activityId || seen.has(p.activityId) || !["Pratique", "Camp"].includes(p.activityType)) continue;
    seen.add(p.activityId);
    week.push({ id: p.activityId, label: `${new Date(`${p.date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}, ${p.start.replace(":", " h ")} · ${p.group}` });
  }
  return { docs: version.docs, blocks: version.blocks.length, versions: versions.map((v) => ({ at: v.at, by: v.by, docs: v.docs.map((d) => d.fileName), blocks: v.blocks.length })), week };
}

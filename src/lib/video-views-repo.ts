import { cookies } from "next/headers";

import { PARENT_COOKIE_NAME } from "@/lib/parent-auth";
import { getFamilyRegistrations } from "@/lib/parent-repo";
import { listFamilyAccounts, PREVIEW_TTL_SECONDS } from "@/lib/portal-preview";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import type { RawView } from "@/lib/video-views";

function db() {
  return getSupabaseAdminClient() as any;
}

/** Tous les visionnements : matchs et vidéos de progression. */
export async function getVideoViews(): Promise<RawView[]> {
  const out: RawView[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await db().from("match_video_views").select("video_id, progress_video_id, parent_user_id, viewed_at").order("id").range(i, i + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as any[]).map((r) => ({ video: r.video_id ?? r.progress_video_id, user: r.parent_user_id, at: r.viewed_at })).filter((r) => r.video));
    if ((data ?? []).length < 1000) return out;
  }
}

/** Le nom du parent et de ses filles, pour savoir qui a regardé. */
export async function viewerNames(): Promise<Map<string, string>> {
  return new Map((await listFamilyAccounts()).map((a) => [a.userId, `${a.name}${a.children.length ? ` (${a.children.join(", ")})` : ""}`]));
}

/** JP qui ouvre l'espace d'une famille (session d'aperçu de 2 heures) : son visionnement ne compte pas. */
export async function isPreviewSession(): Promise<boolean> {
  const token = (await cookies()).get(PARENT_COOKIE_NAME)?.value;
  if (!token) return false;
  const { data } = await db().from("parent_sessions").select("created_at, expires_at").eq("token", token).maybeSingle();
  return Boolean(data) && Date.parse(data.expires_at) - Date.parse(data.created_at) <= (PREVIEW_TTL_SECONDS + 600) * 1000;
}

/** Une vidéo de progression lancée par le parent : seulement celle de sa fille. */
export async function recordProgressView(userId: string, videoId: string): Promise<boolean> {
  const [{ data: v }, girls] = await Promise.all([db().from("player_progress_videos").select("registration_id, checkpoint").eq("id", videoId).maybeSingle(), getFamilyRegistrations(userId)]);
  if (!v?.checkpoint || !girls.some((g) => g.registrationId === v.registration_id)) return false;
  if (await isPreviewSession()) return true;
  const { error } = await db().from("match_video_views").insert({ progress_video_id: videoId, parent_user_id: userId });
  if (error) throw new Error(error.message);
  return true;
}

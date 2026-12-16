import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Bulletins consultés par les familles (JP, 16 déc. 2026). Une ligne par fille, par bulletin et par compte parent ;
 *  notée quand le parent voit le bulletin remis (après le questionnaire), jamais pendant un aperçu de l'admin. */

function db() {
  return getSupabaseAdminClient() as any;
}

export async function recordBulletinViews(input: { userId: string; email: string | null; registrationIds: string[]; period: string }): Promise<void> {
  if (!input.registrationIds.length) return;
  const now = new Date().toISOString();
  const { data } = await db().from("bulletin_views").select("id, registration_id, view_count").eq("user_id", input.userId).eq("period", input.period).in("registration_id", input.registrationIds);
  const seen = new Map(((data ?? []) as { id: string; registration_id: string; view_count: number }[]).map((r) => [r.registration_id, r]));
  for (const id of input.registrationIds) {
    const row = seen.get(id);
    if (row) await db().from("bulletin_views").update({ last_viewed_at: now, view_count: (row.view_count ?? 1) + 1 }).eq("id", row.id);
    else await db().from("bulletin_views").insert({ club_id: CLUB_ID, registration_id: id, period: input.period, user_id: input.userId, parent_email: input.email?.toLowerCase() ?? null, first_viewed_at: now, last_viewed_at: now });
  }
}

export interface BulletinViewStats {
  /** Bulletins (filles) ouverts au moins une fois. */
  girls: number;
  /** Familles (comptes) qui en ont ouvert au moins un. */
  families: number;
  /** Ouvertures en tout. */
  opens: number;
  byRegistration: Map<string, { first: string; last: string; count: number }>;
}

export async function getBulletinViewStats(period: string): Promise<BulletinViewStats> {
  const { data } = await db().from("bulletin_views").select("registration_id, user_id, first_viewed_at, last_viewed_at, view_count").eq("club_id", CLUB_ID).eq("period", period);
  const byRegistration = new Map<string, { first: string; last: string; count: number }>();
  const users = new Set<string>();
  let opens = 0;
  for (const r of (data ?? []) as any[]) {
    users.add(r.user_id);
    opens += r.view_count ?? 1;
    const cur = byRegistration.get(r.registration_id);
    byRegistration.set(r.registration_id, cur
      ? { first: cur.first < r.first_viewed_at ? cur.first : r.first_viewed_at, last: cur.last > r.last_viewed_at ? cur.last : r.last_viewed_at, count: cur.count + (r.view_count ?? 1) }
      : { first: r.first_viewed_at, last: r.last_viewed_at, count: r.view_count ?? 1 });
  }
  return { girls: byRegistration.size, families: users.size, opens, byRegistration };
}

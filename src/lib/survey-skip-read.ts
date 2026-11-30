import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lecture seule, à part de survey-skip-repo.ts : coach-portal-repo est aussi chargé par des composants du navigateur, il ne
 *  doit donc jamais importer les tâches ni les courriels (nodemailer). */

function db() {
  return getSupabaseAdminClient() as any;
}

/** Les pratiques dont le sondage est déclaré « pas complété » ; `approvedOnly` : accepté par JP seulement. */
export async function skippedActivityIds(ids: string[], approvedOnly = false): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data } = await db().from("coach_activities").select("id, survey_skip_approved_at").in("id", ids).not("survey_skipped_at", "is", null);
  return new Set(((data ?? []) as any[]).filter((a) => !approvedOnly || a.survey_skip_approved_at).map((a) => a.id as string));
}

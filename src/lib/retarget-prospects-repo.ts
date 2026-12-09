import "server-only";

import { retargetList, type RetargetGirl, type RetargetInput } from "@/lib/retarget-prospects";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export type RetargetRow = RetargetGirl & { lastContact: { at: string; kind: string; subject: string | null } | null };

/** Les filles de la saison active qui ne se sont pas inscrites (voir retarget-prospects.ts), avec le dernier
 *  message noté dans le journal des relances pour leur famille. */
export async function getRetargetGirls(now = new Date()): Promise<RetargetRow[]> {
  const db = getSupabaseAdminClient() as any;
  const seasonId = await getActiveSeasonId();
  if (!seasonId) return [];
  const cols = "id, status, is_trial, created_at, player_first_name, player_last_name, parent_name, parent_email, parent_phone, player_dob, program_id, acquisition_source";
  const [{ data: regs }, { data: programs }, { data: sp }, { data: se }, { data: log }] = await Promise.all([
    db.from("registrations").select(cols).eq("season_id", seasonId),
    db.from("programs").select("id, name").eq("season_id", seasonId),
    db.from("session_program_registrations").select("player_first_name, player_last_name, parent_email").eq("status", "paid"),
    db.from("sport_etudes_registrations").select("player_first_name, player_last_name, parent_email").eq("status", "paid"),
    db.from("outreach_log").select("parent_email, sent_at, kind, subject").order("sent_at", { ascending: false }).limit(5000)
  ]);
  const progName = new Map<string, string>(((programs ?? []) as any[]).map((p) => [p.id, p.name]));
  const all = (regs ?? []) as any[];
  const person = (r: any) => ({ firstName: r.player_first_name, lastName: r.player_last_name, parentEmail: r.parent_email });
  const rows: RetargetInput[] = all.map((r) => ({
    id: r.id,
    status: r.status,
    isTrial: !!r.is_trial,
    createdAt: r.created_at,
    firstName: r.player_first_name,
    lastName: r.player_last_name,
    parentName: r.parent_name,
    parentEmail: r.parent_email,
    parentPhone: r.parent_phone,
    dob: r.player_dob,
    program: progName.get(r.program_id) ?? r.program_id ?? null,
    source: r.acquisition_source ?? null
  }));
  const paid = [...all.filter((r) => r.status === "paid"), ...((sp ?? []) as any[]), ...((se ?? []) as any[])].map(person);
  const trials = all.filter((r) => r.is_trial && r.status === "pending").map(person);
  const last = new Map<string, { at: string; kind: string; subject: string | null }>();
  for (const l of (log ?? []) as any[]) {
    const e = String(l.parent_email ?? "").trim().toLowerCase();
    if (e && !last.has(e)) last.set(e, { at: l.sent_at, kind: l.kind, subject: l.subject ?? null });
  }
  return retargetList(rows, paid, trials, now).map((g) => ({ ...g, lastContact: last.get(String(g.parentEmail ?? "").trim().toLowerCase()) ?? null }));
}

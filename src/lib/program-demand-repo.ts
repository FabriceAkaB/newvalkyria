import "server-only";

import { CLUB_ID } from "@/lib/club";
import { matchAdvanced, seatSource, type SeatSource } from "@/lib/program-demand";
import type { DemandOverview } from "@/lib/return-intents-repo";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Programmes payés qui sont de l'avancé (Team et Solo Valkyria Avancé). */
const ADVANCED_PROGRAM = /avanc/i;

/** Réponses des parents, prêtes pour les programmes du lancement. Avancé = joueuse (pas remplaçante) d'une équipe « AV » de
 *  MonClubSportif, ou inscrite à un programme avancé. */
export async function getSeatSource(demand: DemandOverview): Promise<SeatSource> {
  const db = getSupabaseAdminClient() as any;
  const seasonId = await getActiveSeasonId();
  const read = async (q: PromiseLike<{ data: any[] | null; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data ?? [];
  };
  const [teams, members, regs, programs] = await Promise.all([
    read(db.from("mcs_teams").select("id, name").eq("club_id", CLUB_ID)),
    read(db.from("mcs_team_members").select("team_id, mcs_name").eq("club_id", CLUB_ID).eq("section", "joueuse").limit(2000)),
    seasonId ? read(db.from("registrations").select("player_first_name, player_last_name, program_id").eq("season_id", seasonId).eq("status", "paid")) : [],
    seasonId ? read(db.from("programs").select("id, name").eq("season_id", seasonId)) : []
  ]);
  const av = new Set(teams.filter((t) => /\bAV\b/.test(String(t.name))).map((t) => t.id));
  const progs = new Set(programs.filter((p) => ADVANCED_PROGRAM.test(String(p.name))).map((p) => p.id));
  const full = (r: any) => `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim();
  const names = [...members.filter((m) => av.has(m.team_id)).map((m) => String(m.mcs_name)), ...regs.filter((r) => progs.has(r.program_id)).map(full)];
  return seatSource(demand.projects, matchAdvanced(names, regs.map(full)));
}

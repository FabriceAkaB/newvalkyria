import { birthYearOf, categoryYears } from "@/lib/birth-years";
import { CLUB_ID } from "@/lib/club";
import { clubName, readWeeks, type ClubGirl, type TeamWeek } from "@/lib/player-clubs";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Club de chaque inscrite (`players.home_club`) et soirs des équipes de club (`app_settings` « horaires_clubs »). */

const KEY = "horaires_clubs";
const db = () => getSupabaseAdminClient() as any;
const wordsOf = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

async function rows(q: PromiseLike<{ data: any[] | null; error: { message: string } | null }>): Promise<any[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getClubGirls(seasonId: string): Promise<ClubGirl[]> {
  const [regs, members, teams] = await Promise.all([
    rows(db().from("registrations").select("player_id, player_first_name, player_last_name, player_dob, category_id, city, player:players(home_club)").eq("season_id", seasonId).eq("status", "paid").eq("is_trial", false).order("created_at")),
    rows(db().from("mcs_team_members").select("team_id, mcs_name").eq("club_id", CLUB_ID).eq("section", "joueuse").limit(3000)),
    rows(db().from("mcs_teams").select("id, name").eq("club_id", CLUB_ID))
  ]);
  const teamName = new Map(teams.map((t) => [t.id, String(t.name)]));
  const groups = new Map<string, string[]>();
  for (const m of members) {
    const k = wordsOf(m.mcs_name);
    const name = teamName.get(m.team_id);
    if (name && !groups.get(k)?.includes(name)) groups.set(k, [...(groups.get(k) ?? []), name]);
  }
  const seasonYear = new Date().getFullYear();
  const out = new Map<string, ClubGirl>();
  for (const r of regs) {
    if (!r.player_id || out.has(r.player_id)) continue;
    const first = String(r.player_first_name ?? "").trim();
    const last = String(r.player_last_name ?? "").trim();
    // Sans date de naissance : l'année de sa catégorie, seulement si elle n'en couvre qu'une.
    const cat = categoryYears(r.category_id);
    out.set(r.player_id, {
      playerId: r.player_id,
      name: `${first} ${last}`.trim(),
      year: birthYearOf(r.player_dob, seasonYear) ?? (cat.length === 1 ? cat[0] : null),
      city: String(r.city ?? "").trim().replace(/^non spécifié$/i, "") || null,
      club: r.player?.home_club ?? null,
      groups: groups.get(wordsOf(`${first} ${last}`)) ?? []
    });
  }
  return [...out.values()];
}

export async function getClubWeeks(): Promise<Record<string, TeamWeek>> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return readWeeks(data?.value);
}

export async function setGirlClub(playerId: string, club: unknown): Promise<string | null> {
  const name = clubName(club);
  const { data, error } = await db().from("players").update({ home_club: name }).eq("id", playerId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Joueuse introuvable.");
  return name;
}

export async function setTeamWeek(key: string, week: unknown): Promise<Record<string, TeamWeek>> {
  const weeks = await getClubWeeks();
  const clean = readWeeks({ [key]: week })[key];
  if (clean) weeks[key] = clean;
  else delete weeks[key];
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(weeks), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return weeks;
}

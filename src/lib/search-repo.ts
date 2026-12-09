import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

export interface PlayerSearchResult {
  playerId: string;
  firstName: string;
  lastName: string;
  dob: string | null;
  registrations: { id: string; seasonId: string; status: string; parentName: string; parentEmail: string }[];
  leadCount: number;
}

export interface CoachSearchResult {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  status: string;
}

export interface FamilySearchResult {
  parentName: string;
  parentEmail: string;
  players: string[];
  seasonId: string;
}

export interface ClubSearchResult {
  orgKey: string;
  orgName: string;
  teams: string[];
}

export interface ExerciseSearchResult {
  id: string;
  title: string;
  category: string | null;
}

export interface GlobalSearchResults {
  players: PlayerSearchResult[];
  coaches: CoachSearchResult[];
  families: FamilySearchResult[];
  clubs: ClubSearchResult[];
  exercises: ExerciseSearchResult[];
}

const EMPTY: GlobalSearchResults = { players: [], coaches: [], families: [], clubs: [], exercises: [] };

/** Recherche transversale (section 35 de l'audit) — s'appuie sur l'entité
 *  joueuse canonique (players) pour retrouver en une fois toutes les
 *  inscriptions d'une même joueuse, toutes saisons confondues. */
export async function globalSearch(query: string): Promise<GlobalSearchResults> {
  // Les caractères qui changent le sens d'un filtre PostgREST (virgule, parenthèses, jokers) sont retirés.
  const q = query.trim().replace(/[,()%_*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (q.length < 2) return EMPTY;

  const supabase = db();

  const { data: playerRows, error: playerErr } = await supabase
    .from("players")
    .select("id, first_name, last_name, dob")
    .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
    .limit(8);
  if (playerErr) throw new Error(playerErr.message);

  const playerIds = (playerRows ?? []).map((p: any) => p.id);
  const [{ data: regRows, error: regErr }, { data: leadRows, error: leadErr }] = await Promise.all([
    playerIds.length > 0
      ? supabase.from("registrations").select("id, player_id, season_id, status, parent_name, parent_email").in("player_id", playerIds)
      : Promise.resolve({ data: [], error: null }),
    playerIds.length > 0 ? supabase.from("leads").select("id, player_id").in("player_id", playerIds) : Promise.resolve({ data: [], error: null })
  ]);
  if (regErr) throw new Error(regErr.message);
  if (leadErr) throw new Error(leadErr.message);

  const players: PlayerSearchResult[] = (playerRows ?? []).map((p: any) => ({
    playerId: p.id,
    firstName: p.first_name,
    lastName: p.last_name,
    dob: p.dob,
    registrations: (regRows ?? [])
      .filter((r: any) => r.player_id === p.id)
      .map((r: any) => ({ id: r.id, seasonId: r.season_id, status: r.status, parentName: r.parent_name, parentEmail: r.parent_email })),
    leadCount: (leadRows ?? []).filter((l: any) => l.player_id === p.id).length
  }));

  const { data: coachRows, error: coachErr } = await supabase
    .from("coaches")
    .select("id, first_name, last_name, email, status")
    .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
    .limit(10);
  if (coachErr) throw new Error(coachErr.message);

  const coaches: CoachSearchResult[] = (coachRows ?? []).map((c: any) => ({ id: c.id, firstName: c.first_name, lastName: c.last_name, email: c.email, status: c.status }));

  // Familles (parent par nom ou courriel), clubs adverses et exercices (JP, 8 déc. 2026 : un vrai espace recherche).
  const [{ data: famRows }, { data: clubRows }, { data: exRows }] = await Promise.all([
    supabase.from("registrations").select("parent_name, parent_email, player_first_name, season_id, created_at").or(`parent_name.ilike.%${q}%,parent_email.ilike.%${q}%`).neq("season_id", "demo").order("created_at", { ascending: false }).limit(40),
    supabase.from("match_team_profiles").select("org_key, org_name, team_label, archived_at").ilike("org_name", `%${q}%`).is("archived_at", null).limit(30),
    supabase.from("exercises").select("id, title, category").ilike("title", `%${q}%`).limit(8)
  ]);
  const fam = new Map<string, FamilySearchResult>();
  for (const r of (famRows ?? []) as any[]) {
    const e = String(r.parent_email ?? "").toLowerCase();
    const f: FamilySearchResult = fam.get(e) ?? { parentName: r.parent_name, parentEmail: r.parent_email, players: [], seasonId: r.season_id };
    const first = String(r.player_first_name ?? "").trim();
    if (first && !f.players.includes(first)) f.players.push(first);
    fam.set(e, f);
  }
  const club = new Map<string, ClubSearchResult>();
  for (const r of (clubRows ?? []) as any[]) {
    if (String(r.org_name).startsWith("DÉMO")) continue;
    const c: ClubSearchResult = club.get(r.org_key) ?? { orgKey: r.org_key, orgName: r.org_name, teams: [] };
    if (r.team_label && !c.teams.includes(r.team_label)) c.teams.push(r.team_label);
    club.set(r.org_key, c);
  }
  return {
    players,
    coaches,
    families: [...fam.values()].slice(0, 8),
    clubs: [...club.values()].slice(0, 6),
    exercises: ((exRows ?? []) as any[]).map((x) => ({ id: x.id, title: x.title, category: x.category ?? null }))
  };
}

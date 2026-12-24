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
  /** Filles notées à la main, sans formulaire. */
  prospects: { id: string; name: string; detail: string }[];
  tournaments: { slug: string; name: string }[];
  sponsors: { id: string; name: string; status: string | null }[];
}

const EMPTY: GlobalSearchResults = { players: [], coaches: [], families: [], clubs: [], exercises: [], prospects: [], tournaments: [], sponsors: [] };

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
  const [{ data: famRows }, { data: clubRows }, { data: exRows }, { data: bookRows }, { data: prospectRows }, { data: tournamentRows }, { data: sponsorRows }] = await Promise.all([
    supabase.from("registrations").select("parent_name, parent_email, player_first_name, season_id, created_at").or(`parent_name.ilike.%${q}%,parent_email.ilike.%${q}%`).neq("season_id", "demo").order("created_at", { ascending: false }).limit(40),
    supabase.from("match_team_profiles").select("org_key, org_name, team_label, archived_at").ilike("org_name", `%${q}%`).is("archived_at", null).limit(30),
    supabase.from("exercises").select("id, title, category").ilike("title", `%${q}%`).limit(8),
    // Le carnet des clubs (même sans équipe), les filles hors plateforme, les tournois et les commanditaires (22 déc. 2026).
    supabase.from("match_clubs").select("org_key, org_name, contact_name").or(`org_name.ilike.%${q}%,contact_name.ilike.%${q}%`).limit(8),
    supabase.from("trial_prospects").select("id, first_name, last_name, birth_year, origin, via, parent_name").is("linked_ref", null).or(["first_name", "last_name", "parent_name", "origin", "via"].map((c) => `${c}.ilike.%${q}%`).join(",")).limit(6),
    supabase.from("session_programs").select("slug, name").eq("program_kind", "tournoi").ilike("name", `%${q}%`).limit(5),
    supabase.from("sponsors").select("id, company_name, contact_name, status").or(`company_name.ilike.%${q}%,contact_name.ilike.%${q}%`).limit(5)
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
  for (const r of (bookRows ?? []) as any[]) if (!club.has(r.org_key)) club.set(r.org_key, { orgKey: r.org_key, orgName: r.org_name, teams: r.contact_name ? [r.contact_name] : [] });
  return {
    players,
    coaches,
    families: [...fam.values()].slice(0, 8),
    clubs: [...club.values()].slice(0, 6),
    exercises: ((exRows ?? []) as any[]).map((x) => ({ id: x.id, title: x.title, category: x.category ?? null })),
    prospects: ((prospectRows ?? []) as any[]).map((p) => ({
      id: p.id,
      name: [p.first_name, p.last_name].filter(Boolean).join(" ") || `Nouvelle fille${p.origin ? ` de ${p.origin}` : ""}`,
      detail: [p.birth_year ? `née en ${p.birth_year}` : null, p.via ? `par ${p.via}` : null, p.parent_name].filter(Boolean).join(" · ")
    })),
    tournaments: ((tournamentRows ?? []) as any[]).map((t) => ({ slug: t.slug, name: t.name })),
    sponsors: ((sponsorRows ?? []) as any[]).map((x) => ({ id: x.id, name: x.company_name, status: x.status ?? null }))
  };
}

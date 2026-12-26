import { birthYearOf, categoryYears } from "@/lib/birth-years";
import { CLUB_ID } from "@/lib/club";
import { clubName, CLUBS, NO_CLUB, readWeeks, sameGirl, type ClubGirl, type TeamWeek } from "@/lib/player-clubs";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Club de chaque inscrite (`players.home_club`) et soirs des équipes de club (`app_settings` « horaires_clubs »). */

const KEY = "horaires_clubs";
const KNOWN = new Set<string>([...CLUBS, NO_CLUB]);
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

/** Toutes les filles qui ont touché à l'académie (JP, 26 déc. 2026) : les inscrites, puis les anciennes, les essais, les formulaires
 *  jamais payés et les filles à suivre, une seule fois chacune. Jamais un garçon. Club et niveau : seulement ce que la famille a écrit. */
export async function getEveryGirl(seasonId: string | null): Promise<(ClubGirl & { emails: string[] })[]> {
  const { getClientBook } = await import("@/lib/client-book-repo");
  const [enrolled, book, regs, leads, players, loose] = await Promise.all([
    seasonId ? getClubGirls(seasonId) : [],
    getClientBook(),
    rows(db().from("registrations").select("player_id, player_first_name, player_last_name, parent_email, category_id, player_level, season_id, status").neq("season_id", "demo").limit(5000)),
    rows(db().from("leads").select("email, goal, player_age").limit(5000)),
    rows(db().from("players").select("first_name, last_name, home_club").not("home_club", "is", null).limit(5000)),
    // Filles à suivre sans courriel de parent : le carnet, rangé par courriel, ne peut pas les porter.
    rows(db().from("trial_prospects").select("id, first_name, last_name, birth_year, origin, status").is("parent_email", null).limit(2000))
  ]);
  const low = (s: unknown) => String(s ?? "").trim().toLowerCase();
  const out: (ClubGirl & { emails: string[] })[] = enrolled.map((g) => ({ ...g, emails: [...new Set(regs.filter((r) => r.player_id === g.playerId && r.season_id === seasonId).map((r) => low(r.parent_email)))] }));
  // Ce que la famille a écrit dans ses formulaires : club, niveau, catégorie de deux ans.
  const facts = [
    ...leads.map((l) => ({ email: low(l.email), name: String(l.goal ?? "").match(/Joueuse:\s*([^·]+)/)?.[1]?.trim() ?? "", club: String(l.goal ?? "").match(/Club:\s*([^·]+)/)?.[1]?.trim() ?? "", level: "", age: String(l.player_age ?? "") })),
    ...regs.map((r) => ({ email: low(r.parent_email), name: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim(), club: "", level: String(r.player_level ?? ""), age: String(r.category_id ?? "") }))
  ].filter((f) => f.name);
  const kids = book.flatMap((f) => f.children.filter((c) => c.gender === "fille").map((c) => ({ ...c, email: f.email, city: f.city })));
  for (const k of kids) {
    const me = { name: k.name, email: k.email };
    const known = out.find((g) => [...g.emails, undefined].some((email) => sameGirl({ name: g.name, email }, me)));
    if (known) {
      if (!known.emails.includes(k.email)) known.emails.push(k.email);
      known.city ??= k.city || null;
      known.year ??= known.link ? k.year : null;
      continue;
    }
    const mine = facts.filter((f) => sameGirl(f, me));
    const span = mine.map((f) => categoryYears(f.age)).find((y) => y.length) ?? [];
    const club = players.find((p) => sameGirl({ name: `${p.first_name} ${p.last_name}` }, { name: k.name }))?.home_club ?? mine.map((f) => clubName(f.club)).find((c) => c && KNOWN.has(c)) ?? null;
    out.push({
      playerId: `carnet:${k.key}`,
      name: k.name,
      // Catégorie de deux ans (« 2014-2013 ») : l'année reste inconnue, le groupe d'âge non.
      year: span.length > 1 ? null : birthYearOf(String(k.year ?? ""), new Date().getFullYear()),
      groups: span.length > 1 ? [span.join("-")] : [],
      city: k.city || null,
      club,
      link: k.status === "inscrite" ? "ancienne" : k.status,
      p1: mine.some((f) => /\bP ?1\b/i.test(`${f.club} ${f.level}`)),
      emails: [k.email]
    });
  }
  for (const p of loose.filter((x) => !["inscrite", "pas-interessee"].includes(x.status))) {
    const club = clubName(p.origin);
    const known = club && KNOWN.has(club) ? club : null;
    const name = `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || `Nom à noter${p.birth_year ? `, ${p.birth_year}` : ""}`;
    if ((p.first_name || p.last_name) && out.some((g) => sameGirl({ name: g.name }, { name }))) continue;
    out.push({ playerId: `prospect:${p.id}`, name, year: birthYearOf(String(p.birth_year ?? ""), new Date().getFullYear()), groups: [], city: null, club: known, link: "contact", p1: false, emails: [] });
  }
  return out;
}

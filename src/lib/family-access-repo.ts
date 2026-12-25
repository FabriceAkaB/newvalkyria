/** Qui est vraiment dans quelle équipe (MonClubSportif) et ce que chaque famille voit. Règles pures : family-access.ts.
 *  Le robot recopie chaque équipe dans `mcs_team_members` toutes les 3 heures (cron `mcs-robot`) ; une lecture ratée
 *  ou vide garde la précédente, jamais d'effacement sur une panne. */

import { CLUB_ID } from "@/lib/club";
import { eventIdOf, type GirlAccess, type GirlMembership } from "@/lib/family-access";
import { loadTeamTargets, openRobotSession } from "@/lib/mcs-robot-runner";
import { personKey, sameMemberName, teamsFor, yearsOf, type TeamTarget } from "@/lib/mcs-rules";
import { getChildrenForParent, getVerifiedParentEmail } from "@/lib/parent-repo";
import { getSecondParents } from "@/lib/second-parent";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

const low = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** « Vendredi Solo » est l'horaire personnel de JP (séances une à une) : on n'y est pas « dans une équipe ». */
export const isPersonalTeam = (t: Pick<TeamTarget, "kind" | "program_ids" | "session_program_slugs">) => t.kind === "programme" && !(t.session_program_slugs ?? []).length && !(t.program_ids ?? []).length;

export interface SeasonPlayer {
  key: string;
  firstName: string;
  lastName: string;
  emails: string[];
  parentName: string | null;
  playerIds: string[];
  registrationIds: string[];
  /** Équipes d'après le programme payé (ce que le site montrait avant le 30 nov. 2026). */
  siteTeams: TeamTarget[];
  trialOnly: boolean;
}

/** Toutes les joueuses et tous les joueurs inscrits et payés de la saison. Une inscription d'essai ne compte que si
 *  aucune inscription payée ne porte ce nom et qu'une seule famille l'utilise (taper le nom d'une autre fille dans un
 *  essai gratuit ne donne accès à rien). */
export async function loadSeasonPlayers(teams?: TeamTarget[]): Promise<SeasonPlayer[]> {
  const list = teams ?? (await loadTeamTargets());
  const { data: season } = await db().from("seasons").select("id").eq("is_active", true).maybeSingle();
  const [second, { data: regs }, { data: sessions }, { data: cats }] = await Promise.all([
    getSecondParents().catch(() => ({}) as Record<string, string[]>),
    db().from("registrations").select("id, season_id, player_id, player_first_name, player_last_name, parent_email, parent_name, program_id, time_slot_template_id, category_id, is_trial").eq("status", "paid").eq("season_id", season?.id ?? "automne-hiver-2026"),
    db().from("session_program_registrations").select("id, player_first_name, player_last_name, parent_email, parent_name, program_slug").eq("status", "paid"),
    db().from("birth_categories").select("id, season_id, label")
  ]);
  const catLabel = new Map(((cats ?? []) as any[]).map((c) => [`${c.season_id}|${c.id}`, c.label as string]));
  const rows = [
    ...((regs ?? []) as any[]).map((r) => ({ ...r, trial: !!r.is_trial, targets: r.is_trial ? [] : teamsFor({ slotId: r.time_slot_template_id, programId: r.program_id, years: yearsOf(catLabel.get(`${r.season_id}|${r.category_id}`) ?? r.category_id) }, list) })),
    ...((sessions ?? []) as any[]).map((r) => ({ ...r, player_id: null, trial: false, targets: teamsFor({ sessionProgramSlug: r.program_slug }, list) }))
  ].map((r) => ({ ...r, key: personKey(r.player_first_name, r.player_last_name) }));
  const out = new Map<string, SeasonPlayer>();
  const add = (r: any) => {
    if (!r.key) return;
    const p: SeasonPlayer = out.get(r.key) ?? { key: r.key, firstName: String(r.player_first_name ?? "").trim(), lastName: String(r.player_last_name ?? "").trim(), emails: [], parentName: r.parent_name ?? null, playerIds: [], registrationIds: [], siteTeams: [], trialOnly: r.trial };
    if (r.parent_email && !p.emails.includes(low(r.parent_email))) p.emails.push(low(r.parent_email));
    if (r.player_id && !p.playerIds.includes(r.player_id)) p.playerIds.push(r.player_id);
    p.registrationIds.push(r.id);
    for (const [email, ids] of Object.entries(second)) if (ids.includes(r.id) && !p.emails.includes(email)) p.emails.push(email);
    for (const t of r.targets as TeamTarget[]) if (!p.siteTeams.some((x) => x.id === t.id)) p.siteTeams.push(t);
    out.set(r.key, p);
  };
  for (const r of rows.filter((x) => !x.trial)) add(r);
  for (const r of rows.filter((x) => x.trial)) {
    const same = rows.filter((x) => x.key === r.key);
    if (same.some((x) => !x.trial) || new Set(same.map((x) => low(x.parent_email))).size > 1) continue;
    add(r);
  }
  return [...out.values()];
}

/* ── Lecture de MonClubSportif ─────────────────────────────────────────────── */

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Recopie les équipes pas relues depuis `staleHours` (au plus `max` par passage, la plus ancienne d'abord). */
export async function refreshTeamMembers(opts: { staleHours?: number; max?: number; deadline?: number; teamIds?: string[] } = {}): Promise<{ read: string[]; errors: string[]; skipped?: string }> {
  const out = { read: [] as string[], errors: [] as string[] };
  const teams = (await loadTeamTargets()).filter((t) => t.mcs_team_id && t.mcs_season_id);
  const { data: state } = await db().from("mcs_teams").select("id, members_read_at").eq("club_id", CLUB_ID);
  const readAt = new Map(((state ?? []) as any[]).map((r) => [r.id, r.members_read_at ? Date.parse(r.members_read_at) : 0]));
  const limit = Date.now() - (opts.staleHours ?? 3) * 3_600_000;
  const due = teams.filter((t) => (opts.teamIds ? opts.teamIds.includes(t.id) : (readAt.get(t.id) ?? 0) < limit)).sort((a, b) => (readAt.get(a.id) ?? 0) - (readAt.get(b.id) ?? 0)).slice(0, opts.max ?? 6);
  if (!due.length) return out;
  const session = await openRobotSession();
  if (!session) return { ...out, skipped: "Compte robot pas encore enregistré." };
  const players = await loadSeasonPlayers(teams);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  for (const t of due) {
    if (opts.deadline && Date.now() > opts.deadline) break;
    try {
      const all = await session.rosterSections(t.mcs_team_id!, t.mcs_season_id!);
      const roster = all.filter((m) => m.section !== "autre");
      // Personne de lu, ou seulement du personnel alors qu'on connaissait des joueuses : page illisible, on garde l'ancienne.
      const { count } = await db().from("mcs_team_members").select("member_id", { count: "exact", head: true }).eq("team_id", t.id);
      if (!all.length || (!roster.length && (count ?? 0) > 0)) throw new Error("liste de l'équipe illisible");
      const grid = await session.presencesBetween(t.mcs_team_id!, t.mcs_season_id!, addDays(today, -120), addDays(today, 200));
      const now = new Date().toISOString();
      const rows = roster.map((m) => {
        const exact = players.find((p) => p.key === personKey(m.name, ""));
        const near = exact ? [exact] : players.filter((p) => sameMemberName(m.name, p.firstName, p.lastName));
        return {
          club_id: CLUB_ID,
          team_id: t.id,
          member_id: m.id,
          mcs_name: m.name,
          player_key: near.length === 1 ? near[0].key : personKey(m.name, ""),
          section: m.section,
          event_ids: Object.keys(grid.rows.find((r) => r.memberId === m.id)?.states ?? {}).map(Number),
          read_at: now
        };
      });
      if (rows.length) {
        const { error } = await db().from("mcs_team_members").upsert(rows, { onConflict: "team_id,member_id" });
        if (error) throw new Error(error.message);
      }
      // Retirée de l'équipe dans MonClubSportif : retirée ici aussi (la lecture ci-dessus a réussi).
      const { error: gone } = await db().from("mcs_team_members").delete().eq("team_id", t.id).lt("read_at", now);
      if (gone) throw new Error(gone.message);
      const { error: e2 } = await db().from("mcs_teams").update({ known_event_ids: grid.events.map((e) => e.id), members_read_at: now }).eq("id", t.id);
      if (e2) throw new Error(e2.message);
      out.read.push(t.name);
    } catch (e) {
      out.errors.push(`${t.name} : ${e instanceof Error ? e.message : "erreur"}`);
    }
  }
  return out;
}

/* ── Ce que voit une famille ───────────────────────────────────────────────── */

export interface AccessBase {
  players: SeasonPlayer[];
  girls: Map<string, GirlAccess>;
  known: Set<number>;
  teams: TeamTarget[];
  /** La lecture la plus ancienne d'une équipe (pour l'admin). */
  oldestRead: string | null;
  /** Les événements MonClubSportif de chaque match du site (activité → événements ; un par équipe pour un match à
   *  l'interne), et de chaque événement vers tous ceux de son match. */
  matchEvents?: MatchEventIndex;
}

export interface MatchEventIndex {
  byActivity: Map<string, number[]>;
  byEvent: Map<number, number[]>;
}

/** Tous les événements du match d'une activité ou d'un événement (vide si inconnu). */
export function matchEventIdsOf(index: MatchEventIndex | undefined, activityId: string | null | undefined, eventId?: number | null): number[] {
  if (!index) return [];
  const out = new Set<number>([...(activityId ? index.byActivity.get(activityId) ?? [] : []), ...(eventId ? index.byEvent.get(eventId) ?? [] : [])]);
  return [...out];
}

async function loadMatchEventIndex(): Promise<MatchEventIndex> {
  const { data, error } = await db().from("coach_activities").select("id, mcs_event_ids").in("activity_type", ["Match", "Tournoi"]).not("mcs_event_ids", "is", null).limit(2000);
  const byActivity = new Map<string, number[]>();
  const byEvent = new Map<number, number[]>();
  if (error) return { byActivity, byEvent };
  for (const a of (data ?? []) as any[]) {
    const ids = ((a.mcs_event_ids ?? []) as unknown[]).map(Number).filter((n) => Number.isFinite(n) && n > 0);
    if (!ids.length) continue;
    byActivity.set(String(a.id), ids);
    for (const id of ids) byEvent.set(id, [...new Set([...(byEvent.get(id) ?? []), ...ids])]);
  }
  return { byActivity, byEvent };
}

export async function loadAccessBase(): Promise<AccessBase> {
  const teams = await loadTeamTargets();
  const [players, { data: members, error }, { data: state }, matchEvents] = await Promise.all([
    loadSeasonPlayers(teams),
    db().from("mcs_team_members").select("team_id, mcs_name, player_key, section, event_ids").eq("club_id", CLUB_ID).limit(2000),
    db().from("mcs_teams").select("id, known_event_ids, members_read_at").eq("club_id", CLUB_ID),
    loadMatchEventIndex().catch(() => undefined)
  ]);
  if (error) throw new Error(error.message);
  const team = new Map(teams.map((t) => [t.id, t]));
  const byKey = new Map<string, GirlMembership[]>();
  for (const m of (members ?? []) as any[]) {
    const t = team.get(m.team_id);
    if (!t || isPersonalTeam(t)) continue;
    byKey.set(m.player_key, [...(byKey.get(m.player_key) ?? []), { teamId: t.id, teamName: t.name, kind: t.kind, section: m.section, eventIds: (m.event_ids ?? []).map(Number), mcsName: m.mcs_name }]);
  }
  const girls = new Map(players.map((p) => [p.key, { key: p.key, firstName: p.firstName, lastName: p.lastName, memberships: byKey.get(p.key) ?? [] } as GirlAccess]));
  const reads = ((state ?? []) as any[]).filter((s) => team.get(s.id)?.mcs_team_id && s.members_read_at).map((s) => String(s.members_read_at)).sort();
  return { players, girls, teams, known: new Set(((state ?? []) as any[]).flatMap((s) => (s.known_event_ids ?? []).map(Number))), oldestRead: reads[0] ?? null, matchEvents };
}

/** Les filles d'un compte parent : le courriel doit être confirmé ; par le courriel de l'inscription, ou par le profil
 *  relié (jamais par le nom tapé dans le profil : il se modifie). */
export async function girlsOfParent(userId: string, base?: AccessBase): Promise<GirlAccess[]> {
  const email = low(await getVerifiedParentEmail(userId));
  if (!email) return [];
  const [b, children] = await Promise.all([base ?? loadAccessBase(), getChildrenForParent(userId)]);
  const linked = new Set(children.map((c) => c.player_id).filter(Boolean));
  return b.players.filter((p) => p.emails.includes(email) || p.playerIds.some((id) => linked.has(id))).map((p) => b.girls.get(p.key)!);
}

export interface MatchEventRow {
  teamId: string;
  eventId: number | null;
  date: string;
  start: string | null;
  title: string;
  location: string | null;
  opponent: string | null;
}

/** Les matchs et tournois des équipes données dans MonClubSportif (annulés retirés). */
export async function loadMatchEvents(teamIds: string[], from: string, to: string): Promise<MatchEventRow[]> {
  if (!teamIds.length) return [];
  const { data } = await db().from("mcs_events").select("team_id, key, event_date, start_time, title, location, opponent, type").in("team_id", teamIds).in("type", ["Match", "Tournoi"]).gte("event_date", from).lte("event_date", to).order("event_date").order("start_time");
  return ((data ?? []) as any[])
    .filter((e) => !/annul/i.test(`${e.title ?? ""} ${e.opponent ?? ""}`))
    .map((e) => ({ teamId: e.team_id, eventId: eventIdOf(e.key), date: String(e.event_date).slice(0, 10), start: e.start_time ? String(e.start_time).slice(0, 5) : null, title: String(e.title ?? "Match"), location: e.location ?? null, opponent: e.opponent && !/déterminer/i.test(e.opponent) ? e.opponent : null }));
}

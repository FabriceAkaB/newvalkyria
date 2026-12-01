/** Suivi des espaces familles par l'admin (JP, 30 nov. 2026) : ce que chaque famille voit vraiment, et pourquoi.
 *  Mêmes fonctions que l'espace famille (family-access-repo.ts, match-videos.ts, family-schedule.ts) : jamais un calcul à part. */

import { accessReason, matchTeams, teamMismatch, type AccessReason, type GirlAccess } from "@/lib/family-access";
import { loadAccessBase, loadMatchEvents, type AccessBase, type MatchEventRow, type SeasonPlayer } from "@/lib/family-access-repo";
import { getFamilySchedule, type GirlSchedule } from "@/lib/family-schedule";
import { listMatchVideos, matchesForGirls, videoReason, type MatchVideo } from "@/lib/match-videos";
import { isUnknownOpponent } from "@/lib/match-faces-core";
import { MCS_BASE } from "@/lib/mcs-site-map";
import { listFamilyAccounts } from "@/lib/portal-preview";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

export interface FamilyAccountState {
  userId: string;
  email: string;
  verified: boolean;
  lastSignIn: string | null;
}

export interface AccessRow {
  key: string;
  firstName: string;
  lastName: string;
  parentName: string | null;
  teams: string[];
  reserveIn: string[];
  groups: string[];
  upcoming: number;
  videos: number;
  accounts: FamilyAccountState[];
  alert: string | null;
}

async function accountsByEmail(): Promise<{ list: FamilyAccountState[]; links: Map<string, Set<string>> }> {
  const [accounts, { data: checks }, { data: children }] = await Promise.all([
    listFamilyAccounts().catch(() => []),
    db().from("parent_email_checks").select("user_id, email, verified_at").not("verified_at", "is", null),
    db().from("children").select("parent_user_id, player_id").not("player_id", "is", null)
  ]);
  const ok = new Set(((checks ?? []) as any[]).map((c) => `${c.user_id}|${String(c.email).toLowerCase()}`));
  const links = new Map<string, Set<string>>();
  for (const c of (children ?? []) as any[]) links.set(c.parent_user_id, (links.get(c.parent_user_id) ?? new Set()).add(c.player_id));
  return { list: accounts.map((a) => ({ userId: a.userId, email: a.email.toLowerCase(), verified: ok.has(`${a.userId}|${a.email.toLowerCase()}`), lastSignIn: a.lastSignIn })), links };
}

const accountsOf = (p: SeasonPlayer, a: Awaited<ReturnType<typeof accountsByEmail>>) => a.list.filter((x) => p.emails.includes(x.email) || p.playerIds.some((id) => a.links.get(x.userId)?.has(id)));

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const showable = (g: GirlAccess, vids: MatchVideo[], base: AccessBase) => vids.map((v) => ({ v, r: videoReason(v, [g], base) })).filter((x): x is { v: MatchVideo; r: AccessReason } => Boolean(x.r));
const comingFor = (g: GirlAccess, events: MatchEventRow[], base: AccessBase) => events.map((e) => ({ e, r: accessReason(g, { teamId: e.teamId, eventId: e.eventId, when: "a-venir" }, base.known) })).filter((x): x is { e: MatchEventRow; r: AccessReason } => Boolean(x.r));

/** À vérifier : programme payé et MonClubSportif ne disent pas la même équipe, ou aucune équipe dans MonClubSportif. */
function alertOf(p: SeasonPlayer, g: GirlAccess): string | null {
  if (!g.memberships.length && p.siteTeams.length) return "Inscrite et payée, mais dans aucune équipe de MonClubSportif : elle ne voit aucun match";
  const mismatch = teamMismatch(p.siteTeams.filter((t) => t.kind === "match").map((t) => t.name), matchTeams(g));
  return mismatch ? `${mismatch} : c'est MonClubSportif qui compte` : null;
}

export async function getAccessOverview(): Promise<{ rows: AccessRow[]; oldestRead: string | null }> {
  const today = todayIso();
  const [base, vids, accounts] = await Promise.all([loadAccessBase(), listMatchVideos(), accountsByEmail()]);
  const events = (await loadMatchEvents(base.teams.map((t) => t.id), today, shift(today, 62))).filter((e) => !isUnknownOpponent(e.opponent));
  const rows = base.players.map((p) => {
    const g = base.girls.get(p.key)!;
    return {
      key: p.key,
      firstName: p.firstName,
      lastName: p.lastName,
      parentName: p.parentName,
      teams: matchTeams(g),
      reserveIn: g.memberships.filter((m) => m.kind === "match" && m.section === "remplacante").map((m) => m.teamName),
      groups: g.memberships.filter((m) => m.kind !== "match" && m.section === "joueuse").map((m) => m.teamName),
      upcoming: comingFor(g, events, base).length,
      videos: showable(g, vids, base).length,
      accounts: accountsOf(p, accounts),
      alert: alertOf(p, g)
    };
  });
  return { rows: rows.sort((a, b) => Number(Boolean(b.alert)) - Number(Boolean(a.alert)) || a.firstName.localeCompare(b.firstName, "fr")), oldestRead: base.oldestRead };
}

export interface GirlAccessDetail {
  row: AccessRow;
  emails: string[];
  memberships: { teamName: string; section: "joueuse" | "remplacante"; kind: string; assigned: number; mcsUrl: string | null }[];
  played: { date: string; start: string | null; teamName: string; opponent: string | null; because: string; upcoming: boolean; filmed: boolean }[];
  videos: { date: string | null; title: string; because: string }[];
  hiddenVideos: { date: string | null; title: string }[];
  schedule: GirlSchedule | null;
  registrationId: string | null;
}

export async function getGirlAccessDetail(key: string): Promise<GirlAccessDetail | null> {
  const [base, vids, accounts] = await Promise.all([loadAccessBase(), listMatchVideos(), accountsByEmail()]);
  const p = base.players.find((x) => x.key === key);
  if (!p) return null;
  const g = base.girls.get(p.key)!;
  const team = new Map(base.teams.map((t) => [t.id, t]));
  const played = await matchesForGirls([g], base);
  const shown = showable(g, vids, base);
  const schedule = (await getFamilySchedule(p.registrationIds).catch(() => []))[0] ?? null;
  return {
    row: {
      key: p.key,
      firstName: p.firstName,
      lastName: p.lastName,
      parentName: p.parentName,
      teams: matchTeams(g),
      reserveIn: g.memberships.filter((m) => m.kind === "match" && m.section === "remplacante").map((m) => m.teamName),
      groups: g.memberships.filter((m) => m.kind !== "match" && m.section === "joueuse").map((m) => m.teamName),
      upcoming: played.filter((m) => m.upcoming).length,
      videos: shown.length,
      accounts: accountsOf(p, accounts),
      alert: alertOf(p, g)
    },
    emails: p.emails,
    memberships: g.memberships.map((m) => {
      const t = team.get(m.teamId);
      return { teamName: m.teamName, section: m.section, kind: m.kind, assigned: m.eventIds.length, mcsUrl: t?.mcs_team_id && t.mcs_season_id ? `${MCS_BASE}/team/${t.mcs_team_id}/seasons/${t.mcs_season_id}/roster` : null };
    }),
    played: played.map((m) => ({ date: m.date, start: m.start, teamName: m.teamName, opponent: m.opponent, because: m.because, upcoming: m.upcoming, filmed: m.videos.length > 0 })),
    videos: shown.map(({ v, r }) => ({ date: v.match_date, title: v.title, because: r.text })),
    hiddenVideos: vids.filter((v) => v.kind === "match" && v.published && v.status === "pret" && !shown.some((s) => s.v.id === v.id)).map((v) => ({ date: v.match_date, title: v.title })),
    schedule,
    registrationId: p.registrationIds[0] ?? null
  };
}

import { getBulletinPresence } from "@/lib/bulletin-presence-read";
import { applyAdjustments, parseStartingPortraits, STARTING_PORTRAITS_KEY, withStartingPortrait, hasNoBulletin, NO_BULLETIN_READINESS, BULLETIN_ADJUSTMENTS_KEY, bulletinKey, isInterTeamMatch, bulletinReadiness, checkFamilyComment, isLateJoiner, parseAdjustments, currentPeriod, familyPeriod, isReleased, periodRange, profileDomains, seasonDates, summarize, type BulletinPeriod, type BulletinSummary, type PeriodRange, type ProfileDomain } from "@/lib/bulletin-report";
import { getPlayerAttendanceHistory, getPlayerEvaluations, getPlayerObjectives } from "@/lib/coach-portal-repo";
import type { BulletinMatch } from "@/lib/match-game";
import { getPlayerMatches } from "@/lib/match-game-repo";
import { getAddedBulletins, isBulletinHeld } from "@/lib/bulletin-gate-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Les données d'un bulletin de progression (mi-saison ou fin de saison) pour une inscription. Règles : bulletin-report.ts. */

function db() {
  return getSupabaseAdminClient() as any;
}

export interface BulletinReportData {
  registrationId: string;
  player: { firstName: string; lastName: string; dob: string | null; category: string | null; group: string | null; advanced: boolean; photoUrl: string | null };
  seasonLabel: string;
  range: PeriodRange;
  summary: BulletinSummary;
  objectives: string[];
  /** Notes écrites des éducateurs : seulement pour l'équipe (jamais pour les parents). */
  notes: { date: string; coach: string; text: string }[];
  /** Le mot des éducateurs pour la famille (un par éducateur et par bulletin). */
  familyComments: { coachId: string | null; author: string; text: string; date: string }[];
  /** Remis à la famille (sinon montré flou avec « Bientôt disponible »). */
  released: boolean;
  /** Au moins 4 pratiques évaluées sur la période (sinon le bulletin n'est pas produit ni remis). */
  readiness: { ready: boolean; count: number; min: number; message: string | null; late?: boolean; none?: boolean };
  /** Les matchs de la période (JP, 29 nov. 2026) : temps de jeu, postes, note et mots des éducateurs pendant le match.
   *  Pour les parents, le commentaire interne des éducateurs est retiré. */
  matches: BulletinMatch[];
  /** Pour qui le bulletin a été préparé : la famille voit en plus le sondage court (P4.8.11). */
  audience: "equipe" | "parent";
  /** Où en est-elle : technique, compréhension du jeu, physique, mental (JP, 15 déc. 2026). */
  profile: ProfileDomain[];
  /** Fin de saison : note générale du bulletin de mi-saison. */
  startGlobal?: number | null;
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

export async function getBulletinReport(registrationId: string, opts: { period?: BulletinPeriod | null; audience: "equipe" | "parent"; /** Compte de test : voit le bulletin avant sa date de remise (bulletin-gate.ts). */ earlyAccess?: boolean }): Promise<BulletinReportData | null> {
  const { data: reg } = await db()
    .from("registrations")
    .select("id, season_id, player_first_name, player_last_name, player_dob, category_id, advanced_group, player_id, time_slot_template_id, created_at, program_id")
    .eq("id", registrationId)
    .maybeSingle();
  if (!reg) return null;
  const [attendance, evaluations, objectives, { data: slot }, { data: player }, { data: caps }] = await Promise.all([
    getPlayerAttendanceHistory(registrationId),
    getPlayerEvaluations(registrationId),
    getPlayerObjectives(registrationId),
    reg.time_slot_template_id ? db().from("time_slot_templates").select("day, start_time").eq("id", reg.time_slot_template_id).maybeSingle() : Promise.resolve({ data: null }),
    reg.player_id ? db().from("players").select("photo_url").eq("id", reg.player_id).maybeSingle() : Promise.resolve({ data: null }),
    db().from("practice_teams").select("leadership, activity:coach_activities(activity_date)").eq("captain_registration_id", registrationId)
  ]);
  const { data: comments } = await db()
    .from("bulletin_comments")
    .select("coach_id, author, body, updated_at, period")
    .eq("registration_id", registrationId)
    .order("updated_at");
  // Famille : jamais le bulletin de fin de saison avant la fin de la saison, même par l'adresse (JP, 15 déc. 2026).
  const period = opts.audience === "parent" ? familyPeriod(reg.season_id, today()) === "fin-saison" ? opts.period ?? "fin-saison" : "mi-saison" : opts.period ?? currentPeriod(reg.season_id, today());
  const range = periodRange(reg.season_id, period, today());
  const dates = seasonDates(reg.season_id);
  const day = (v: unknown) => String(v ?? "").slice(0, 10);
  const rawSummary = summarize({
    evaluations: evaluations.map((e: any) => ({ date: day(e.activity?.activity_date), activityId: e.activity_id ?? null, coachId: e.coach_id ?? null, ratings: e.ratings ?? {} })),
    attendance: attendance.map((a: any) => ({ date: day(a.activity?.activity_date), status: a.status, practice_rating: a.practice_rating, fatigue: a.fatigue, learning: a.learning, understanding: a.understanding, confidence: a.confidence })),
    captaincies: ((caps ?? []) as any[]).map((c) => ({ date: day(c.activity?.activity_date), leadership: c.leadership })),
    from: range.from,
    to: range.to,
    mid: period === "fin-saison" ? dates.mid : null
  });
  const { data: adjRow } = await db().from("app_settings").select("value").eq("club_id", "new-valkyria").eq("key", BULLETIN_ADJUSTMENTS_KEY).maybeSingle();
  const adjusted = applyAdjustments(rawSummary, parseAdjustments(adjRow?.value)[`${registrationId}:${period}`]);
  // Présence exacte : toutes les pratiques de la période dans MonClubSportif (JP, 15 déc. 2026), sinon celle du site.
  const mcsPresence = await getBulletinPresence(registrationId, period).catch(() => null);
  const summary = mcsPresence ? { ...adjusted, attendance: { present: mcsPresence.present, total: mcsPresence.total, rate: Math.round((mcsPresence.present / mcsPresence.total) * 100) } } : adjusted;
  const inRange = (d: string) => d >= range.from && d <= range.to;
  // Un match entre nos équipes (« New Valkyria 2015 INT ») n'entre jamais dans le bulletin, ni sa fiche ni ses notes
  // (JP, 15 déc. 2026 : « je ne veux pas que tu affiches le match contre les petites »).
  const allMatches = await getPlayerMatches(registrationId, range.from, range.to).catch(() => []);
  const interTeam = new Set(allMatches.filter((m) => isInterTeamMatch(m.opponent)).map((m) => m.activityId));
  const matches = allMatches
    .filter((m) => !interTeam.has(m.activityId))
    .map((m) => (opts.audience === "parent" ? { ...m, coaches: m.coaches.map((c) => ({ ...c, comment: null })) } : m));
  const [{ data: matchEvals }, { data: themeRows }] = await Promise.all([
    db().from("match_player_evaluations").select("activity_id, criteria, activity:coach_activities(activity_date)").eq("registration_id", registrationId),
    db().from("activity_player_attendance").select("theme_correct, activity:coach_activities(activity_date)").eq("registration_id", registrationId).not("theme_correct", "is", null)
  ]);
  const themeIn = ((themeRows ?? []) as any[]).filter((r) => inRange(day(r.activity?.activity_date)));
  const profile = profileDomains({
    summary,
    matches: ((matchEvals ?? []) as any[])
      .map((m) => ({ date: day(m.activity?.activity_date), criteria: (m.criteria ?? {}) as Record<string, number> }))
      .filter((m, i) => inRange(m.date) && !interTeam.has((matchEvals as any[])[i].activity_id)),
    theme: { asked: themeIn.length, correct: themeIn.filter((r) => r.theme_correct === true).length },
    // Jamais le nombre de réponses ou d'évaluations dans le bulletin, pour personne (JP, 15 déc. 2026).
    hideCounts: true
  });
  // Son arrivée = le jour de son inscription (arrivée tardive, JP 15 déc. 2026). Les présences du site ne commencent
  // que le 2 nov. 2026 : elles ne disent pas quand une fille a commencé.
  const late = period === "mi-saison" && isLateJoiner(reg.created_at ? day(reg.created_at) : null, range.to);
  const added = (await getAddedBulletins().catch(() => new Set<string>())).has(bulletinKey(registrationId, period));
  const readiness = hasNoBulletin(reg.program_id) ? { ...NO_BULLETIN_READINESS } : bulletinReadiness(summary.evaluated, summary.attendance.present, late, added);
  // Bulletin retenu par JP : fermé aux familles même après sa date (les comptes de test le voient quand même).
  const held = opts.audience === "parent" && (await isBulletinHeld(registrationId, period).catch(() => false));
  // Fin de saison : la progression depuis le portrait de départ du bulletin de mi-saison (JP, 16 déc. 2026).
  let startGlobal: number | null = null;
  if (period === "fin-saison") {
    const { data: sp } = await db().from("app_settings").select("value").eq("club_id", "new-valkyria").eq("key", STARTING_PORTRAITS_KEY).maybeSingle();
    const start = parseStartingPortraits(sp?.value)[registrationId] ?? null;
    if (start) {
      const merged = withStartingPortrait({ profile, criteria: summary.criteria }, start);
      profile.splice(0, profile.length, ...merged.profile);
      summary.criteria = merged.criteria;
      startGlobal = typeof start.global === "number" ? start.global : null;
    }
  }
  const report: BulletinReportData = {
    registrationId,
    player: {
      firstName: String(reg.player_first_name ?? "").trim(),
      lastName: String(reg.player_last_name ?? "").trim(),
      dob: reg.player_dob ? day(reg.player_dob) : null,
      category: reg.category_id ?? null,
      group: slot ? `${slot.day} ${String(slot.start_time).slice(0, 5).replace(":", " h ")}` : null,
      advanced: Boolean(reg.advanced_group),
      photoUrl: player?.photo_url ?? null
    },
    seasonLabel: dates.label,
    range,
    summary,
    objectives: objectives.filter((o) => o.active).map((o) => o.objective),
    familyComments: ((comments ?? []) as any[])
      .filter((c) => c.period === period)
      .map((c) => ({ coachId: c.coach_id ?? null, author: c.author, text: c.body, date: day(c.updated_at) })),
    // Compte de test : voit le bulletin avant sa date, mais jamais sans ses 4 pratiques évaluées.
    released: (isReleased(range, opts.audience, readiness.ready) && !held) || (!!opts.earlyAccess && readiness.ready),
    readiness,
    matches,
    profile,
    startGlobal,
    audience: opts.audience,
    notes:
      opts.audience === "parent"
        ? []
        : evaluations
            .filter((e: any) => e.comment && inRange(day(e.activity?.activity_date)))
            .map((e: any) => ({ date: day(e.activity?.activity_date), coach: `${e.coach?.first_name ?? ""} ${e.coach?.last_name ?? ""}`.trim(), text: e.comment }))
  };
  return opts.audience === "parent" && !report.released ? hideUnreleased(report) : report;
}

/** Un bulletin pas encore remis (JP, 1er déc. 2026) : la famille en voit l'annonce, jamais le contenu. Avant, les notes,
 *  les mots des éducatrices et les présences partaient au navigateur derrière un flou. */
export function hideUnreleased(d: BulletinReportData): BulletinReportData {
  return {
    ...d,
    summary: summarize({ evaluations: [], attendance: [], captaincies: [], from: d.range.from, to: d.range.to, mid: null }),
    objectives: [],
    familyComments: [],
    matches: [],
    profile: [],
    notes: [],
    // L'arrivée tardive reste connue : la famille lit quand son bulletin sera prêt.
    readiness: d.readiness?.late || d.readiness?.none ? d.readiness : bulletinReadiness(0)
  };
}

/** Écrit (ou remplace) le mot d'un éducateur pour la famille, sur le bulletin d'une période. Renvoie le problème, ou null. */
export async function saveFamilyComment(input: { registrationId: string; period: BulletinPeriod; coachId: string; author: string; text: string; firstName: string }): Promise<string | null> {
  const problem = checkFamilyComment(input.text, input.firstName);
  if (problem) return problem;
  const body = input.text.trim().replace(/[ \t]+/g, " ");
  const { data: existing } = await db().from("bulletin_comments").select("id").eq("registration_id", input.registrationId).eq("period", input.period).eq("coach_id", input.coachId).maybeSingle();
  const row = { registration_id: input.registrationId, period: input.period, coach_id: input.coachId, author: input.author, body, updated_at: new Date().toISOString() };
  const { error } = existing ? await db().from("bulletin_comments").update(row).eq("id", existing.id) : await db().from("bulletin_comments").insert(row);
  if (error) throw new Error(error.message);
  return null;
}

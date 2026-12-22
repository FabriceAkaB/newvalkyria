import { logAudit } from "@/lib/audit-repo";
import { withInvest, withoutInvest } from "@/lib/ceo-invest";
import { getInvest } from "@/lib/ceo-invest-repo";
import { CLUB_ID } from "@/lib/club";
import type { LaunchInputs } from "@/lib/launch-calculator";
import { getScenario, getSeasonSettings, listScenarios, patchScenario, saveSeasonSettings, torontoToday, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { getDemandOverview } from "@/lib/return-intents-repo";
import { DEFAULT_SEASON_SETTINGS, SEASON_FILLS, seasonLabels, seasonOf, seasonTotals, type SeasonFill, type SeasonTotals } from "@/lib/season-budget";
import { DEFAULT_LAUNCH_SEASON, guessDemand, keepValidations, launchGates, launchLevers, launchMoney, normalizeLaunch, projectGaps, seasonSlug, sessionDates, switchBlocker, SECTIONS, type Gate, type GateProject, type LaunchData, type LaunchMoney, type Lever, type SectionKey } from "@/lib/season-launch";
import type { CatchUpFacts } from "@/lib/season-catch-up";
import { getCatchUpFacts } from "@/lib/season-catch-up-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lancement de la prochaine saison, côté base (règles pures : season-launch.ts). Les programmes viennent des fiches de
 *  « Lancer un projet », la demande des sondages ; ce qui est propre à la saison vit dans `season_launches`. */

const db = () => getSupabaseAdminClient() as any;

export class LaunchConflictError extends Error {}

export interface LaunchProjectView extends GateProject {
  format: LaunchInputs["format"];
  location: string;
  when: string;
  coaches: string[];
  included: boolean;
  /** Projet en développement : ses chiffres sont dans `totalsDev`, pas dans le résultat sûr. */
  developing: boolean;
  count: number;
  profitCents: number;
  paymentsPerFamily: number;
  gaps: string[];
  demandKey: string | null;
  /** Lien deviné (pas encore choisi par JP). */
  demandGuessed: boolean;
  sure: number;
  probable: number;
}

export interface LaunchView {
  season: string;
  seasons: string[];
  today: string;
  data: LaunchData;
  updatedAt: string | null;
  saved: boolean;
  fill: SeasonFill;
  totals: SeasonTotals;
  /** Les mêmes chiffres avec les projets en développement ; null = il n'y en a pas. */
  totalsDev: SeasonTotals | null;
  weeks: Record<string, number>;
  money: LaunchMoney;
  /** Ce que la dernière saison laisse à payer ; null = lecture impossible (montant manquant, jamais zéro). */
  catchUp: CatchUpFacts | null;
  byFill: { key: SeasonFill; label: string; leftCents: number; revenueCents: number; devLeftCents: number | null }[];
  projects: LaunchProjectView[];
  demandOptions: { value: string; label: string }[];
  gates: Gate[];
  levers: Lever[];
  /** Filles sûres et peut-être des sondages, une fois par lien, pour les programmes comptés. */
  surveyed: { sure: number; probable: number };
  createdAt: string | null;
  createdPrograms: { slug: string; name: string }[];
  switchedAt: string | null;
  seasonId: string | null;
  active: { id: string; label: string; endsOn: string | null } | null;
}

const DAYS = ["", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const whenOf = (i: LaunchInputs) =>
  [i.days.map((d) => DAYS[d]).join(", "), i.startTime && i.endTime ? `${i.startTime.replace(":", " h ")} à ${i.endTime.replace(":", " h ")}` : "", i.format === "camp" ? `${i.weeks} semaines` : i.sessions ? `${i.sessions} séances` : ""].filter(Boolean).join(" · ");

async function readRow(season: string) {
  const { data, error } = await db().from("season_launches").select("*").eq("club_id", CLUB_ID).eq("season_label", season).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { data: unknown; updated_at: string; season_id: string | null; created_programs: { slug: string; name: string }[]; created_season_at: string | null; switched_at: string | null } | null;
}

async function activeSeason(): Promise<LaunchView["active"]> {
  const { data } = await db().from("seasons").select("id, label, ends_on").eq("is_active", true).limit(1).maybeSingle();
  return data ? { id: String(data.id), label: String(data.label), endsOn: data.ends_on ? String(data.ends_on).slice(0, 10) : null } : null;
}

const weeksOf = (list: LaunchScenario[]) => Object.fromEntries(list.map((s) => [s.id, s.inputs.weeksPerChild]));

export async function getLaunchView(wanted?: string | null): Promise<LaunchView> {
  const today = torontoToday();
  const [scenarios, settingsMap, demand, active] = await Promise.all([listScenarios(200, today), getSeasonSettings(), getDemandOverview().catch(() => null), activeSeason()]);
  const seasons = [...new Set([DEFAULT_LAUNCH_SEASON, ...seasonLabels(scenarios).filter((s) => s !== "Sans saison"), "Hiver 2027-2028", "Été 2028"])];
  const season = wanted && seasons.includes(wanted) ? wanted : DEFAULT_LAUNCH_SEASON;
  const row = await readRow(season);
  const stored = normalizeLaunch(row?.data, season);
  // « Investir sur moi » : le montant vient toujours de sa section, jamais d'une copie.
  const data: LaunchData = { ...stored, charges: withInvest(stored.charges, await getInvest().catch((e) => (console.error("investir sur moi", e), null)), season) };
  const settings = settingsMap[season] ?? DEFAULT_SEASON_SETTINGS;
  const catchUp = await getCatchUpFacts(row?.season_id ?? seasonSlug(season), data.startsOn, today).catch((e) => {
    console.error("rattrapage de la dernière saison", e);
    return null;
  });
  const list = scenarios.filter((s) => seasonOf(s.inputs) === season);
  const weeks = weeksOf(list);
  const hasDev = list.some((s) => s.inputs.developing);
  const totalsAt = (fill: SeasonFill, dev = false) => seasonTotals(list, { ...settings, fill }, dev);
  const totals = totalsAt(settings.fill);
  const totalsDev = hasDev ? totalsAt(settings.fill, true) : null;
  const money = launchMoney(totals, data, weeks, catchUp);
  const byFill = SEASON_FILLS.map((f) => {
    const m = launchMoney(totalsAt(f.key), data, weeks, catchUp);
    return { key: f.key, label: f.label, leftCents: m.leftCents, revenueCents: m.revenueCents, devLeftCents: hasDev ? launchMoney(totalsAt(f.key, true), data, weeks, catchUp).leftCents : null };
  });

  const demandOptions = (demand?.projects ?? []).flatMap((p) => [
    { value: p.key, label: `${p.label} : toutes les réponses` },
    ...p.slots.map((s) => ({ value: `${p.key}|${s.label}`, label: `${p.label} : ${s.label}` }))
  ]);
  const count = (value: string | null) => {
    const [key, slot] = String(value ?? "").split("|");
    const p = demand?.projects.find((x) => x.key === key);
    if (!p) return { sure: 0, probable: 0 };
    if (!slot) return { sure: p.girls.sure, probable: p.girls.probable };
    const s = p.slots.find((x) => x.label === slot);
    return { sure: s?.sure.length ?? 0, probable: s?.probable.length ?? 0 };
  };

  const projects: LaunchProjectView[] = list.map((s) => {
    const l = totals.lines.find((x) => x.id === s.id)!;
    const chosen = data.demand[s.id];
    const guess = chosen === undefined ? guessDemand({ name: s.name, location: s.inputs.location, days: s.inputs.days, format: s.inputs.format }, demandOptions) : null;
    const demandKey = chosen === undefined ? guess : chosen || null;
    const base: GateProject = {
      id: s.id,
      name: s.name,
      live: l.live,
      included: l.included,
      decided: s.inputs.decision?.status === "go",
      priceCents: s.inputs.priceCents,
      capacity: s.inputs.capacity,
      hasPlace: Boolean(s.inputs.location.trim()),
      hasDates: Boolean(s.inputs.startDate && s.inputs.startTime && s.inputs.endTime && s.inputs.days.length),
      hasCoaches: s.inputs.coachLines.some((c) => c.hourlyCents > 0) || (s.inputs.coachCount > 0 && s.inputs.coachHourlyCents > 0) || s.inputs.zeroOk.includes("coaches"),
      verdict: s.verdict
    };
    return {
      ...base,
      format: s.inputs.format,
      location: s.inputs.location,
      when: whenOf(s.inputs),
      developing: s.inputs.developing,
      coaches: [...new Set(s.inputs.coachLines.map((c) => c.name.trim()).filter(Boolean))],
      count: l.count,
      profitCents: l.profitCents,
      paymentsPerFamily: s.inputs.paymentsPerFamily,
      gaps: projectGaps(base),
      demandKey,
      demandGuessed: chosen === undefined && demandKey !== null,
      ...count(demandKey)
    };
  });

  const order = SEASON_FILLS.findIndex((f) => f.key === settings.fill);
  const next = byFill[order + 1] ?? null;
  const paid = projects.filter((p) => p.included && p.format === "program" && p.priceCents > 0);
  const average = paid.length ? paid.reduce((t, p) => t + p.priceCents, 0) / paid.length : 0;
  return {
    season,
    seasons,
    today,
    data,
    updatedAt: row?.updated_at ?? null,
    saved: Boolean(row),
    fill: settings.fill,
    totals,
    totalsDev,
    weeks,
    money,
    catchUp,
    byFill,
    projects,
    demandOptions,
    gates: launchGates(projects, data, money),
    surveyed: [...new Map(projects.filter((p) => p.included && p.demandKey).map((p) => [p.demandKey!, p])).values()].reduce((s, p) => ({ sure: s.sure + p.sure, probable: s.probable + p.probable }), { sure: 0, probable: 0 }),
    levers: launchLevers(totals, data, money, next, average),
    createdAt: row?.created_season_at ?? null,
    createdPrograms: row?.created_programs ?? [],
    switchedAt: row?.switched_at ?? null,
    seasonId: row?.season_id ?? null,
    active
  };
}

/** Pour les finances : le résultat du lancement, seulement s'il a été enregistré au moins une fois. */
export async function getLaunchSummary(season = DEFAULT_LAUNCH_SEASON): Promise<Pick<LaunchView, "season" | "money" | "byFill" | "fill" | "gates"> | null> {
  const v = await getLaunchView(season);
  return v.saved ? { season: v.season, money: v.money, byFill: v.byFill, fill: v.fill, gates: v.gates } : null;
}

/** Salaire de JP et remplissage : les mêmes réglages que Plans de saison, changés depuis la page de lancement. */
export async function saveLaunchSettings(season: string, s: { jpSalaryCents?: number; fill?: SeasonFill }): Promise<void> {
  await saveSeasonSettings(season, s);
  await logAudit({ actorRole: "admin", actorLabel: "JP", action: "season_launch_settings", entityType: "season_launch", entityId: season, entityLabel: season, before: null, after: s });
}

export async function setDeveloping(id: string, on: boolean): Promise<void> {
  const s = await getScenario(id);
  if (!s) throw new Error("Ce programme n'existe plus : recharge la page.");
  await patchScenario(id, { inputs: { ...s.inputs, developing: on } });
}

export async function saveLaunch(season: string, raw: unknown, expectedUpdatedAt: string | null, by: string): Promise<string> {
  const row = await readRow(season);
  if ((row?.updated_at ?? null) !== null && expectedUpdatedAt !== null && Date.parse(row!.updated_at) !== Date.parse(expectedUpdatedAt)) throw new LaunchConflictError("Cette page a été changée ailleurs entre-temps : recharge-la pour voir la dernière version.");
  const before = normalizeLaunch(row?.data, season);
  const after = normalizeLaunch(raw, season);
  after.charges = withoutInvest(after.charges);
  after.validated = keepValidations(before, after);
  return write(season, after, by);
}

async function write(season: string, data: LaunchData, by: string, more: Record<string, unknown> = {}): Promise<string> {
  const updatedAt = new Date().toISOString();
  const { error } = await db().from("season_launches").upsert({ club_id: CLUB_ID, season_label: season, data, updated_by: by, updated_at: updatedAt, ...more }, { onConflict: "club_id,season_label" });
  if (error) throw new Error(error.message);
  return updatedAt;
}

export async function validateSection(season: string, section: SectionKey, on: boolean, by: string): Promise<void> {
  if (!SECTIONS.some((s) => s.key === section)) throw new Error("Section inconnue.");
  const view = await getLaunchView(season);
  if (on) {
    const missing = view.gates.filter((g) => g.section === section && !g.ok && !(section === "argent" && g.label.startsWith("Chaque section")));
    if (missing.length) throw new Error(`Pas encore prêt : ${missing[0].label.toLowerCase()}. ${missing[0].detail}`);
  }
  const data = { ...view.data, validated: { ...view.data.validated } };
  if (on) data.validated[section] = new Date().toISOString();
  else delete data.validated[section];
  if (!on && section !== "argent") delete data.validated.argent;
  await write(season, data, by);
}

/** « Créer la saison » : la saison (pas encore active) et chaque programme décidé, en BROUILLON, avec ses dates, son lieu et
 *  son prix. Rien n'est en vente et rien n'est envoyé : chaque page se publie ensuite dans sa fiche. */
export async function createSeason(season: string, confirm: string, by: string): Promise<{ seasonId: string; programs: { slug: string; name: string }[] }> {
  const view = await getLaunchView(season);
  if (view.createdAt) throw new Error("Cette saison est déjà créée.");
  const todo = view.gates.filter((g) => !g.ok);
  if (todo.length) throw new Error(`Il reste ${todo.length} point${todo.length > 1 ? "s" : ""} à régler : ${todo[0].label.toLowerCase()}.`);
  if (confirm.trim().toLowerCase() !== season.toLowerCase()) throw new Error(`Écris « ${season} » pour confirmer.`);
  const seasonId = seasonSlug(season);
  const { data: exists } = await db().from("seasons").select("id").eq("id", seasonId).maybeSingle();
  if (exists) throw new Error(`La saison « ${seasonId} » existe déjà dans l'admin.`);
  // Réservé avant de créer : deux clics ne créent jamais deux saisons.
  const { data: claimed } = await db().from("season_launches").update({ created_season_at: new Date().toISOString(), season_id: seasonId }).eq("club_id", CLUB_ID).eq("season_label", season).is("created_season_at", null).select("id");
  if (!claimed?.length) throw new Error("Cette saison est déjà en création.");
  const slugs: string[] = [];
  try {
    const { error } = await db().from("seasons").insert({ id: seasonId, label: `Saison ${season}`, starts_on: view.data.startsOn, ends_on: view.data.endsOn, is_active: false });
    if (error) throw new Error(error.message);
    const scenarios = (await listScenarios(200)).filter((s) => view.projects.some((p) => p.id === s.id && p.live && p.included && p.decided));
    const programs: { slug: string; name: string }[] = [];
    for (const s of scenarios) {
      const slug = `${seasonId}-${seasonSlug(s.name)}`.slice(0, 70);
      const i = s.inputs;
      const boys = /gar[cç]on/i.test(`${s.name} ${i.audience}`);
      const dates = sessionDates(i);
      const { error: e1 } = await db().from("session_programs").insert({
        slug,
        name: `${s.name} · ${season}`.slice(0, 120),
        gender: boys ? "garcons" : "filles",
        eligible_birth_years: [],
        price_cents: i.priceCents,
        max_capacity: Math.max(1, i.capacity),
        practices_count: dates.length || i.sessions,
        installment_fee_cents: i.installmentFeeCents,
        description: i.pitch || null,
        active: false,
        published: false,
        is_private: false,
        program_kind: i.format === "camp" ? "camp" : "standard",
        presentation: { intro: i.pitch, location: i.location, launchScenarioId: s.id, season }
      });
      if (e1) throw new Error(`${s.name} : ${e1.message}`);
      slugs.push(slug);
      if (dates.length) {
        const { error: e2 } = await db().from("session_program_dates").insert(dates.map((d, k) => ({ program_slug: slug, session_date: d, start_time: i.startTime, end_time: i.endTime, location: i.location, display_order: k })));
        if (e2) throw new Error(`${s.name} : ${e2.message}`);
      }
      programs.push({ slug, name: s.name });
    }
    await db().from("season_launches").update({ created_programs: programs }).eq("club_id", CLUB_ID).eq("season_label", season);
    await logAudit({ actorRole: "admin", actorLabel: by, action: "season_launch_created", entityType: "seasons", entityId: seasonId, entityLabel: season, after: { programs } }).catch(() => null);
    return { seasonId, programs };
  } catch (e) {
    // Tout ou rien : ce qui vient d'être créé ici est défait.
    if (slugs.length) {
      await db().from("session_program_dates").delete().in("program_slug", slugs);
      await db().from("session_programs").delete().in("slug", slugs);
    }
    await db().from("seasons").delete().eq("id", seasonId);
    await db().from("season_launches").update({ created_season_at: null, season_id: null }).eq("club_id", CLUB_ID).eq("season_label", season);
    throw e;
  }
}

/** « Basculer » : la nouvelle saison devient celle de tout l'admin, l'ancienne passe aux archives (toujours consultable). */
export async function switchSeason(season: string, confirm: string, by: string): Promise<void> {
  const v = await getLaunchView(season);
  const why = switchBlocker(v);
  if (why) throw new Error(why);
  if (confirm.trim().toLowerCase() !== season.toLowerCase()) throw new Error(`Écris « ${season} » pour confirmer.`);
  const { error } = await db().from("seasons").update({ is_active: true }).eq("id", v.seasonId);
  if (error) throw new Error(error.message);
  const { error: e2 } = await db().from("seasons").update({ is_active: false }).eq("id", v.active!.id);
  if (e2) {
    await db().from("seasons").update({ is_active: false }).eq("id", v.seasonId);
    throw new Error(e2.message);
  }
  await db().from("season_launches").update({ switched_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("season_label", season);
  await logAudit({ actorRole: "admin", actorLabel: by, action: "season_switched", entityType: "seasons", entityId: v.seasonId!, entityLabel: season, before: { active: v.active!.id }, after: { active: v.seasonId } }).catch(() => null);
}

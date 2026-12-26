import { logAudit } from "@/lib/audit-repo";
import { withInvest, withoutInvest } from "@/lib/ceo-invest";
import { getInvest } from "@/lib/ceo-invest-repo";
import { CLUB_ID } from "@/lib/club";
import type { LaunchInputs } from "@/lib/launch-calculator";
import { getScenario, getSeasonSettings, listScenarios, patchScenario, saveSeasonSettings, torontoToday, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { getDemandOverview } from "@/lib/return-intents-repo";
import { DEFAULT_SEASON_SETTINGS, SEASON_FILLS, seasonLabels, seasonOf, seasonTotals, type SeasonFill, type SeasonTotals } from "@/lib/season-budget";
import { ADVANCED, demandOptions as optionsOf, guessDemand, NO_SEATS, seatsFor, surveyedFor, type Seats } from "@/lib/program-demand";
import { getSeatSource } from "@/lib/program-demand-repo";
import { DEFAULT_LAUNCH_SEASON, keepValidations, launchGates, launchLevers, launchMoney, normalizeLaunch, projectGaps, seasonSlug, sessionDates, switchBlocker, SECTIONS, type Gate, type GateProject, type LaunchData, type LaunchMoney, type Lever, type SectionKey } from "@/lib/season-launch";
import { startOfPeriod, type SeasonPeriod } from "@/lib/launch-cash";
import { nextMoney, salaryView } from "@/lib/launch-pilot";
import { withAttentions, withoutAttentions } from "@/lib/attentions";
import { getAttentionBudget } from "@/lib/attentions-repo";
import type { ChannelFact } from "@/lib/launch-channels";
import { getExperiences } from "@/lib/customer-journey-repo";
import { BASE_KEY, cityIn, provenOf } from "@/lib/project-credibility";
import { pairOf, seasonExperience, type AudienceExperience } from "@/lib/launch-experience";
import { splitPay } from "@/lib/season-cash";
import { payTruth, type PayTruth } from "@/lib/launch-budget";
import { getLaunchClients, type LaunchClients } from "@/lib/launch-clients-repo";
import { girlKey } from "@/lib/return-intents";
import { voiceProgress } from "@/lib/parent-irritants";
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
  /** Déjà fait chez nous : dit par JP, sinon deviné. */
  proven: boolean;
  /** Programme de base, dit par JP : il ouvre. */
  base: boolean;
  /** Projet en développement : ses chiffres sont dans `totalsDev`, pas dans le résultat sûr. */
  developing: boolean;
  /** Assez de chiffres pour une marge ; `provisional` = il manque encore un coût. */
  ready: boolean;
  provisional: boolean;
  count: number;
  profitCents: number;
  paymentsPerFamily: number;
  gaps: string[];
  sessions: number;
  /** Dates que donnent les jours cochés, congés enlevés ; null = jours pas choisis. */
  dated: number | null;
  startDate: string | null;
  endDate: string | null;
  /** Éducateurs payés en même temps à une séance, et enfants par éducateur quand c'est plein. */
  staff: number;
  perCoach: number | null;
  pay: { name: string; hours: number; hourlyCents: number; cents: number }[];
  coachCents: number;
  field: { hours: number; hourlyCents: number; cents: number; contract: boolean };
  demandKey: string | null;
  /** Lien deviné (pas encore choisi par JP). */
  demandGuessed: boolean;
  sure: number;
  probable: number;
  /** Les filles derrière ces chiffres (prénom et initiale). */
  seats: Seats;
}

/** Une saison en quelques chiffres, pour la montrer à côté de l'autre. */
export interface SeasonCard {
  season: string;
  /** Rien n'a encore été chiffré. */
  empty: boolean;
  revenueCents: number;
  costCents: number;
  /** Dettes de la saison d'avant, comptées ici. */
  debtCents: number;
  payCents: number;
  wantCents: number;
  leftCents: number;
  signups: number;
  places: number;
  programs: number;
  ready: number;
  gates: number;
}
const asSeasonCard = (v: LaunchView): SeasonCard => {
  const { payCents, leftCents } = splitPay(v.money.leftCents, v.money.jpSalaryCents);
  const places = v.totals.lines.filter((l) => l.included).reduce((s, l) => s + l.capacity, 0);
  return { season: v.season, empty: !v.totals.included, revenueCents: v.money.revenueCents, costCents: v.money.costCents + v.money.taxOutCents, debtCents: v.money.catchUp.totalCents, payCents, wantCents: v.money.jpSalaryCents, leftCents, signups: v.totals.signups, places, programs: v.totals.included, ready: v.gates.filter((g) => g.ok).length, gates: v.gates.length };
};

export interface LaunchView {
  season: string;
  seasons: string[];
  today: string;
  data: LaunchData;
  updatedAt: string | null;
  saved: boolean;
  fill: SeasonFill;
  totals: SeasonTotals;
  /** Les mêmes chiffres à 70, 80 et 100 % : changer de remplissage ne relit rien. */
  fills: Record<SeasonFill, { totals: SeasonTotals; totalsDev: SeasonTotals | null }>;
  /** L'autre saison de la même année ; null = aucune. */
  duo: SeasonCard | null;
  /** Ce qu'on a promis d'améliorer pour chaque public ; null = pas lu. */
  experience: AudienceExperience[] | null;
  /** Les mêmes chiffres avec les projets en développement ; null = il n'y en a pas. */
  totalsDev: SeasonTotals | null;
  weeks: Record<string, number>;
  money: LaunchMoney;
  /** Ce que la dernière saison laisse à payer ; null = lecture impossible (montant manquant, jamais zéro). */
  catchUp: CatchUpFacts | null;
  byFill: { key: SeasonFill; label: string; leftCents: number; revenueCents: number; signups: number; devLeftCents: number | null }[];
  projects: LaunchProjectView[];
  demandOptions: { value: string; label: string }[];
  /** Chapitre Clients : problèmes des parents, statut de chaque fille, familles ; null = lecture impossible. */
  clients: LaunchClients | null;
  truth: PayTruth;
  /** Pratiques de la saison déjà montées (plan ou diapos). */
  practicesReady: number;
  /** Chaque saison et ses dates, de l'été dernier à la suivante ; `next` = celle d'après ce lancement. */
  periods: SeasonPeriod[];
  next: SeasonPeriod | null;
  /** Inscriptions déjà payées pour cette saison, avec leur source. */
  channelFacts: ChannelFact[];
  /** Part des familles qui paient en versements cette saison ; null = pas lu. */
  planShare: number | null;
  /** Inscriptions payées de la saison en cours, pour comparer ; null = pas lu. */
  lastSeason: number | null;
  gates: Gate[];
  levers: Lever[];
  /** Filles sûres et peut-être des sondages, une fois par projet, pour les programmes comptés. */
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

/** Pratiques de l'académie entre ces dates qui ont un plan ou des diapos. */
async function practicesReady(from: string | null, to: string | null): Promise<number> {
  if (!from || !to) return 0;
  const { data, error } = await db().from("coach_activities").select("id, organization").eq("activity_type", "Pratique").gte("activity_date", from).lte("activity_date", to).limit(1000);
  if (error) return console.error("pratiques montées", error), 0;
  const ids = ((data ?? []) as { id: string }[]).map((x) => x.id);
  if (!ids.length) return 0;
  const [blocks, decks] = await Promise.all([
    db().from("activity_session_blocks").select("activity_id").in("activity_id", ids),
    db().from("documents").select("entity_id").eq("entity_type", "coach_activity").eq("category", "Pratique").in("entity_id", ids)
  ]);
  return new Set([...((blocks.data ?? []) as any[]).map((x) => x.activity_id), ...((decks.data ?? []) as any[]).map((x) => x.entity_id)]).size;
}

/** Les saisons aux mêmes dates d'une année à l'autre : celles déjà vécues (saison ou contrat du terrain), celle-ci, puis la
 *  suivante calquée sur la même saison de l'an dernier. */
async function seasonPeriods(season: string, d: LaunchData): Promise<{ periods: SeasonPeriod[]; next: SeasonPeriod | null }> {
  const [{ data: rows }, { data: venues }] = await Promise.all([
    db().from("seasons").select("id, label, starts_on, ends_on").neq("id", "demo"),
    db().from("venue_rentals").select("season_key, period, ends_on")
  ]);
  const iso = (v: unknown) => (v ? String(v).slice(0, 10) : null);
  const known: SeasonPeriod[] = [];
  for (const s of (rows ?? []) as any[]) {
    if (s.starts_on && s.ends_on) known.push({ label: String(s.label).replace(/^Saison /, ""), startsOn: iso(s.starts_on)!, endsOn: iso(s.ends_on)!, source: "réglée dans la saison" });
    else {
      // L'été 2026 n'a pas de dates en base : celles du contrat du terrain, « 25 mai au 18 septembre 2026 ».
      const v = ((venues ?? []) as any[]).find((x) => x.season_key === s.id && x.ends_on);
      const start = v ? startOfPeriod(String(v.period), iso(v.ends_on)!) : null;
      if (start) known.push({ label: String(s.label).replace(/^Saison /, ""), startsOn: start, endsOn: iso(v.ends_on)!, source: "contrat du terrain" });
    }
  }
  if (!d.startsOn || !d.endsOn) return { periods: known, next: null };
  const mine: SeasonPeriod = { label: season, startsOn: d.startsOn, endsOn: d.endsOn, source: "ce lancement" };
  const summer = Number(d.startsOn.slice(5, 7)) >= 4 && Number(d.startsOn.slice(5, 7)) <= 7;
  const twin = known.filter((k) => (Number(k.startsOn.slice(5, 7)) >= 8) === summer).at(-1);
  const plus = (x: string, n: number) => `${Number(x.slice(0, 4)) + n}${x.slice(4)}`;
  let next: SeasonPeriod | null = null;
  if (twin) {
    let n = 1;
    while (plus(twin.startsOn, n) <= d.startsOn) n++;
    const [a, b] = [plus(twin.startsOn, n), plus(twin.endsOn, n)];
    next = { label: summer ? `Automne-hiver ${a.slice(0, 4)}-${b.slice(0, 4)}` : `Été ${a.slice(0, 4)}`, startsOn: a, endsOn: b, source: `mêmes dates que ${twin.label}` };
  }
  return { periods: [...known.filter((k) => k.label !== season), mine, ...(next ? [next] : [])].sort((a, b) => a.startsOn.localeCompare(b.startsOn)), next };
}

/** Les vraies inscriptions payées de la saison lancée ; `returning` = la fille avait déjà payé une autre saison. */
async function channelFacts(seasonId: string | null): Promise<ChannelFact[]> {
  if (!seasonId) return [];
  const cols = "player_first_name, player_last_name, acquisition_source, acquisition_detail";
  const [all, dated] = await Promise.all([
    db().from("registrations").select(`${cols}, season_id`).eq("status", "paid").neq("season_id", "demo").limit(5000),
    db().from("session_program_registrations").select(`${cols}, program_slug`).in("status", ["paid", "confirmed"]).like("program_slug", `${seasonId}-%`).limit(5000)
  ]);
  for (const r of [all, dated]) if (r.error) throw new Error(r.error.message);
  const key = (r: any) => girlKey(`${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`);
  const before = new Set((all.data as any[]).filter((r) => r.season_id !== seasonId).map(key));
  return [...(all.data as any[]).filter((r) => r.season_id === seasonId), ...(dated.data as any[])].map((r) => ({ source: r.acquisition_source ?? null, detail: r.acquisition_detail ?? null, returning: before.has(key(r)) }));
}

/** Les villes où l'académie a déjà loué un terrain ou un gymnase. */
export async function getPastCities(): Promise<string[]> {
  const { data, error } = await db().from("venue_rentals").select("venue, address");
  if (error) throw new Error(error.message);
  return [...new Set((data as any[]).flatMap((r) => cityIn(`${r.venue} ${r.address ?? ""}`) ?? []))];
}
const weeksOf = (list: LaunchScenario[]) => Object.fromEntries(list.map((s) => [s.id, s.inputs.weeksPerChild]));

/** Une saison plus lointaine s'ouvre aussi, vide, pour la préparer année par année. */
const FAR_SEASON = /^(Été 20(2[7-9]|3\d)|Hiver 20(27-2028|28-2029|29-2030|30-2031))$/;

/** `withClients` : lit aussi chaque commentaire et chaque famille ; inutile pour un résumé d'argent. */
export async function getLaunchView(wanted?: string | null, withClients = true, withDuo = false): Promise<LaunchView> {
  const today = torontoToday();
  const [scenarios, settingsMap, demand, active] = await Promise.all([listScenarios(200, today), getSeasonSettings(), getDemandOverview().catch(() => null), activeSeason()]);
  const seasons = [...new Set([DEFAULT_LAUNCH_SEASON, ...seasonLabels(scenarios).filter((s) => s !== "Sans saison"), "Hiver 2027-2028", "Été 2028", ...(wanted && FAR_SEASON.test(wanted) ? [wanted] : [])])];
  const season = wanted && seasons.includes(wanted) ? wanted : DEFAULT_LAUNCH_SEASON;
  const pair = pairOf(season);
  const duoRead = withDuo && pair && seasons.includes(pair) ? getLaunchView(pair, false).then(asSeasonCard).catch((e) => (console.error("deuxième saison", e), null)) : Promise.resolve(null);
  const experienceRead = withClients ? getExperiences().then((n) => seasonExperience(n, season)).catch((e) => (console.error("expérience client", e), null)) : Promise.resolve(null);
  const row = await readRow(season);
  const stored = normalizeLaunch(row?.data, season);
  // « Investir sur moi » : le montant vient toujours de sa section, jamais d'une copie.
  const attentions = await getAttentionBudget().catch((e) => (console.error("petites attentions", e), null));
  const data: LaunchData = { ...stored, experience: withAttentions(stored.experience, attentions, season), charges: withInvest(stored.charges, await getInvest().catch((e) => (console.error("investir sur moi", e), null)), season) };
  const settings = settingsMap[season] ?? DEFAULT_SEASON_SETTINGS;
  const channelRead = channelFacts(row?.season_id ?? null).catch((e) => (console.error("canaux de la saison", e), []));
  const paidRead = active ? db().from("registrations").select("id", { count: "exact", head: true }).eq("season_id", active.id).eq("status", "paid").then((r: { count: number | null }) => r) : null;
  const readyRead = practicesReady(data.startsOn, data.endsOn);
  const clientsRead = withClients ? getLaunchClients(season, demand).catch(() => getLaunchClients(season, demand)).catch((e) => (console.error("clients du lancement", e), null)) : Promise.resolve(null);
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
    const at = totalsAt(f.key);
    const m = launchMoney(at, data, weeks, catchUp);
    return { key: f.key, label: f.label, leftCents: m.leftCents, revenueCents: m.revenueCents, signups: at.signups, devLeftCents: hasDev ? launchMoney(totalsAt(f.key, true), data, weeks, catchUp).leftCents : null };
  });

  const src = demand ? await getSeatSource(demand).catch((e) => (console.error("demande des programmes", e), null)) : null;
  const demandOptions = src ? optionsOf(src) : [];
  const links = new Map(list.map((s) => {
    const chosen = data.demand[s.id];
    const guess = chosen === undefined ? guessDemand({ name: s.name, location: s.inputs.location, days: s.inputs.days, format: s.inputs.format }, demandOptions) : null;
    return [s.id, chosen === undefined ? guess : chosen || null] as const;
  }));
  // Un programme Académie dans la saison : les filles de l'avancé y comptent, et plus dans les groupes de l'été.
  const split = totals.lines.some((l) => l.live && links.get(l.id) === ADVANCED);

  const past = await getPastCities();
  const projects: LaunchProjectView[] = list.map((s) => {
    const l = totals.lines.find((x) => x.id === s.id)!;
    const chosen = data.demand[s.id];
    const demandKey = links.get(s.id) ?? null;
    const seats = src ? seatsFor(src, demandKey, split) : NO_SEATS;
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
      proven: provenOf({ name: s.name, location: s.inputs.location, format: s.inputs.format, checks: s.checks }, past),
      base: s.checks[BASE_KEY] === true,
      ready: s.results.ready,
      provisional: s.results.provisional,
      coaches: [...new Set(s.inputs.coachLines.map((c) => c.name.trim()).filter(Boolean))],
      count: l.count,
      profitCents: l.profitCents,
      paymentsPerFamily: s.inputs.paymentsPerFamily,
      sessions: s.inputs.sessions,
      // `sessions` à 0 : toutes les dates possibles, pour voir si la promesse tient.
      dated: s.inputs.format === "camp" || !s.inputs.days.length || !s.inputs.startDate ? null : sessionDates({ ...s.inputs, sessions: 0 }).length,
      startDate: s.inputs.startDate,
      endDate: s.inputs.endDate,
      staff: l.staff ?? 0,
      perCoach: l.staff && l.group ? Math.round(l.group / l.staff) : null,
      pay: s.results.coachPay.filter((x) => x.hourlyCents > 0).map(({ name, hours, hourlyCents, cents }) => ({ name, hours, hourlyCents, cents })),
      coachCents: s.results.fixedLines.find((x) => x.key === "coaches")?.cents ?? 0,
      field: { hours: s.inputs.fieldHours ?? s.results.programHours, hourlyCents: s.inputs.fieldHourlyCents, cents: s.results.fixedLines.find((x) => x.key === "field")?.cents ?? 0, contract: s.inputs.fieldMode === "contract" },
      gaps: projectGaps(base),
      demandKey,
      demandGuessed: chosen === undefined && demandKey !== null,
      sure: seats.sure.length,
      probable: seats.probable.length,
      seats
    };
  });

  const order = SEASON_FILLS.findIndex((f) => f.key === settings.fill);
  const next = byFill[order + 1] ?? null;
  const paid = projects.filter((p) => p.included && p.format === "program" && p.priceCents > 0);
  const average = paid.length ? paid.reduce((t, p) => t + p.priceCents, 0) / paid.length : 0;
  const surveyed = src ? surveyedFor(src, projects.filter((p) => p.included).map((p) => p.demandKey)) : { sure: 0, probable: 0 };
  const clients = await clientsRead;
  const voices = clients ? voiceProgress(clients.voices.state, clients.voices.comments) : null;
  const { periods, next: after } = await seasonPeriods(season, data);
  const duo = await duoRead;
  const salary = salaryView(data, money, totals, season, after, today, catchUp, nextMoney(season, duo));
  const gates = launchGates(projects, data, money, voices, salary ? { want: salary.wantMonthlyCents > 0, shortIn: salary.plan.shortIn } : null);
  const paidNow = (await paidRead)?.count ?? null;
  const plans = active ? ((await db().from("registration_payment_plans").select("id, registrations!inner(season_id, status)", { count: "exact", head: true }).eq("registrations.season_id", active.id).eq("registrations.status", "paid")) as { count: number | null }).count : null;
  const truth = payTruth({
    points: byFill.map((f) => ({ signups: f.signups, leftCents: f.leftCents })),
    wantCents: money.jpSalaryCents,
    reserveCents: data.reserveCents,
    capacity: totals.lines.filter((l) => l.included).reduce((s, l) => s + l.capacity, 0),
    ...surveyed,
    missing: money.missing.length,
    unconfirmed: [...money.posts].sort((a, b) => b.cents - a.cents).slice(0, 3).filter((p) => p.cents > 0 && !data.deals[p.key]?.confirmedOn).length
  });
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
    fills: Object.fromEntries(SEASON_FILLS.map((f) => [f.key, { totals: totalsAt(f.key), totalsDev: hasDev ? totalsAt(f.key, true) : null }])) as LaunchView["fills"],
    duo,
    experience: await experienceRead,
    projects,
    demandOptions,
    gates,
    clients,
    truth,
    practicesReady: await readyRead,
    lastSeason: paidNow,
    planShare: paidNow && plans !== null ? plans / paidNow : null,
    periods,
    next: after,
    channelFacts: await channelRead,
    surveyed,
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
  const v = await getLaunchView(season, false);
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

/** Le taux ou le montant d'un terrain, changé en négociant : écrit dans la fiche du programme, jamais recopié. */
export async function setFieldPrice(id: string, cents: number): Promise<void> {
  const s = await getScenario(id);
  if (!s) throw new Error("Ce programme n'existe plus : recharge la page.");
  await patchScenario(id, { inputs: s.inputs.fieldMode === "contract" ? { ...s.inputs, fieldContractCents: cents } : { ...s.inputs, fieldHourlyCents: cents } });
}

export async function saveLaunch(season: string, raw: unknown, expectedUpdatedAt: string | null, by: string): Promise<string> {
  const row = await readRow(season);
  if ((row?.updated_at ?? null) !== null && expectedUpdatedAt !== null && Date.parse(row!.updated_at) !== Date.parse(expectedUpdatedAt)) throw new LaunchConflictError("Cette page a été changée ailleurs entre-temps : recharge-la pour voir la dernière version.");
  const before = normalizeLaunch(row?.data, season);
  const after = normalizeLaunch(raw, season);
  after.charges = withoutInvest(after.charges);
  after.experience = withoutAttentions(after.experience);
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
  // « Complété » est le mot de JP : ce qui manque reste affiché, et « Créer la saison » attend toujours que tout soit prêt.
  const view = await getLaunchView(season, false);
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

/** Le lien au sondage choisi par JP pour chaque fiche, toutes saisons confondues (sinon il est deviné). */
export async function getDemandChoices(): Promise<Record<string, string>> {
  const { data, error } = await db().from("season_launches").select("data").eq("club_id", CLUB_ID);
  if (error) throw new Error(error.message);
  return Object.assign({}, ...((data ?? []) as any[]).map((r) => r.data?.demand ?? {}));
}

/** Les dates d'une saison changées depuis le plan de salaire : écrites dans son lancement, le seul endroit où elles vivent. */
export async function saveLaunchDates(season: string, dates: { opensOn: string; startsOn: string; endsOn: string }): Promise<void> {
  if (!(dates.opensOn <= dates.startsOn && dates.startsOn < dates.endsOn)) throw new Error("Les ventes ouvrent avant les pratiques, et les pratiques commencent avant de finir.");
  const row = await readRow(season);
  await saveLaunch(season, { ...normalizeLaunch(row?.data, season), ...dates }, row?.updated_at ?? null, "JP");
}

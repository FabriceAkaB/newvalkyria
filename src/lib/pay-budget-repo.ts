import { getAdminCoachId } from "@/lib/admin-my-practices";
import { CLUB_ID } from "@/lib/club";
import { getBonusBoard } from "@/lib/coach-bonus-repo";
import type { PayLine } from "@/lib/coach-pay";
import { buildPayLines, loadPaySources } from "@/lib/coach-pay-repo";
import type { PayrollRow } from "@/lib/coach-payroll-data";
import { computeHours } from "@/lib/coach-payroll";
import { normalizeBudget, payBudget, teamHourCents, type BudgetSettings, type FutureActivity, type NextSeason, type PayBudget } from "@/lib/pay-budget";
import { paidSince } from "@/lib/pay-ledger";
import { getLedger } from "@/lib/pay-ledger-store";
import { listPractices, mergeSameSlot, SEASON } from "@/lib/practices-repo";
import { getActiveSeasonId, getSeasons } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Budget paie, côté base (règles : pay-budget.ts) ; réglages dans `app_settings` « budget_paie ». Admin seulement. */

const KEY = "budget_paie";
const RECENT_DAYS = 56;
const db = () => getSupabaseAdminClient() as any;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function getBudgetSettings(): Promise<BudgetSettings> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeBudget(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
}

/** `potCents` absent = pas touché : le solde garde sa date, et ce qui est payé après s'en enlève tout seul. */
export async function saveBudgetSettings(raw: { potCents?: number | null; jpCents: number | null; employerPct: number | null }): Promise<{ before: BudgetSettings; after: BudgetSettings }> {
  const before = await getBudgetSettings();
  const after = normalizeBudget({ ...before, jpCents: raw.jpCents, employerPct: raw.employerPct, ...(raw.potCents === undefined ? {} : { potCents: raw.potCents, potAt: new Date().toISOString() }) });
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(after), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return { before, after };
}

export interface CoachAhead {
  coachId: string;
  name: string;
  rateCents: number;
  hours: number;
  cents: number;
}
export interface PayBudgetView extends PayBudget {
  settings: BudgetSettings;
  seasonLabel: string;
  endsOn: string;
  hourCents: number | null;
  /** Pratiques à venir, et combien ont déjà leur équipe. */
  practices: { total: number; staffed: number };
  coaches: CoachAhead[];
}

/** Matchs et tournois à venir dans MonClubSportif qui ne sont pas encore des activités du site. */
async function futureGames(from: string, to: string): Promise<{ date: string; start: string; end: string | null }[]> {
  const { data, error } = await db().from("mcs_events").select("event_date, start_time, end_time, type, title").in("type", ["Match", "Tournoi"]).gte("event_date", from).lte("event_date", to).limit(1000);
  if (error) throw new Error(error.message);
  const seen = new Map<string, { date: string; start: string; end: string | null }>();
  for (const e of (data ?? []) as any[]) {
    if (!e.start_time || /annul/i.test(String(e.title ?? ""))) continue;
    const g = { date: String(e.event_date).slice(0, 10), start: String(e.start_time).slice(0, 5), end: e.end_time ? String(e.end_time).slice(0, 5) : null };
    seen.set(`${g.date}|${g.start}`, g);
  }
  return [...seen.values()];
}

export async function getPayBudget(today: string, known?: PayrollRow[]): Promise<PayBudgetView> {
  const [sources, settings, ledger, seasonId, seasons, bonus, jp] = await Promise.all([loadPaySources(known), getBudgetSettings(), getLedger(), getActiveSeasonId(), getSeasons(), getBonusBoard(today).catch(() => null), getAdminCoachId().catch(() => null)]);
  const { rows, all, rate } = sources;
  const season = seasons.find((s) => s.id === seasonId);
  const endsOn = season?.ends_on ? String(season.ends_on).slice(0, 10) : SEASON.end;
  const tomorrow = addDays(today, 1);
  const [practices, games] = tomorrow > endsOn ? [[], []] : await Promise.all([listPractices({ from: tomorrow, to: endsOn, strict: true }), futureGames(tomorrow, endsOn)]);

  const names = new Map<string, string>();
  for (const r of rows) names.set(r.coachId, r.coachName);
  for (const a of all) if (!names.has(a.coach_id)) names.set(a.coach_id, `${a.coach.first_name} ${a.coach.last_name}`);
  // JP a sa propre ligne ; le compte de démonstration n'est payé par personne.
  const ids = [...names].filter(([id, name]) => id !== jp && !/démo|demo/i.test(name)).map(([id]) => id);
  const linesOf = new Map(ids.map((id) => [id, buildPayLines(id, today, rows, all, rate)]));
  const lines = [...linesOf.values()].flat();

  // Ce qui est déjà assigné à chaque activité à venir (terrain et heure de rapport).
  const assigned = new Map<string, { cents: number; coaches: Set<string> }>();
  for (const [id, ls] of linesOf) {
    for (const l of ls.filter((x) => x.state === "prevu")) {
      const a = assigned.get(l.activityId) ?? { cents: 0, coaches: new Set<string>() };
      a.cents += l.cents;
      a.coaches.add(id);
      assigned.set(l.activityId, a);
    }
  }
  const academy = mergeSameSlot(practices).filter((p) => !p.organization);
  const cancelled = new Set(all.filter((a) => (a.activity as { mcs_cancelled?: boolean | null }).mcs_cancelled).map((a) => a.activity_id));
  const future = (p: { date: string; start: string; end: string | null; activityId: string | null }): FutureActivity => {
    const a = p.activityId ? assigned.get(p.activityId) : undefined;
    return { date: p.date, hours: p.end ? computeHours(p.start, p.end) : 1.5, coaches: a?.coaches.size ?? 0, assignedCents: a?.cents ?? 0 };
  };
  const activities = [
    ...academy.filter((p) => !p.activityId || !cancelled.has(p.activityId)).map(future),
    ...games.filter((g) => !academy.some((p) => p.date === g.date && p.start === g.start)).map((g) => future({ ...g, activityId: null }))
  ];

  // Le coût habituel d'une heure d'activité : la paie des 8 dernières semaines sur les heures des mêmes activités.
  const since = addDays(today, -RECENT_DAYS);
  const recent = rows.filter((r) => ids.includes(r.coachId) && r.attendance === "present" && !r.practiceCancelled && String(r.activityDate).slice(0, 10) >= since);
  const hours = new Map(recent.map((r) => [r.activityId, computeHours(r.activityStart, r.activityEnd)]));
  const hourCents = teamHourCents(recent.reduce((s, r) => s + r.payCents + r.heldPayCents, 0), [...hours.values()].reduce((s, h) => s + h, 0));

  const budget = payBudget({ today, endsOn, lines, activities, hourCents, bonus: bonus ? { payDate: bonus.payDate, cents: bonus.cost.projected ?? bonus.cost.earned } : null, settings, paidSincePotCents: settings.potAt ? paidSince(ledger, settings.potAt) : 0 });
  const ahead = (ls: PayLine[]) => ls.filter((l) => !l.paid && l.state !== "absent");
  const rates = new Map(all.map((a) => [a.coach_id, a.coach.default_hourly_rate_cents]));
  return {
    ...budget,
    settings,
    seasonLabel: season?.label ?? "Saison en cours",
    endsOn,
    hourCents,
    practices: { total: activities.length, staffed: activities.filter((a) => a.coaches >= 2).length },
    coaches: [...linesOf]
      .map(([coachId, ls]) => ({ coachId, name: names.get(coachId)!, rateCents: rates.get(coachId) ?? 0, hours: Math.round(ahead(ls).reduce((s, l) => s + l.hours, 0) * 100) / 100, cents: ahead(ls).reduce((s, l) => s + l.cents, 0) }))
      .filter((c) => c.cents > 0)
      .sort((a, b) => b.cents - a.cents)
  };
}

/** Les prochaines saisons, lues dans Lancer un projet : jamais recopiées ici. */
export async function getNextSeasons(): Promise<NextSeason[]> {
  const { getLaunchView } = await import("@/lib/season-launch-repo");
  const read = async (season: string): Promise<NextSeason | null> => {
    const v = await getLaunchView(season, false).catch((e) => (console.error("budget paie, saison suivante", e), null));
    if (!v || v.season !== season) return null;
    const post = (key: string) => v.money.posts.find((p) => p.key === key)?.cents ?? 0;
    return { season, empty: !v.totals.included, coachCents: post("coachs") + post("equipe"), jpCents: v.money.jpSalaryCents };
  };
  return (await Promise.all(["Été 2027", "Hiver 2027-2028"].map(read))).filter((x): x is NextSeason => x !== null);
}

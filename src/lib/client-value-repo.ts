import { cache } from "react";

import { birthYear } from "@/lib/client-book";
import { clientValue, type ClientValue, type Glance, type Paid } from "@/lib/client-value";
import { CLUB_ID } from "@/lib/club";
import { BOUTIQUE_KEY, getRevenueEvents, SESSION_PROGRAMS_KEY, SPORT_ETUDES_KEY, TOURNAMENTS_KEY } from "@/lib/revenue-calc";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { realViews } from "@/lib/video-views";

/** Valeur à vie et accueil en un coup d'œil, côté base. L'argent vient du même calcul que Finances. */

const db = () => getSupabaseAdminClient() as any;
const dayOf = (v: string | Date) => new Date(v).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const events = cache(getRevenueEvents);

const paidList = cache(async (): Promise<Paid[]> => {
  const [ev, { data: players }] = await Promise.all([events(), db().from("players").select("id, first_name, last_name, dob").limit(5000)]);
  const byId = new Map(((players ?? []) as any[]).map((p) => [p.id, p]));
  return ev.flatMap((e): Paid[] => {
    if (!e.who || e.seasonKey === TOURNAMENTS_KEY) return [];
    const pl = e.who.playerId ? byId.get(e.who.playerId) : null;
    // Programmes à dates fixes : chacun est un achat à part (le nom du programme est dans la description).
    const what = e.seasonKey === SESSION_PROGRAMS_KEY ? `programme:${e.description.split(" — ")[0]}` : e.seasonKey;
    return [{ date: e.date, cents: e.amountCents, what: what === BOUTIQUE_KEY ? "boutique" : what, email: e.who.email ?? "", parent: e.who.parent ?? "", child: pl ? `${pl.first_name ?? ""} ${pl.last_name ?? ""}`.trim() : (e.who.child ?? ""), birthYear: birthYear(pl?.dob ?? e.who.birth) }];
  });
});
export const getClientValue = cache(async (): Promise<ClientValue> => clientValue(await paidList()));

/** Les 180 derniers jours, un chiffre par jour. Les montants ne sont lus que pour JP. */
export async function getGlance(admin: boolean): Promise<Glance> {
  const today = dayOf(new Date());
  const days = Array.from({ length: 180 }, (_, i) => plus(today, i - 179));
  const from = days[0];
  const [ev, paid, regs, conv, visits, programs, views] = await Promise.all([
    events(),
    paidList(),
    db().from("registrations").select("id, created_at, trial_date, trial_notice_at, is_trial, status, partner_code, player_first_name, player_last_name").neq("season_id", "demo").limit(5000),
    db().from("audit_log").select("entity_id, created_at").eq("action", "trial_converted").limit(5000),
    db().from("growth_metrics").select("day, value").eq("club_id", CLUB_ID).eq("metric", "visites").gte("day", from).limit(400),
    db().from("session_programs").select("name, gender").limit(1000),
    import("@/lib/video-views-repo").then((m) => m.getVideoViews())
  ]);
  for (const r of [regs, conv, visits, programs]) if (r.error) throw new Error(r.error.message);
  const count = (list: string[]) => {
    const m = new Map<string, number>();
    for (const d of list) m.set(d, (m.get(d) ?? 0) + 1);
    return days.map((d) => m.get(d) ?? 0);
  };
  const boys = new Set((programs.data as any[]).filter((p) => p.gender === "garcons" || /gar[cç]on/i.test(p.name)).map((p) => `programme:${p.name}`));
  // Nouvelle fille : la première fois qu'on la voit payer une saison ou un programme.
  const first = new Map<string, string>();
  for (const p of [...paid].sort((a, b) => a.date.localeCompare(b.date))) {
    const k = p.child.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();
    if (k && p.what !== "boutique" && p.what !== SPORT_ETUDES_KEY && !boys.has(p.what) && !first.has(k)) first.set(k, p.date);
  }
  // Un essai devenu une inscription n'est plus « à l'essai » : il reste compté, grâce au journal.
  const converted = new Set((conv.data as any[]).map((r) => String(r.entity_id)));
  const trials = (regs.data as any[]).filter((r) => r.is_trial || converted.has(String(r.id)) || r.trial_notice_at);
  // Payée par son offre personnelle après l'essai : pas de ligne au journal, mais c'est un essai devenu une inscription.
  const nameKey = (x: string) => x.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();
  const closedByOffer = trials
    .filter((r) => r.status === "paid" && !converted.has(String(r.id)))
    .map((r) => {
      const k = nameKey(`${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`);
      const asked = dayOf(r.created_at);
      return paid.filter((p) => p.what !== "boutique" && p.date >= asked && nameKey(p.child) === k).map((p) => p.date).sort()[0] ?? (r.trial_date ? String(r.trial_date).slice(0, 10) : asked);
    });
  const v = new Map((visits.data as any[]).map((r) => [String(r.day).slice(0, 10), Number(r.value)]));
  const cash = new Map<string, number>();
  for (const e of ev) cash.set(e.date, (cash.get(e.date) ?? 0) + e.amountCents);
  return {
    days,
    newGirls: count([...first.values()]),
    trials: count(trials.map((r) => dayOf(r.created_at))),
    trialsDone: count(trials.filter((r) => r.trial_date && !["cancelled", "unavailable"].includes(r.status) && String(r.trial_date).slice(0, 10) <= today).map((r) => String(r.trial_date).slice(0, 10))),
    closed: count([...(conv.data as any[]).map((r) => dayOf(r.created_at)), ...closedByOffer]),
    partners: count((regs.data as any[]).filter((r) => r.partner_code).map((r) => dayOf(r.created_at))),
    visits: days.map((d) => v.get(d) ?? null),
    videos: count(realViews(views).map((x) => dayOf(x.at))),
    money: admin ? days.map((d) => cash.get(d) ?? 0) : null
  };
}

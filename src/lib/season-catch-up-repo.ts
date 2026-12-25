import { getPayrollRows, paidCentsOf } from "@/lib/coach-payroll-data";
import { getBonusBoard } from "@/lib/coach-bonus-repo";
import { CLUB_ID } from "@/lib/club";
import { getRecovery } from "@/lib/mandalart-levers";
import { getRevenueExpenses } from "@/lib/revenue-repo";
import { getAllPaymentPlansOverview } from "@/lib/season-admin-repo";
import { payToCome, previousSeason, type CatchUpFacts, type CatchUpLine } from "@/lib/season-catch-up";
import { getSessionProgramPlansOverview } from "@/lib/session-programs-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Ce que la dernière saison laisse à payer, lu dans les vraies données (règles pures : season-catch-up.ts). */

const db = () => getSupabaseAdminClient() as any;
const RECENT_DAYS = 56;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Activités de l'Académie (les pratiques de JP hors Académie et celles annulées ne coûtent rien ici). */
async function countActivities(from: string, to: string): Promise<Set<string>> {
  const { data, error } = await db().from("coach_activities").select("id, mcs_cancelled").is("organization", null).gte("activity_date", from).lte("activity_date", to).limit(1000);
  if (error) throw new Error(error.message);
  return new Set(((data ?? []) as any[]).filter((a) => !a.mcs_cancelled).map((a) => String(a.id)));
}

export async function getCatchUpFacts(ownSeasonId: string, startsOn: string | null, today: string): Promise<CatchUpFacts | null> {
  const { data: seasonRows, error } = await db().from("seasons").select("id, label, ends_on, is_active");
  if (error) throw new Error(error.message);
  const prev = previousSeason(
    ((seasonRows ?? []) as any[]).map((s) => ({ id: String(s.id), label: String(s.label), endsOn: s.ends_on ? String(s.ends_on).slice(0, 10) : null, active: Boolean(s.is_active) })),
    ownSeasonId,
    startsOn
  );
  if (!prev) return null;
  const since = addDays(today, -RECENT_DAYS);
  const [expenses, seasonPlans, programPlans, payroll, bonus, recovery, kpi, recent, left] = await Promise.all([
    getRevenueExpenses(),
    getAllPaymentPlansOverview(),
    getSessionProgramPlansOverview(),
    getPayrollRows(),
    getBonusBoard(today).catch(() => null),
    getRecovery(),
    db().from("mandalart_kpi_values").select("value, measured_at").eq("club_id", CLUB_ID).eq("kpi_id", "solde_bancaire").order("measured_at", { ascending: false }).order("id", { ascending: false }).limit(1),
    countActivities(since, today),
    prev.endsOn && prev.endsOn > today ? countActivities(addDays(today, 1), prev.endsOn) : Promise.resolve(new Set<string>())
  ]);
  if (kpi.error) throw new Error(kpi.error.message);

  const lines: CatchUpLine[] = expenses
    .filter((e) => e.status === "due" && e.season_key !== ownSeasonId)
    .map((e): CatchUpLine => ({ key: `facture:${e.id}`, kind: "facture", label: e.label, cents: e.amount_cents, due: String(e.due_date ?? e.expense_date).slice(0, 10), estimate: false, detail: e.category }))
    .sort((a, b) => a.due!.localeCompare(b.due!));

  // Déjà gagné et pas versé, heures retenues comprises : elles seront dues dès que le rapport est fini.
  const until = prev.endsOn && prev.endsOn < today ? prev.endsOn : today;
  const earned = payroll.filter((r) => r.activityDate <= until).reduce((s, r) => s + r.payCents - paidCentsOf(r) + (r.paid ? 0 : (r.heldPayCents ?? 0)), 0);
  if (earned) lines.push({ key: "salaires:gagnes", kind: "salaire", label: "Salaires des coachs déjà gagnés, pas encore versés", cents: earned, due: null, estimate: false, detail: "D'après la paie." });
  if (left.size) {
    const recentPay = payroll.filter((r) => recent.has(r.activityId)).reduce((s, r) => s + r.payCents + (r.heldPayCents ?? 0), 0);
    lines.push({ key: "salaires:a-venir", kind: "salaire", label: "Salaires des coachs jusqu'à la fin de la saison", cents: payToCome(recentPay, recent.size, left.size), due: prev.endsOn, estimate: true, detail: `${left.size} activités au calendrier, au coût moyen des 8 dernières semaines.` });
  }
  if (bonus?.seasonId === prev.id) {
    const paid = Object.values(bonus.settings.paid[prev.id] ?? {}).reduce((s, p) => s + p.cents, 0);
    const cents = bonus.cost.projected === null ? null : Math.max(0, bonus.cost.projected - paid);
    lines.push({ key: "bonus", kind: "bonus", label: "Bonus des coachs", cents, due: bonus.payDate, estimate: true, detail: cents === null ? "À chiffrer : les paliers n'ont pas encore de montant." : "Au rythme actuel." });
  }
  for (const r of recovery) lines.push({ key: `note:${r.id}`, kind: "note", label: r.label, cents: r.amount_cents, due: null, estimate: false, detail: r.note ?? "" });
  // Les versements de la nouvelle saison sont déjà dans ses revenus : jamais comptés ici.
  const incoming = [...seasonPlans, ...programPlans]
    .filter((p) => p.seasonId !== ownSeasonId && !String(p.programId ?? "").startsWith(`${ownSeasonId}-`))
    .flatMap((p) => p.installments.filter((i) => i.status === "pending" || i.status === "failed"));
  if (incoming.length) lines.push({ key: "versements", kind: "entree", label: "Versements des familles encore à recevoir", cents: incoming.reduce((s, i) => s + i.amountCents, 0), due: incoming.map((i) => i.dueDate).sort().at(-1) ?? null, estimate: false, detail: `${incoming.length} versement${incoming.length > 1 ? "s" : ""}.` });

  const row = (kpi.data ?? [])[0];
  return { seasonLabel: prev.label, endsOn: prev.endsOn, today, lines, bank: row ? { cents: Math.round(Number(row.value) * 100), on: String(row.measured_at).slice(0, 10) } : null };
}

import "server-only";

import { CLUB_ID } from "@/lib/club";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { GENERAL_KEY } from "@/lib/revenue-keys";
import { addRevenueExpense, deleteRevenueExpense, getRevenueExpenses } from "@/lib/revenue-repo";
import { expenseDiff, ledgerOf, stripeExpenses, type StripeLedger, type StripeMove } from "@/lib/stripe-ledger";
import { KEPT } from "@/lib/stripe-reconcile";
import { liveStripe, sitePayments } from "@/lib/stripe-reconcile-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Stripe → dépenses du site, chaque nuit. Lecture seule du côté de Stripe. */

const KEY = "stripe_mouvements";
const db = () => getSupabaseAdminClient() as any;
const monthOf = (unix: number) => new Date(unix * 1000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }).slice(0, 7);

export async function getStripeLedger(): Promise<StripeLedger | null> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = typeof data?.value === "string" ? JSON.parse(data.value) : data?.value;
  return Array.isArray(v?.months) ? v : null;
}

/** Relit tout Stripe et remet les dépenses au diapason. Une lecture qui échoue ne change rien. */
export async function syncStripeLedger(): Promise<{ months: number; added: number; updated: number; removed: number }> {
  const stripe = liveStripe();
  if (!stripe) throw new Error("La clé du vrai compte Stripe manque ici.");
  const moves: StripeMove[] = [];
  let net = 0;
  for await (const t of stripe.balanceTransactions.list({ limit: 100 })) {
    moves.push({ month: monthOf(t.created), category: t.reporting_category, amountCents: t.amount, feeCents: t.fee });
    net += t.net;
  }
  // Tout ce qui est entré, moins tout ce qui est sorti, moins le solde visible : ce que Stripe garde en réserve.
  const balance = await stripe.balance.retrieve();
  const held = net - [...balance.available, ...balance.pending].reduce((s, b) => s + b.amount, 0);
  // Un remboursement compte seulement si le site compte encore la vente comme payée.
  const refunds: { month: string; cents: number; intent: string | null }[] = [];
  for await (const r of stripe.refunds.list({ limit: 100 })) {
    if (r.status !== "succeeded") continue;
    refunds.push({ month: monthOf(r.created), cents: r.amount, intent: typeof r.payment_intent === "string" ? r.payment_intent : (r.payment_intent?.id ?? null) });
  }
  const site = await sitePayments();
  const counted: { month: string; cents: number }[] = [];
  for (const r of refunds) {
    if (!r.intent) continue;
    let hit = site.byIntent.get(r.intent);
    if (!hit) {
      const s = await stripe.checkout.sessions.list({ payment_intent: r.intent, limit: 1 });
      hit = s.data[0] ? site.bySession.get(s.data[0].id) : undefined;
    }
    if (hit && KEPT.has(hit.status as string)) counted.push(r);
  }
  const today = torontoToday();
  const ledger = ledgerOf(moves, counted, today, held);
  const { add, update, remove } = expenseDiff(stripeExpenses(ledger, today), await getRevenueExpenses());
  for (const x of add) await addRevenueExpense({ seasonKey: GENERAL_KEY, category: x.category, label: x.label, amountCents: x.amountCents, expenseDate: x.date, isRecurring: false, recurrenceEndDate: null, taxRate: 0, paidWith: "Compte bancaire" });
  for (const x of update) {
    const { error } = await db().from("revenue_expenses").update({ amount_cents: x.amountCents, expense_date: x.date }).eq("id", x.id);
    if (error) throw new Error(error.message);
  }
  for (const id of remove) await deleteRevenueExpense(id);
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(ledger), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return { months: ledger.months.length, added: add.length, updated: update.length, removed: remove.length };
}

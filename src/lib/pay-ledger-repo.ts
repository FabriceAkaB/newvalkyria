import { randomUUID } from "node:crypto";

import { buildPayLines, loadPaySources } from "@/lib/coach-pay-repo";
import type { PayrollRow } from "@/lib/coach-payroll-data";
import { makePayment, payRuns, type Payment, type PayRun } from "@/lib/pay-ledger";
import { getLedger, saveLedger } from "@/lib/pay-ledger-store";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const db = () => getSupabaseAdminClient() as any;

export class PayChangedError extends Error {}

/** Les paies à verser et celles déjà notées (admin, page Paie). */
export async function getPayRuns(today: string, known?: PayrollRow[]): Promise<PayRun[]> {
  const [{ rows, all, rate }, ledger] = await Promise.all([loadPaySources(known), getLedger()]);
  const names = new Map(rows.map((r) => [r.coachId, r.coachName]));
  return payRuns([...names].map(([coachId, name]) => ({ coachId, name, lines: buildPayLines(coachId, today, rows, all, rate) })), ledger, today);
}

async function update(ids: string[], patch: Record<string, unknown>): Promise<void> {
  if (!ids.length) return;
  const { error } = await db().from("coach_assignments").update({ ...patch, updated_at: new Date().toISOString() }).in("id", ids);
  if (error) throw new Error(error.message);
}
/** Note (ou annule) les séances et les montants ajoutés d'un versement. Annulé : un montant versé avec sa séance la suit
 *  de nouveau (null) ; un montant versé seul redevient à verser (false), et la séance reste payée. */
async function setPaid(p: Payment, on: boolean): Promise<void> {
  await update(p.field, { paid: on, paid_on: on ? p.paidOn : null });
  await update(on ? p.extra : p.extra.filter((id) => !p.field.includes(id)), { extra_pay_paid: on });
  if (!on) await update(p.extra.filter((id) => p.field.includes(id)), { extra_pay_paid: null });
}

/** JP a fait le virement : tout ce qui est compté pour cet éducateur dans cette paie est noté versé. Le montant affiché
 *  à l'écran est revérifié : s'il a changé entre-temps, rien n'est noté. Un deuxième clic ne note rien de plus. */
export async function markPayPaid(input: { coachId: string; payDate: string; expectedCents: number; paidOn: string; today: string }): Promise<Payment> {
  const { rows, all, rate } = await loadPaySources();
  const ledger = await getLedger();
  const payment = makePayment({ id: randomUUID(), coachId: input.coachId, payDate: input.payDate, paidOn: input.paidOn, at: new Date().toISOString(), lines: buildPayLines(input.coachId, input.today, rows, all, rate) });
  if (!payment) throw new PayChangedError("Cette paie est déjà notée payée. Recharge la page.");
  if (payment.cents !== input.expectedCents) throw new PayChangedError(`Le montant a changé : ${(payment.cents / 100).toLocaleString("fr-CA", { minimumFractionDigits: 2 })} $ maintenant. Rien n'a été noté : recharge la page et vérifie ton virement.`);
  // Le registre d'abord : sans lui, une heure de rapport à venir passerait pour payée.
  await saveLedger({ payments: [...ledger.payments, payment] });
  try {
    await setPaid(payment, true);
  } catch (e) {
    await saveLedger(ledger);
    throw e;
  }
  return payment;
}

/** Cliqué par erreur : ce versement est effacé et la paie redevient due. */
export async function undoPayment(id: string): Promise<Payment> {
  const ledger = await getLedger();
  const payment = ledger.payments.find((p) => p.id === id);
  if (!payment) throw new PayChangedError("Ce versement est déjà annulé. Recharge la page.");
  await setPaid(payment, false);
  await saveLedger({ payments: ledger.payments.filter((p) => p.id !== id) });
  return payment;
}

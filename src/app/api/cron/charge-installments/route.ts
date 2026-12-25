import { NextResponse } from "next/server";

import { cronGate } from "@/lib/cron-gate";
import { sendInstallmentPayLinkEmail, sendInstallmentReceiptEmail, sendInstallmentReminderEmail, sendPaymentPlanFailedEmail } from "@/lib/email";
import { installmentPayUrl } from "@/lib/installment-pay";
import { getPayableInstallment } from "@/lib/installment-pay-repo";
import { getInstallmentsNeedingReminder, markInstallmentReminderSent } from "@/lib/private-programs-repo";
import { getDueInstallments as getDueSeasonInstallments, markInstallmentFailed as markSeasonInstallmentFailed, markInstallmentPaid as markSeasonInstallmentPaid } from "@/lib/season-admin-repo";
import {
  getDueInstallments as getDueSessionProgramInstallments,
  markInstallmentFailed as markSessionProgramInstallmentFailed,
  markInstallmentPaid as markSessionProgramInstallmentPaid
} from "@/lib/session-programs-repo";
import {
  getDueInstallments as getDueSportEtudesInstallments,
  markInstallmentFailed as markSportEtudesInstallmentFailed,
  markInstallmentPaid as markSportEtudesInstallmentPaid
} from "@/lib/sport-etudes-repo";
import { getStripeClient } from "@/lib/stripe";
import { syncStripeLedger } from "@/lib/stripe-ledger-repo";

export const maxDuration = 300;

/** Prélève automatiquement les versements échus (saison Automne/Hiver +
 *  Sport-Études) sur la carte enregistrée à l'inscription. Déclenché
 *  quotidiennement par Vercel Cron (voir vercel.json, authentifié via
 *  CRON_SECRET) ; peut aussi être déclenché manuellement par un admin
 *  connecté (ex. pour vérifier/forcer un prélèvement sans attendre le cron). */
export async function GET(request: Request) {
  const gate = await cronGate(request, "charge-installments");
  if (!gate.ok) return gate.response;

  // Rappel (3 jours avant) pour les 2es versements des programmes privés garçons.
  let reminders = 0;
  try {
    for (const r of await getInstallmentsNeedingReminder()) {
      await sendInstallmentReminderEmail({ to: r.parent_email, parentName: r.parent_name, playerName: r.player_name, programName: r.program_name, amountCents: r.amount_cents, dueDate: r.due_date });
      await markInstallmentReminderSent(r.id);
      reminders++;
    }
  } catch (err) {
    console.error("Installment reminders failed", err);
  }

  const [seasonDue, sportEtudesDue, sessionProgramDue] = await Promise.all([
    getDueSeasonInstallments(),
    getDueSportEtudesInstallments(),
    getDueSessionProgramInstallments()
  ]);
  const due = [
    ...seasonDue.map((inst) => ({ ...inst, source: "season" as const })),
    ...sportEtudesDue.map((inst) => ({ ...inst, source: "sportetudes" as const })),
    ...sessionProgramDue.map((inst) => ({ ...inst, source: "sessionprogram" as const }))
  ];
  const stripe = getStripeClient();

  let succeeded = 0;
  let failed = 0;
  let skipped = 0;

  for (const inst of due) {
    if (!inst.stripe_customer_id || !inst.stripe_payment_method_id) {
      console.error("Installment missing customer/payment method, skipping", inst.id);
      skipped++;
      continue;
    }

    try {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: inst.amount_cents,
        currency: "cad",
        customer: inst.stripe_customer_id,
        payment_method: inst.stripe_payment_method_id,
        off_session: true,
        confirm: true,
        metadata: { installmentId: inst.id, sequenceNo: String(inst.sequence_no) }
      });

      if (paymentIntent.status !== "succeeded") {
        throw new Error(`Statut PaymentIntent inattendu : ${paymentIntent.status}`);
      }

      if (inst.source === "season") await markSeasonInstallmentPaid(inst.id, paymentIntent.id);
      else if (inst.source === "sportetudes") await markSportEtudesInstallmentPaid(inst.id, paymentIntent.id);
      else await markSessionProgramInstallmentPaid(inst.id, paymentIntent.id);
      succeeded++;

      void sendInstallmentReceiptEmail({
        to: inst.parent_email,
        parentName: inst.parent_name,
        amountCents: inst.amount_cents,
        installmentNumber: inst.sequence_no,
        installmentCount: inst.installment_count
      }).catch((err) => console.error("Unable to send installment receipt email", err));
    } catch (err) {
      failed++;
      console.error("Installment charge failed", inst.id, err);

      const { attemptCount, isFinal, wasFirstFailure } =
        inst.source === "season"
          ? await markSeasonInstallmentFailed(inst.id, inst.attempt_count)
          : inst.source === "sportetudes"
            ? await markSportEtudesInstallmentFailed(inst.id, inst.attempt_count)
            : await markSessionProgramInstallmentFailed(inst.id, inst.attempt_count);
      if (wasFirstFailure || isFinal) {
        void sendPaymentPlanFailedEmail({
          parentName: inst.parent_name,
          parentEmail: inst.parent_email,
          amountCents: inst.amount_cents,
          installmentNumber: inst.sequence_no,
          installmentCount: inst.installment_count,
          attemptNumber: attemptCount,
          finalAttempt: isFinal
        }).catch((emailErr) => console.error("Unable to send payment plan failed email", emailErr));
        // La famille reçoit aussi son lien pour payer avec une autre carte (JP, 18 nov. 2026).
        await getPayableInstallment(inst.source, inst.id)
          .then((p) =>
            p?.parentEmail
              ? sendInstallmentPayLinkEmail({ to: p.parentEmail, parentName: p.parentName, playerName: p.playerName, programName: p.programName, amountCents: p.amountCents, installmentNumber: p.sequenceNo, installmentCount: p.installmentCount, url: installmentPayUrl(inst.source, inst.id), finalAttempt: isFinal })
              : null
          )
          .catch((emailErr) => console.error("Unable to send installment pay link email", emailErr));
      }
    }
  }

  // Une fois les versements prélevés : frais, remboursements et dépôts relus dans Stripe (JP, 25 déc. 2026).
  const ledger = await syncStripeLedger().catch((e) => (console.error("mouvements Stripe", e), { error: e instanceof Error ? e.message : "erreur" }));
  return NextResponse.json({ processed: due.length, succeeded, failed, skipped, reminders, ledger });
}

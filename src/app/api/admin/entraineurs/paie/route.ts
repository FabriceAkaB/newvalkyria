import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { setEveningReminder } from "@/lib/evening-check-repo";
import { jsonError } from "@/lib/http";
import { saveBudgetSettings } from "@/lib/pay-budget-repo";
import { markPayPaid, PayChangedError, undoPayment } from "@/lib/pay-ledger-repo";

export const dynamic = "force-dynamic";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const cents = z.number().int().min(0).max(1_000_000_000).nullable();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("payer"), coachId: z.string().uuid(), payDate: day, expectedCents: z.number().int().min(1) }),
  z.object({ action: z.literal("annuler"), paymentId: z.string().uuid() }),
  z.object({ action: z.literal("budget"), potCents: cents.optional(), jpCents: cents, employerPct: z.number().min(0).max(100).nullable() }),
  z.object({ action: z.literal("rappel"), on: z.boolean() })
]);

/** Paie, admin seulement : noter une paie versée (le site ne verse rien), l'annuler, les réglages du budget paie et le
 *  rappel des rapports. */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  const jp = { actorRole: "admin", actorLabel: "JP" };
  try {
    const b = schema.parse(await request.json());
    if (b.action === "payer") {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
      const p = await markPayPaid({ coachId: b.coachId, payDate: b.payDate, expectedCents: b.expectedCents, paidOn: today, today });
      await logAudit({ ...jp, action: "coach_pay_marked_paid", entityType: "coach", entityId: p.coachId, entityLabel: `Paie du ${p.payDate}`, before: null, after: p });
      return NextResponse.json({ ok: true, cents: p.cents });
    }
    if (b.action === "annuler") {
      const p = await undoPayment(b.paymentId);
      await logAudit({ ...jp, action: "coach_pay_undo", entityType: "coach", entityId: p.coachId, entityLabel: `Paie du ${p.payDate}`, before: p, after: null });
    } else if (b.action === "budget") {
      const r = await saveBudgetSettings(b);
      await logAudit({ ...jp, action: "pay_budget", entityType: "app_settings", entityId: "budget_paie", entityLabel: "Budget paie", before: r.before, after: r.after });
    } else {
      await setEveningReminder(b.on);
      await logAudit({ ...jp, action: "report_reminder", entityType: "app_settings", entityId: "suivi_soir", entityLabel: "Rappel des rapports aux éducateurs", before: null, after: { on: b.on } });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Données invalides", 400);
    if (err instanceof PayChangedError) return jsonError(err.message, 409);
    return jsonError(err instanceof Error ? err.message : "Erreur", 500);
  }
}

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { investTotals } from "@/lib/ceo-invest";
import { saveInvest } from "@/lib/ceo-invest-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({ plan: z.record(z.string(), z.unknown()) });

/** Investir sur soi, admin seulement. Le site note une formation payée ; il ne paie jamais rien. */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  try {
    const plan = await saveInvest(schema.parse(await request.json()).plan);
    await logAudit({ actorRole: "admin", actorLabel: "JP", action: "ceo_invest_save", entityType: "app_settings", entityId: "investissement_pdg", entityLabel: "Investir sur moi", before: null, after: { plannedCents: investTotals(plan).plannedCents } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Données invalides" : e instanceof Error ? e.message : "Erreur", 400);
  }
}

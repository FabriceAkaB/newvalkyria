import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { saveBonusTiers, setBonusPaid } from "@/lib/coach-bonus-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const cents = z.number().int().min(0).max(10_000_000);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("tiers"), tiers: z.array(z.object({ helps: z.number().int().min(1).max(100_000), cents: cents.nullable() })).min(1).max(6) }),
  z.object({ action: z.literal("paid"), seasonId: z.string().min(1).max(60), coachId: z.string().uuid(), cents: cents.nullable() })
]);

/** Bonus des coachs, admin seulement : le barème et « versé » (noté, jamais versé par le site). */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "tiers") {
      const r = await saveBonusTiers(b.tiers);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "coach_bonus_tiers", entityType: "app_settings", entityId: "bonus_coachs", entityLabel: "Barème du bonus des coachs", before: r.before, after: r.after });
    } else {
      await setBonusPaid(b.seasonId, b.coachId, b.cents);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "coach_bonus_paid", entityType: "coach", entityId: b.coachId, entityLabel: "Bonus de saison", before: null, after: { seasonId: b.seasonId, cents: b.cents } });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 400);
  }
}

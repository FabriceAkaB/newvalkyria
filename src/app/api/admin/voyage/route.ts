import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { saveTrip } from "@/lib/trip-plan-repo";

export const dynamic = "force-dynamic";

const schema = z.object({ plan: z.record(z.string(), z.unknown()) });

/** Voyage 2028, admin seulement : enregistre le plan (les totaux sont toujours recalculés à la lecture). */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  try {
    await saveTrip(schema.parse(await request.json()).plan);
    await logAudit({ actorRole: "admin", actorLabel: "JP", action: "trip_plan_save", entityType: "app_settings", entityId: "voyage_2028", entityLabel: "Voyage 2028", before: null, after: null });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Données invalides" : e instanceof Error ? e.message : "Erreur", 400);
  }
}

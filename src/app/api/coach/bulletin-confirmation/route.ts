import { NextResponse } from "next/server";

import { getAdminCoachId } from "@/lib/admin-my-practices";
import { logAudit } from "@/lib/audit-repo";
import { setBulletinConfirmed } from "@/lib/bulletin-gate-repo";
import { getCurrentCoachId } from "@/lib/coach-auth";
import { jsonError } from "@/lib/http";

/** JP confirme un bulletin retenu (ou le retire) : il est remis à sa famille, derrière le sondage de 2 minutes. */
export async function POST(request: Request) {
  const [coachId, adminCoachId] = await Promise.all([getCurrentCoachId(), getAdminCoachId()]);
  if (!coachId || !adminCoachId || coachId !== adminCoachId) return jsonError("Seul JP confirme les bulletins.", 403);
  const b = (await request.json().catch(() => null)) as { registrationId?: string; period?: string; confirmed?: boolean } | null;
  if (!b?.registrationId || (b.period !== "mi-saison" && b.period !== "fin-saison") || typeof b.confirmed !== "boolean") return jsonError("Paramètres invalides", 400);
  await setBulletinConfirmed(b.registrationId, b.period, b.confirmed);
  await logAudit({ actorRole: "admin", actorLabel: "JP (portail)", action: b.confirmed ? "bulletin_confirme" : "bulletin_retire", entityType: "registration", entityId: b.registrationId, after: { period: b.period } }).catch(() => undefined);
  return NextResponse.json({ ok: true });
}

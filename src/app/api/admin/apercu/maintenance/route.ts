import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { isMaintenanceSection } from "@/lib/family-maintenance";
import { setFamilyMaintenance } from "@/lib/family-maintenance-repo";
import { jsonError } from "@/lib/http";

/** Met une section de l'espace famille en maintenance, ou la rouvre (JP ou la gérante). */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as { section?: unknown; on?: unknown } | null;
  if (!isMaintenanceSection(b?.section) || typeof b?.on !== "boolean") return jsonError("Paramètres invalides", 400);
  try {
    const now = await setFamilyMaintenance(b.section, b.on);
    const role = (await getCurrentAdminRole()) ?? "admin";
    await logAudit({ actorRole: role, actorLabel: role, action: "family_maintenance", entityType: "espace_famille", entityId: b.section, after: { maintenance: b.on } });
    return NextResponse.json({ ok: true, sections: [...now] });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

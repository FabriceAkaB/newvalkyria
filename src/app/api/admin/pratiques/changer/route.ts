import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { replacePractices, restorePractice } from "@/lib/practice-replace-repo";

/** Changer une pratique (nouvelles diapos, pour une ou plusieurs pratiques) ou remettre l'ancienne. Admin seulement. */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as { action?: string; activityIds?: unknown; activityId?: string; at?: string; path?: string; fileName?: string; plan?: string } | null;
  try {
    if (b?.action === "remplacer") {
      const ids = Array.isArray(b.activityIds) ? b.activityIds.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
      const out = await replacePractices({ activityIds: ids, path: String(b.path ?? ""), fileName: String(b.fileName ?? "pratique.pdf").slice(0, 200), plan: b.plan === "garder" ? "garder" : "vider", by: "JP" });
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "practice_replaced", entityType: "coach_activity", entityId: ids[0], entityLabel: `${out.changed} pratique(s) changée(s) : ${b.fileName ?? ""}`, after: { ids } }).catch(() => null);
      return NextResponse.json({ ok: true, ...out });
    }
    if (b?.action === "restaurer" && b.activityId && b.at) {
      await restorePractice(b.activityId, b.at, "JP");
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "practice_restored", entityType: "coach_activity", entityId: b.activityId, entityLabel: `Version du ${b.at}` }).catch(() => null);
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 422);
  }
  return jsonError("Action inconnue", 400);
}

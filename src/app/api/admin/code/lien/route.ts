import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { sendGerantePasswordLink } from "@/lib/admin-password-link-repo";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";

/** JP envoie à la gérante le lien pour choisir son mot de passe (admin seulement). */
export async function POST() {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  try {
    const r = await sendGerantePasswordLink();
    await logAudit({ actorRole: "admin", actorLabel: "JP", action: "access_link_sent", entityType: "app_settings", entityId: "admin_password_link", entityLabel: "Lien de mot de passe envoyé à la gérante" }).catch(() => null);
    return NextResponse.json({ ok: true, ...r });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 422);
  }
}

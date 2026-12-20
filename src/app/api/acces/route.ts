import { NextResponse } from "next/server";

import { ADMIN_COOKIE_NAME, ADMIN_SESSION_TTL_SECONDS, createAdminSession } from "@/lib/admin-auth";
import { consumePasswordLink } from "@/lib/admin-password-link-repo";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { clientIp, loginBlocked, recordLogin, sessionCookie } from "@/lib/login-guard";

/** La gérante choisit son mot de passe avec le lien reçu, puis entre directement dans l'admin. */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { token?: unknown; password?: unknown } | null;
  if (typeof b?.token !== "string" || typeof b.password !== "string") return jsonError("Paramètres invalides", 400);
  const ip = clientIp(request);
  if (await loginBlocked("acces-lien", ip, null)) return jsonError("Trop d'essais : réessaie dans 15 minutes.", 429);
  const problem = await consumePasswordLink(b.token, b.password);
  await recordLogin("acces-lien", ip, null, !problem);
  if (problem) return jsonError(problem, 422);
  await logAudit({ actorRole: "gerante", actorLabel: "Christine", action: "access_code_changed", entityType: "app_settings", entityId: "admin_password_hashes", entityLabel: "Code gerante changé par son lien" }).catch(() => null);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, await createAdminSession("gerante"), sessionCookie(ADMIN_SESSION_TTL_SECONDS));
  return response;
}

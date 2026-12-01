import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { clientIp, loginBlocked, recordLogin, sessionCookie } from "@/lib/login-guard";
import { getParentUserId, PARENT_COOKIE_MAX_AGE, PARENT_COOKIE_NAME } from "@/lib/parent-auth";
import { changeParentPassword, consumeParentReset } from "@/lib/parent-password-repo";
import { createParentSession } from "@/lib/parent-repo";

/** Choisir son mot de passe avec le lien reçu (`token`), ou le changer dans Mon compte (`current`). Les autres
 *  connexions sont fermées ; celle-ci est renouvelée. */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { token?: unknown; password?: unknown; current?: unknown } | null;
  if (typeof b?.password !== "string" || b.password.length > 200) return jsonError("Mot de passe requis.", 400);
  let userId: string;
  if (typeof b.token === "string") {
    const r = await consumeParentReset(b.token, b.password);
    if ("error" in r) return jsonError(r.error, 422);
    userId = r.userId;
  } else {
    const me = await getParentUserId();
    if (!me) return jsonError("Connectez-vous d'abord.", 401);
    const ip = clientIp(request);
    if (await loginBlocked("famille-mdp", ip, me)) return jsonError("Trop de tentatives : réessayez dans 15 minutes.", 429);
    const problem = await changeParentPassword(me, typeof b.current === "string" ? b.current : "", b.password).catch((e) => (e instanceof Error ? e.message : "Erreur"));
    await recordLogin("famille-mdp", ip, me, !problem);
    if (problem) return jsonError(problem, 422);
    userId = me;
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PARENT_COOKIE_NAME, await createParentSession(userId), sessionCookie(PARENT_COOKIE_MAX_AGE));
  return res;
}

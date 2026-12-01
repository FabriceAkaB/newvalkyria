import { NextResponse } from "next/server";

import { clientIp, loginBlocked, recordLogin } from "@/lib/login-guard";
import { sendParentReset } from "@/lib/parent-password-repo";

/** « Mot de passe oublié » : répond toujours pareil (on ne dit jamais si un compte existe). */
export async function POST(request: Request) {
  const { email } = ((await request.json().catch(() => null)) ?? {}) as { email?: unknown };
  const ip = clientIp(request);
  if (typeof email !== "string" || !email.includes("@") || email.length > 200 || (await loginBlocked("famille-oubli", ip, email))) return NextResponse.json({ ok: true });
  await recordLogin("famille-oubli", ip, email, false);
  await sendParentReset(email).catch((e) => console.error("Mot de passe oublié (famille)", e));
  return NextResponse.json({ ok: true });
}

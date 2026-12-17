import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { updateBirthdayMessage } from "@/lib/birthday-messages-repo";

/** Messages d'anniversaire : modifier le texte (figé ensuite), le remettre automatique ou le mettre en pause (admin et gérante). */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; subject?: unknown; body?: unknown; paused?: unknown; reset?: unknown } | null;
  if (!body || typeof body.id !== "string") return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  try {
    const role = await getCurrentAdminRole();
    await updateBirthdayMessage(
      body.id,
      {
        subject: typeof body.subject === "string" ? body.subject : undefined,
        body: typeof body.body === "string" ? body.body : undefined,
        paused: typeof body.paused === "boolean" ? body.paused : undefined,
        reset: body.reset === true
      },
      role === "gerante" ? "Christine" : "JP"
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur." }, { status: 400 });
  }
}

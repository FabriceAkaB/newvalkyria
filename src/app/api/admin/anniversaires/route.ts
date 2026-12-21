import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { updateBirthdayMessage } from "@/lib/birthday-messages-repo";
import { markParty, savePartySettings, setCoachBirthday } from "@/lib/birthday-party-repo";

/** Messages d'anniversaire : modifier le texte (figé ensuite), le remettre automatique ou le mettre en pause (admin et gérante). */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { action?: unknown; settings?: unknown; birthday?: unknown; cakeOrdered?: unknown; celebrated?: unknown; id?: unknown; subject?: unknown; body?: unknown; paused?: unknown; reset?: unknown } | null;
  // La fête à la pratique (JP, 20 déc. 2026) : réglages, gâteau commandé ou fille fêtée, anniversaire d'un éducateur.
  if (body?.action) {
    try {
      if (body.action === "settings") await savePartySettings(body.settings);
      else if (body.action === "mark" && typeof body.id === "string") {
        await markParty(body.id, { cakeOrdered: typeof body.cakeOrdered === "boolean" ? body.cakeOrdered : undefined, celebrated: typeof body.celebrated === "boolean" ? body.celebrated : undefined });
      } else if (body.action === "coach" && typeof body.id === "string" && (body.birthday === null || /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(body.birthday)))) {
        await setCoachBirthday(body.id, body.birthday as string | null);
      } else return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
      return NextResponse.json({ ok: true });
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur." }, { status: 400 });
    }
  }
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

import { NextResponse } from "next/server";

import { savePartyChoice } from "@/lib/birthday-party-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Le parent choisit à quelle pratique on fête sa fille (lien personnel du courriel). */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const body = (await request.json().catch(() => null)) as { practiceId?: unknown; note?: unknown } | null;
  if (!body || !(body.practiceId === null || typeof body.practiceId === "string")) return jsonError("Choisissez un jour.", 400);
  try {
    const r = await savePartyChoice(token, { practiceId: body.practiceId, note: typeof body.note === "string" ? body.note : "" });
    return r.ok ? NextResponse.json({ ok: true }) : jsonError(r.error, 400);
  } catch (e) {
    console.error("fête, choix du parent", e instanceof Error ? e.message : e);
    return jsonError("Votre réponse n'a pas pu être enregistrée. Réessayez dans un instant.", 500);
  }
}

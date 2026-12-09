import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { confirmTrialByToken } from "@/lib/trial-schedule-repo";

export const dynamic = "force-dynamic";

/** La famille confirme la présence de sa fille à l'essai (lien personnel du courriel). */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await confirmTrialByToken(token);
  if (!r.ok) return jsonError("Lien invalide ou essai annulé.", 404);
  return NextResponse.json({ ok: true, already: Boolean(r.already) });
}

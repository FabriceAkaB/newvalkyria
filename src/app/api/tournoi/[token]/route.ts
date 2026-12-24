import { NextResponse } from "next/server";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { parseScore } from "@/lib/hosted-tournament";
import { getFollow, getScoring, putScore } from "@/lib/hosted-tournament-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
const isAdmin = async () => ["admin", "gerante"].includes((await getCurrentAdminRole()) ?? "");

/** Le tournoi tel qu'il est maintenant : lien des parents, ou lien d'une table (?table=1). */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = new URL(request.url).searchParams.has("table") ? (await getScoring(token, await isAdmin()))?.view : await getFollow(token, await isAdmin());
  return view ? NextResponse.json(view, { headers: { "Cache-Control": "no-store" } }) : jsonError("Cette page n'est pas ouverte.", 404);
}
/** Une table envoie un score. Le lien ne permet rien d'autre. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const s = await getScoring((await params).token, await isAdmin());
    if (!s) return jsonError("Lien inconnu.", 404);
    if (!s.openNow) return jsonError("Le pointage ouvre la veille du tournoi.", 403);
    const b = (await request.json()) as { matchId?: unknown; score?: unknown; by?: unknown };
    const score = parseScore(b.score);
    if (!score) return jsonError("Score invalide.", 422);
    await putScore(s.rec, String(b.matchId ?? ""), score, `Table${typeof b.by === "string" && b.by.trim() ? ` : ${b.by.trim()}` : ""}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Erreur", 422);
  }
}

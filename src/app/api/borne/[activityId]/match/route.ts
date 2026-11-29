import { jsonError } from "@/lib/http";
import { getMatchGame, getMatchKioskContext, resetMatchGame, saveMatchGame } from "@/lib/match-game-repo";
import { checkKioskKey } from "@/lib/survey-kiosk";

export const dynamic = "force-dynamic";

/** Gestion du match sur la borne (code de la borne) : ouverte avec la clé du match, sans connexion. */
async function handle(request: Request, activityId: string) {
  const url = new URL(request.url);
  const body = request.method === "GET" || request.method === "DELETE" ? null : await request.json().catch(() => null);
  const cle = url.searchParams.get("cle") ?? (body as { cle?: unknown } | null)?.cle;
  if (!checkKioskKey(activityId, cle)) return jsonError("Lien invalide", 403);
  try {
    if (request.method === "GET" && url.searchParams.get("seul") === "partie") return Response.json({ game: await getMatchGame(activityId) });
    if (request.method === "GET") {
      const ctx = await getMatchKioskContext(activityId);
      return ctx ? Response.json({ context: ctx }) : jsonError("Match introuvable", 404);
    }
    if (request.method === "DELETE") {
      await resetMatchGame(activityId);
      return Response.json({ ok: true });
    }
    return Response.json(await saveMatchGame(activityId, body, "Borne"));
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 422);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  return handle(request, (await params).activityId);
}
export async function PUT(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  return handle(request, (await params).activityId);
}
export async function DELETE(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  return handle(request, (await params).activityId);
}

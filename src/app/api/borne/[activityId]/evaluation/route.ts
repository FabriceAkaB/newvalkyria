import { jsonError } from "@/lib/http";
import { saveKioskEvaluation } from "@/lib/match-game-repo";
import { checkKioskKey } from "@/lib/survey-kiosk";

export const dynamic = "force-dynamic";

/** Évaluation du match sur la borne : l'éducateur choisit son nom, puis chaque fiche (gardée sur l'appareil hors
 *  réseau) arrive ici avec la clé du match. Même fiche en 10 points que le portail (match_player_evaluations). */
export async function POST(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  const { activityId } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const cle = new URL(request.url).searchParams.get("cle") ?? body?.cle;
  if (!checkKioskKey(activityId, cle)) return jsonError("Lien invalide", 403);
  try {
    const problem = await saveKioskEvaluation(activityId, body);
    return problem ? jsonError(problem, 422) : Response.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

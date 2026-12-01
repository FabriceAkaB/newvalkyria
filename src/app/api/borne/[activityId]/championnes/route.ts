import { handleChampions } from "@/lib/champions-request";
import { jsonError } from "@/lib/http";
import { checkKioskKey } from "@/lib/survey-kiosk";

export const dynamic = "force-dynamic";

/** Gagnantes du jour sur la borne : ouvert avec la clé de la pratique, sans connexion. */
async function handle(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  const { activityId } = await params;
  if (!checkKioskKey(activityId, new URL(request.url).searchParams.get("cle"))) return jsonError("Lien invalide", 403);
  return handleChampions(request, activityId, null);
}
export { handle as GET, handle as POST, handle as DELETE };

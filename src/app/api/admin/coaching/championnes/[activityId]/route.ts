import { isAdminRequest } from "@/lib/admin-auth";
import { handleChampions } from "@/lib/champions-request";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Gagnantes d'une pratique, même ancienne, depuis l'admin (admin et gérante). */
async function handle(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  if (!(await isAdminRequest())) return jsonError("Non autorisé", 401);
  const { activityId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(activityId)) return jsonError("Pratique introuvable", 404);
  return handleChampions(request, activityId, null);
}
export { handle as GET, handle as POST, handle as DELETE };

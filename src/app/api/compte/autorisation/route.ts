import { NextResponse } from "next/server";

import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { getParentUserId } from "@/lib/parent-auth";
import { getFamilyRegistrations, getVerifiedParentEmail } from "@/lib/parent-repo";
import { setImageConsent } from "@/lib/players-repo";

/** Autorisation photo et vidéo d'une fille de la famille (droit à l'image, Loi 25) : oui ou non, modifiable en tout
 *  temps. Courriel confirmé exigé ; la réponse et sa date sont gardées, et notées au journal. */
export async function POST(request: Request) {
  const userId = await getParentUserId();
  if (!userId) return jsonError("Connectez-vous d'abord.", 401);
  const email = await getVerifiedParentEmail(userId);
  if (!email) return jsonError("Confirmez d'abord votre courriel.", 403);
  const b = (await request.json().catch(() => null)) as { registrationId?: unknown; consent?: unknown } | null;
  if (typeof b?.registrationId !== "string" || typeof b.consent !== "boolean") return jsonError("Paramètres invalides", 400);
  const girl = (await getFamilyRegistrations(userId)).find((f) => f.registrationId === b.registrationId);
  if (!girl?.playerId) return jsonError("Cette joueuse n'est pas reliée à votre compte.", 403);
  await setImageConsent(girl.playerId, b.consent);
  await logAudit({ actorRole: "parent", actorLabel: email, action: "image_consent", entityType: "players", entityId: girl.playerId, entityLabel: `${girl.firstName} ${girl.lastName}`, after: { image_consent: b.consent } }).catch(() => null);
  return NextResponse.json({ ok: true });
}

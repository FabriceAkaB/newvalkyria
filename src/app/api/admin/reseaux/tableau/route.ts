import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { applyWinner, linkPost, saveReferenceUsernames, syncConnectionTasks, syncSocial } from "@/lib/social-board-repo";
import { disconnect, saveAppKeys } from "@/lib/social-connect";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const connection = z.enum(["meta", "youtube", "tiktok"]);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh") }),
  z.object({ action: z.literal("link"), postId: z.number().int().positive(), planRowId: z.string().uuid().nullable() }),
  z.object({ action: z.literal("winner"), planRowId: z.string().uuid(), monday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("references"), usernames: z.string().max(1000) }),
  // Clés de l'application et débranchement : admin seulement (ce sont des secrets).
  z.object({ action: z.literal("keys"), id: connection, appId: z.string().trim().min(4).max(200), appSecret: z.string().trim().min(8).max(300) }),
  z.object({ action: z.literal("disconnect"), id: connection, forgetKeys: z.boolean() })
]);

/** Tableau de bord du contenu : actualiser maintenant, relier une publication au calendrier, inscrire le crochet
 *  gagnant dans les reprises, comptes de référence (admin et gérante) ; clés des apps et débranchement (admin). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Gérante";
  try {
    const body = schema.parse(await request.json());
    if ((body.action === "keys" || body.action === "disconnect") && role !== "admin") return jsonError("Réservé à JP", 403);
    switch (body.action) {
      case "refresh":
        return NextResponse.json({ ok: true, report: await syncSocial() });
      case "link":
        await linkPost(body.postId, body.planRowId);
        break;
      case "winner": {
        const filled = await applyWinner(body.planRowId, body.monday);
        return NextResponse.json({ ok: true, filled });
      }
      case "references":
        return NextResponse.json({ ok: true, usernames: await saveReferenceUsernames(body.usernames) });
      case "keys":
        await saveAppKeys(body.id, body.appId, body.appSecret);
        await logAudit({ actorRole: role, actorLabel: by, action: "reseau_cles", entityType: "app_settings", entityId: `reseau_${body.id}`, entityLabel: `Clés de l'app ${body.id} entrées (chiffrées)` }).catch(() => null);
        break;
      case "disconnect":
        await disconnect(body.id, body.forgetKeys);
        await logAudit({ actorRole: role, actorLabel: by, action: "reseau_debranche", entityType: "app_settings", entityId: `reseau_${body.id}`, entityLabel: `Réseau ${body.id} débranché` }).catch(() => null);
        await syncConnectionTasks().catch(() => undefined);
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides");
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

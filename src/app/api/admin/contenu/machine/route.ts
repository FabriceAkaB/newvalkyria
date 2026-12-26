import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { planWeek, savePieces } from "@/lib/media-machine-repo";

export const dynamic = "force-dynamic";

const account = z.enum(["newvalkyria", "jpcoach"]);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pieces"), account, pieces: z.object({ hooks: z.array(z.object({ level: z.number().int().min(1).max(3), text: z.string().max(400) })).max(300), bodies: z.array(z.string().max(400)).max(20), calls: z.array(z.string().max(400)).max(12) }) }),
  z.object({ action: z.literal("semaine"), account })
]);

/** La machine : garder les pièces de tournage, et mettre une semaine de vidéos au calendrier. Rien n'est publié ici. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.account === "jpcoach" && role !== "admin") return jsonError("Seul JP gère JP Coach.", 403);
    if (b.action === "pieces") return NextResponse.json({ ok: true, pieces: await savePieces(b.account, b.pieces) });
    const added = await planWeek(b.account);
    await logAudit({ actorRole: role, actorLabel: role === "admin" ? "JP" : "Gérante", action: "content_machine_week", entityType: "jp_video_shoots", entityId: b.account, entityLabel: `La machine : ${added} vidéos ajoutées au calendrier` }).catch(() => null);
    return NextResponse.json({ ok: true, added });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Vérifie ce que tu as écrit.", 400);
    console.error("machine", e);
    return jsonError("Ça n'a pas fonctionné. Réessaie dans un instant.", 500);
  }
}

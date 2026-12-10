import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { awardFriendPoints, previewAnnouncement, saveEdition, validateEdition } from "@/lib/bring-a-friend-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), n: z.number().int(), announce: DAY.optional(), from: DAY.optional(), to: DAY.optional(), maxPerGroup: z.number().int().min(1).max(10).optional(), closedIds: z.array(z.string().uuid()).max(200).optional() }),
  z.object({ action: z.literal("preview"), n: z.number().int() }),
  z.object({ action: z.literal("validate"), n: z.number().int() }),
  z.object({ action: z.literal("points"), n: z.number().int(), registrationId: z.string().uuid(), step: z.enum(["essai", "inscrite"]) })
]);

/** Amène ton amie : réglages (admin et gérante), aperçu de l'annonce, validation (JP seulement : programme un
 *  courriel par famille inscrite, Christine en copie) et points de la joueuse qui a amené son amie. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Gérante";
  try {
    const b = schema.parse(await request.json());
    if (b.action === "save") {
      const { action: _a, n, ...patch } = b;
      return NextResponse.json({ ok: true, edition: await saveEdition(n, patch) });
    }
    if (b.action === "preview") return NextResponse.json({ ok: true, preview: await previewAnnouncement(b.n) });
    if (b.action === "validate") {
      if (role !== "admin") return jsonError("Réservé à JP", 403);
      const r = await validateEdition(b.n, by);
      await logAudit({ actorRole: role, actorLabel: by, action: "amene_ton_amie_valide", entityType: "app_settings", entityId: `amene_ton_amie:${b.n}`, entityLabel: `${r.scheduled} courriels programmés pour le ${r.sendAt.slice(0, 10)}` }).catch(() => null);
      return NextResponse.json({ ok: true, ...r });
    }
    return NextResponse.json({ ok: true, points: await awardFriendPoints(b.n, b.registrationId, b.step) });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Requête invalide", 400);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

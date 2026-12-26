import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { deleteContact, setContactsStatus } from "@/lib/jp-hub-repo";

export const dynamic = "force-dynamic";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), ids: z.array(z.string().uuid()).min(1).max(500), status: z.enum(["nouveau", "contacte"]) }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() })
]);

/** Les personnes de la page de JP Coach : JP seulement. */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Réservé à JP", 403);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "status") await setContactsStatus(b.ids, b.status);
    else {
      const { segment } = await deleteContact(b.id);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "jp_contact_efface", entityType: "jp_coach_contacts", entityId: b.id, entityLabel: `Personne effacée de la liste « ${segment} »` }).catch(() => null);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides");
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

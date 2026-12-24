import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { cancelWishes, removeThanksPhoto, saveThanksPhoto, saveVenueContact, scheduleWishes } from "@/lib/courtesy-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const kind = z.enum(["fetes", "annee"]);
const group = z.enum(["familles", "coachs", "bureau", "terrains", "commanditaires", "clubs", "arbitres"]);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("venue"), id: z.string().uuid(), contactName: z.string().max(120), contactEmail: z.union([z.literal(""), z.string().trim().email("Courriel invalide")]), endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }),
  z.object({ action: z.literal("wishes"), kind, group, emails: z.array(z.string().max(200)).min(1, "Cochez au moins une personne.").max(500), subject: z.string().trim().min(3).max(200), body: z.string().trim().min(20).max(4000), sendAt: z.string().datetime({ offset: true }) }),
  z.object({ action: z.literal("wishes-cancel"), kind, group }),
  z.object({ action: z.literal("photo"), data: z.string().max(4_000_000), consent: z.boolean() }),
  z.object({ action: z.literal("photo-remove") })
]);

/** Courtoisie (JP, 20 déc. 2026) : contacts des terrains et photo du merci (admin et gérante) ; les vœux à toute une
 *  liste partent seulement quand JP les valide. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "venue") await saveVenueContact(b.id, b);
    else if (b.action === "photo") {
      const m = b.data.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return jsonError("Image invalide", 400);
      await saveThanksPhoto(Buffer.from(m[1], "base64"), b.consent);
    } else if (b.action === "photo-remove") await removeThanksPhoto();
    else if (role !== "admin") return jsonError("Seul JP valide un envoi à toute une liste.", 401);
    else if (b.action === "wishes-cancel") await cancelWishes(b.kind, b.group);
    else {
      const count = await scheduleWishes(b);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "wishes_scheduled", entityType: "scheduled_emails", entityId: `${b.kind}:${b.group}`, entityLabel: b.subject, before: null, after: { count, sendAt: b.sendAt } });
      return NextResponse.json({ ok: true, count });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(err.issues[0]?.message ?? "Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 400);
  }
}

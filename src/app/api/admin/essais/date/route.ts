import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { getTrialChoices, previewTrial, scheduleTrial } from "@/lib/trial-schedule-repo";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const schema = z.object({
  action: z.enum(["preview", "send", "save"]),
  registrationId: z.string().regex(UUID),
  activityId: z.string().regex(UUID)
});

/** Activités proposées pour l'essai d'une fille (les pratiques et matchs de son année d'abord). */
export async function GET(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  const id = new URL(request.url).searchParams.get("registrationId") ?? "";
  if (!UUID.test(id)) return jsonError("Essai introuvable", 400);
  try {
    return NextResponse.json(await getTrialChoices(id));
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

/** Date d'essai : `preview` montre le courriel, `send` enregistre et l'envoie (après la confirmation de l'admin),
 *  `save` enregistre sans courriel (famille déjà prévenue). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "preview") return NextResponse.json({ ok: true, preview: await previewTrial(b.registrationId, b.activityId) });
    const actor = role === "admin" ? "JP" : "Gérante";
    const r = await scheduleTrial({ registrationId: b.registrationId, activityId: b.activityId, actor, send: b.action === "send" });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Paramètres invalides", 400);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

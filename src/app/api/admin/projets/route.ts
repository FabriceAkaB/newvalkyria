import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { MANUAL_REQUIREMENTS } from "@/lib/finance-officer";
import { setScenarioCheck } from "@/lib/launch-scenarios-repo";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.literal("requis"), scenarioId: z.string().uuid(), requirement: z.enum(MANUAL_REQUIREMENTS.map((r) => r.key) as [string, ...string[]]), done: z.boolean() });

/** Conditions cochées à la main par le responsable financier. (« Chiffrer » mène maintenant à une nouvelle fiche
 *  /admin/lancement/projet?projet=<clé>, et « On y va » dans la fiche remplace « Mettre dans mon agenda ».) */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Accès réservé à l'administrateur.", 403);
  try {
    const body = schema.parse(await request.json());
    await setScenarioCheck(body.scenarioId, body.requirement, body.done);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Demande invalide.", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 400);
  }
}

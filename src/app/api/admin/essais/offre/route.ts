import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { createTrialOffer, getTrialOfferContext } from "@/lib/trial-offer-repo";

const UUID = /^[0-9a-f-]{36}$/i;

/** Offre d'après l'essai : lire ce qu'il faut pour la préparer (GET ?id=), puis créer le lien et les messages (POST). */
export async function GET(request: Request) {
  if (!(await getCurrentAdminRole())) return jsonError("Non autorisé", 401);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!UUID.test(id)) return jsonError("Paramètres invalides", 400);
  try {
    return NextResponse.json(await getTrialOfferContext(id));
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

const schema = z.object({
  registrationId: z.string().regex(UUID),
  program: z.enum(["TV", "SV", "NV", "TVA", "SVA", "TVD"]),
  slotId: z.string().max(20),
  passed: z.number().int().min(0).max(100),
  coachNote: z.string().max(600).nullable().optional()
});

export async function POST(request: Request) {
  if (!(await getCurrentAdminRole())) return jsonError("Non autorisé", 401);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Paramètres invalides", 400);
  try {
    return NextResponse.json({ ok: true, ...(await createTrialOffer(parsed.data)) });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

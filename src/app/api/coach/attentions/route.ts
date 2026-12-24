import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { addAttention } from "@/lib/attentions-repo";
import { getCurrentCoachId } from "@/lib/coach-auth";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.object({ player: z.string().trim().min(2).max(120), what: z.string().trim().min(2).max(160), why: z.string().trim().min(5).max(400), cents: z.number().int().min(1).max(100_000) });

/** Un responsable de terrain note une petite attention ; son droit et le budget se vérifient dans `addAttention`. */
export async function POST(request: Request) {
  const coachId = await getCurrentCoachId();
  if (!coachId) return jsonError("Non autorisé", 401);
  try {
    return NextResponse.json({ ok: true, status: await addAttention(coachId, schema.parse(await request.json())) });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Écris pour qui, quoi, pourquoi et combien.", 400);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

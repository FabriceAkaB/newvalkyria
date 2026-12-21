import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentCoachId } from "@/lib/coach-auth";
import { jsonError } from "@/lib/http";
import { addCareUpdate, releaseCare, saveCare, takeCare } from "@/lib/player-care-repo";

export const dynamic = "force-dynamic";

const t = z.string().max(600);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("take"), registrationId: z.string().uuid() }),
  z.object({ action: z.literal("save"), id: z.string().uuid(), goals: t, wantsToWork: t, wouldLike: t, myPlan: t }),
  z.object({ action: z.literal("update"), id: z.string().uuid(), text: t }),
  z.object({ action: z.literal("release"), id: z.string().uuid() })
]);

/** Joueuses prises en charge : un coach n'écrit que sur les siennes. */
export async function POST(request: Request) {
  const coachId = await getCurrentCoachId();
  if (!coachId) return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "take") await takeCare(coachId, b.registrationId);
    else if (b.action === "save") await saveCare(coachId, b.id, b);
    else if (b.action === "update") await addCareUpdate(coachId, b.id, b.text);
    else await releaseCare(coachId, b.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 400);
  }
}

import { NextResponse } from "next/server";

import { getConsultantId } from "@/lib/coach-auth";
import { readReview } from "@/lib/consultant-core";
import { getConsultantActivity, saveReview } from "@/lib/consultant-repo";
import { jsonError } from "@/lib/http";

/** La seule chose que le consultant écrit : ses propres analyses (l'activité, ou une joueuse). Rangées à part : jamais
 *  dans les évaluations des éducateurs, les présences, le bulletin ni la paie. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const coachId = await getConsultantId();
  if (!coachId) return jsonError("Non autorisé", 401);
  const { id } = await params;
  const activity = await getConsultantActivity(id);
  if (!activity) return jsonError("Activité introuvable", 404);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // La fiche de match offre « Absente » : le consultant ne touche pas aux présences.
  if (body?.present === false) return NextResponse.json({ ok: true });
  const review = readReview(body, activity.isMatch ? "match" : "pratique");
  if (!review) return jsonError("Écris au moins une observation ou une note.", 400);
  try {
    await saveReview(coachId, id, review);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 422);
  }
}

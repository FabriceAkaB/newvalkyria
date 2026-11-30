import { NextResponse } from "next/server";

import { getCurrentCoachId } from "@/lib/coach-auth";
import { getCoachActivityAccess } from "@/lib/coach-portal-repo";
import { getCoach } from "@/lib/coaches-repo";
import { jsonError } from "@/lib/http";
import { isSkipReason } from "@/lib/survey-skip";
import { cancelSurveySkip, declareSurveySkip, getSurveySkip } from "@/lib/survey-skip-repo";

/** « Le sondage n'a pas pu être complété », déclaré par un éducateur : JP accepte ensuite dans l'admin. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const coachId = await getCurrentCoachId();
  if (!coachId) return jsonError("Non autorisé", 401);
  const { id } = await params;
  if (!(await getCoachActivityAccess(coachId, id))) return jsonError("Activité introuvable", 404);
  return NextResponse.json(await getSurveySkip(id));
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const coachId = await getCurrentCoachId();
  if (!coachId) return jsonError("Non autorisé", 401);
  const { id } = await params;
  if (!(await getCoachActivityAccess(coachId, id))) return jsonError("Activité introuvable", 404);
  const body = (await request.json().catch(() => null)) as { action?: unknown; reason?: unknown; note?: unknown } | null;
  try {
    if (body?.action === "annuler") {
      if ((await getSurveySkip(id)).skip?.approved) return jsonError("Déjà accepté par JP : demande-lui de l'annuler.", 400);
      return NextResponse.json(await cancelSurveySkip(id));
    }
    if (body?.action !== "declarer" || !isSkipReason(body.reason)) return jsonError("Choisis une raison.", 400);
    const coach = await getCoach(coachId);
    return NextResponse.json(await declareSurveySkip(id, { reason: body.reason, note: typeof body.note === "string" ? body.note : null, by: coach ? `${coach.first_name} ${coach.last_name}`.trim() : "Éducateur", approved: false }));
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Pas enregistré", 400);
  }
}

import { NextResponse } from "next/server";

import { getSessionAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { isSkipReason } from "@/lib/survey-skip";
import { approveSurveySkip, cancelSurveySkip, declareSurveySkip, getSurveySkip } from "@/lib/survey-skip-repo";

const UUID = /^[0-9a-f-]{36}$/i;

/** « Le sondage n'a pas pu être complété » depuis l'admin (JP ou la gérante) : déclarer, accepter, annuler. */
export async function GET(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const id = new URL(request.url).searchParams.get("activite") ?? "";
  if (!UUID.test(id)) return jsonError("Pratique introuvable", 400);
  return NextResponse.json(await getSurveySkip(id));
}

export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const body = (await request.json().catch(() => null)) as { activityId?: unknown; action?: unknown; reason?: unknown; note?: unknown } | null;
  const id = typeof body?.activityId === "string" && UUID.test(body.activityId) ? body.activityId : null;
  if (!id) return jsonError("Paramètres invalides", 400);
  try {
    if (body?.action === "accepter") return NextResponse.json(await approveSurveySkip(id));
    if (body?.action === "annuler") return NextResponse.json(await cancelSurveySkip(id));
    if (body?.action !== "declarer" || !isSkipReason(body.reason)) return jsonError("Choisis une raison.", 400);
    const by = (await getSessionAdminRole()) === "gerante" ? "Christine" : "JP";
    return NextResponse.json(await declareSurveySkip(id, { reason: body.reason, note: typeof body.note === "string" ? body.note : null, by, approved: true }));
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Pas enregistré", 400);
  }
}

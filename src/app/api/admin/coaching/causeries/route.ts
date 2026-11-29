import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { buildReport, getTalk, getTalksForActivity, removeAudio, setFollowUpRetained, setManualTranscript, talkKeys } from "@/lib/group-talk-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Causeries de groupe dans l'admin : lire, refaire le rapport, corriger le texte, retenir une suite (tâche de JP),
 *  effacer l'audio. Admin et gérante. */

export async function GET(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const activityId = new URL(request.url).searchParams.get("activite");
  return NextResponse.json({ keys: talkKeys(), talks: activityId ? await getTalksForActivity(activityId) : [] });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const body = (await request.json().catch(() => null)) as { action?: string; id?: string; index?: number; retained?: boolean; text?: string } | null;
  const id = String(body?.id ?? "");
  if (!body || !(await getTalk(id))) return jsonError("Causerie introuvable", 404);
  try {
    if (body.action === "rapport") return NextResponse.json({ talk: await buildReport(id, { force: true }) });
    if (body.action === "texte") return NextResponse.json({ talk: await setManualTranscript(id, String(body.text ?? "")) });
    if (body.action === "retenir") return NextResponse.json({ talk: await setFollowUpRetained(id, Number(body.index), body.retained !== false) });
    if (body.action === "audio") return NextResponse.json({ talk: await removeAudio(id) });
    return jsonError("Action inconnue");
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 400);
  }
}

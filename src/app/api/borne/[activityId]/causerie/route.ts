import { after, NextResponse } from "next/server";

import { buildReport, finishTalk, getKioskTalkStatus, putChunk, startTalk } from "@/lib/group-talk-repo";
import { jsonError } from "@/lib/http";
import { checkKioskKey } from "@/lib/survey-kiosk";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Causerie de groupe enregistrée sur la borne : ouverte avec la clé de la pratique, comme le tournoi et le sondage.
 *  GET : état des causeries reçues. POST « debut » / « fin ». PUT : un morceau d'audio (corps brut, ?client=&seq=). */

export async function GET(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  const { activityId } = await params;
  if (!checkKioskKey(activityId, new URL(request.url).searchParams.get("cle"))) return jsonError("Lien invalide", 403);
  return NextResponse.json({ talks: await getKioskTalkStatus(activityId) });
}

export async function POST(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  const { activityId } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !checkKioskKey(activityId, body.cle)) return jsonError("Lien invalide", 403);
  try {
    const clientId = String(body.clientId ?? "");
    if (body.action === "debut") return NextResponse.json(await startTalk(activityId, clientId, { startedAt: body.startedAt, mimeType: body.mimeType, by: "Borne" }));
    if (body.action === "fin") {
      const res = await finishTalk(activityId, clientId, body);
      // Le rapport se fait après la réponse : la tablette n'attend pas la transcription.
      if (!res.missing.length && !res.alreadyDone) after(() => buildReport(res.id).then(() => undefined));
      return NextResponse.json(res);
    }
    return jsonError("Action inconnue");
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 400);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ activityId: string }> }) {
  const { activityId } = await params;
  const url = new URL(request.url);
  if (!checkKioskKey(activityId, url.searchParams.get("cle"))) return jsonError("Lien invalide", 403);
  try {
    const bytes = await request.arrayBuffer();
    return NextResponse.json(await putChunk(activityId, String(url.searchParams.get("client") ?? ""), Number(url.searchParams.get("seq")), bytes, request.headers.get("content-type")));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 400);
  }
}

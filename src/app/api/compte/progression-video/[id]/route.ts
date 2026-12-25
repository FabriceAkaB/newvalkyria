import { NextResponse } from "next/server";
import { z } from "zod";

import { jsonError } from "@/lib/http";
import { getParentUserId } from "@/lib/parent-auth";
import { recordProgressView } from "@/lib/video-views-repo";

export const dynamic = "force-dynamic";

/** Le parent vient de lancer une vidéo de progression de sa fille : on le compte. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getParentUserId();
  if (!userId) return jsonError("Connectez-vous à votre espace parent.", 401);
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return jsonError("Vidéo inconnue.", 404);
  try {
    return (await recordProgressView(userId, id.data)) ? NextResponse.json({ ok: true }) : jsonError("Vidéo inconnue.", 404);
  } catch (err) {
    console.error("visionnement", err);
    return jsonError("Visionnement non noté.", 500);
  }
}

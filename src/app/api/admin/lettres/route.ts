import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { markLetterPosted } from "@/lib/trial-quiz-repo";

/** « C'est posté » : la lettre est notée une seule fois dans le journal des relances. Admin et gérante. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const { registrationId } = z.object({ registrationId: z.string().uuid() }).parse(await request.json());
    await markLetterPosted(registrationId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

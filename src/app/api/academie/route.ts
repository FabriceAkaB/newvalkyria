import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { parseSourceParam } from "@/lib/trial-invite";
import { isLeadToken, readLeadContact, readLeadDraft } from "@/lib/trial-quiz";
import { saveQuizLead, startQuizLead } from "@/lib/trial-quiz-repo";

export const dynamic = "force-dynamic";

/** Le tunnel de l'académie (public) : garder les coordonnées, puis chaque réponse. Ne rend jamais ce qu'on sait déjà. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isLeadToken(body.token)) return jsonError("Formulaire manquant", 400);
  // Champ piège : un robot le remplit, une personne ne le voit pas.
  if (typeof body.site === "string" && body.site.trim()) return NextResponse.json({ ok: true });
  try {
    if (body.action === "reponses") await saveQuizLead(body.token, readLeadDraft(body.draft));
    else {
      const c = readLeadContact(body);
      if (!c) return jsonError("Vérifiez votre cellulaire et votre courriel.", 400);
      await startQuizLead(body.token, c, parseSourceParam(body.source)?.detail || "lien direct");
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("page de l'académie", e instanceof Error ? e.message : e);
    return jsonError("Ça n'a pas fonctionné. Réessayez dans un instant.", 500);
  }
}

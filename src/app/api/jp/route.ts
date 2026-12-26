import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { HUB_STEPS, networkParam, readContact, readDraft, readWants } from "@/lib/jp-hub";
import { recordStep, saveContact, saveDraft, saveWants } from "@/lib/jp-hub-repo";
import { isBot } from "@/lib/site-visits";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** La page de liens de JP Coach (publique) : compter une étape, garder une réponse, noter ce que la personne voudrait. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError("Formulaire manquant", 400);
  try {
    if (body.action === "etape") {
      const step = HUB_STEPS.find((s) => s === body.step);
      if (step && typeof body.visit === "string" && UUID.test(body.visit) && !isBot(request.headers.get("user-agent") ?? "")) await recordStep(body.visit, step, networkParam(body.network));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "envies") {
      if (typeof body.clientId !== "string" || !UUID.test(body.clientId)) return jsonError("Données invalides", 400);
      await saveWants(body.clientId, readWants(body.wants));
      return NextResponse.json({ ok: true });
    }
    // Champ piège : un robot le remplit, une personne ne le voit pas.
    if (typeof body.site === "string" && body.site.trim()) return NextResponse.json({ ok: true });
    if (body.action === "brouillon") {
      const d = readDraft(body);
      if (d) await saveDraft(d);
      return NextResponse.json({ ok: true });
    }
    const c = readContact(body);
    if (!c.ok) return jsonError(c.error, 400);
    await saveContact(c.value);
    return NextResponse.json({ ok: true, segment: c.value.segment });
  } catch (e) {
    console.error("page JP Coach", e instanceof Error ? e.message : e);
    return jsonError("Ça n'a pas fonctionné. Réessaie dans un instant : tes réponses sont encore là.", 500);
  }
}

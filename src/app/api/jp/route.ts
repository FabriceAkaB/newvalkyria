import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { HUB_STEPS, isUuid, networkParam, readHub } from "@/lib/jp-hub";
import { forgetHub, recordStep, saveHub } from "@/lib/jp-hub-repo";
import { isBot } from "@/lib/site-visits";

export const dynamic = "force-dynamic";

/** La page de JP Coach (publique) : compter une étape, et garder ce que la personne a dit, à chaque étape. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError("Formulaire manquant", 400);
  try {
    if (body.action === "etape") {
      const step = HUB_STEPS.find((s) => s === body.step);
      if (step && isUuid(body.visit) && !isBot(request.headers.get("user-agent") ?? "")) await recordStep(body.visit, step, networkParam(body.network));
      return NextResponse.json({ ok: true });
    }
    // Champ piège : un robot le remplit, une personne ne le voit pas.
    if (typeof body.site === "string" && body.site.trim()) return NextResponse.json({ ok: true });
    const r = readHub(body);
    if (!r) return jsonError("Vérifie ton numéro et ton courriel.", 400);
    if ("forget" in r) await forgetHub(r.forget);
    else await saveHub(r.keep);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("page JP Coach", e instanceof Error ? e.message : e);
    return jsonError("Ça n'a pas fonctionné. Réessaie dans un instant.", 500);
  }
}

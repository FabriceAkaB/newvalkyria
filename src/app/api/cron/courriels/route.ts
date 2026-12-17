import { NextResponse } from "next/server";

import { cronGate } from "@/lib/cron-gate";
import { runInboxAgent } from "@/lib/inbox-agent-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Chaque heure : l'agent administratif des courriels (JP, 16 déc. 2026 ; P8.5.01, A01, AU16) lit info@, garde les
 *  courriels de familles, d'éducateurs et de partenaires sans réponse, prépare et relit chaque réponse, puis envoie
 *  seulement ce qui peut partir (interrupteur de JP, réponses d'information certaines, de 8 h à 20 h). */
export async function GET(request: Request) {
  const started = Date.now();
  const gate = await cronGate(request, "courriels", { adminRoles: ["admin"] });
  if (!gate.ok) return gate.response;
  const report = await runInboxAgent({ deadline: started + (maxDuration - 40) * 1000 }).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  return NextResponse.json({ ok: true, report });
}

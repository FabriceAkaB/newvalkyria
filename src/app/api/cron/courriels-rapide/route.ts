import { NextResponse } from "next/server";

import { frequentGate } from "@/lib/cron-gate";
import { runInboxQuick } from "@/lib/inbox-agent-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Toutes les 2 minutes (pg_cron « nv-courriels-rapide », JP 18 déc. 2026) : l'agent des courriels relit les 2 derniers
 *  jours d'info@, prépare les réponses et envoie ce qui peut partir, 2 minutes après le message reçu (tout de suite si
 *  la conversation est en cours). Le passage horaire « courriels » relit les 10 jours et fait le ménage. */
export async function GET(request: Request) {
  const started = Date.now();
  if (!(await frequentGate(request))) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  const report = await runInboxQuick({ deadline: started + (maxDuration - 30) * 1000 }).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  return NextResponse.json({ ok: true, report });
}

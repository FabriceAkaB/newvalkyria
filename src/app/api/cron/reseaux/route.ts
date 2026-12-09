import { NextResponse } from "next/server";

import { cronGate } from "@/lib/cron-gate";
import { syncSocial } from "@/lib/social-board-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Chaque matin (7 h) : lit Instagram, Facebook, YouTube et TikTok branchés (abonnés du jour, publications et leurs
 *  vues, % qui restent, enregistrements), relie les publications au calendrier 90 jours, relit les comptes de
 *  référence, et garde une tâche de JP pour chaque réseau pas encore branché. */
export async function GET(request: Request) {
  const gate = await cronGate(request, "reseaux", { adminRoles: ["admin", "gerante"] });
  if (!gate.ok) return gate.response;
  const report = await syncSocial();
  return NextResponse.json({ ok: true, ...report });
}

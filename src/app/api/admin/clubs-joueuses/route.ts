import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { setGirlClub, setTeamWeek } from "@/lib/player-clubs-repo";

/** Club d'une joueuse, ou soirs d'une équipe de club (JP ou la gérante). */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    if (b?.action === "club" && typeof b.playerId === "string") return NextResponse.json({ ok: true, club: await setGirlClub(b.playerId, b.club) });
    if (b?.action === "semaine" && typeof b.key === "string" && b.key.length <= 120 && b.key.includes("|")) return NextResponse.json({ ok: true, weeks: await setTeamWeek(b.key, b.week) });
    return jsonError("Demande invalide", 400);
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

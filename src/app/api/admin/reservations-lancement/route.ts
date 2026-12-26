import { NextResponse } from "next/server";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { saveTracker, setBase } from "@/lib/launch-reservations-repo";

/** Réservations d'un programme (JP et la gérante). Seul JP dit ce qui est un programme de base. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof b?.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return jsonError("Demande invalide", 400);
  try {
    if (b.action === "base" && typeof b.base === "boolean") {
      if (role !== "admin") return jsonError("Seul JP choisit les programmes de base.", 403);
      await setBase(b.id, b.base);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "suivi" && typeof b.season === "string" && /^(Été 20\d{2}|Hiver 20\d{2}-20\d{2})$/.test(b.season)) return NextResponse.json({ ok: true, tracker: await saveTracker(b.season, b.id, b.tracker) });
    return jsonError("Demande invalide", 400);
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

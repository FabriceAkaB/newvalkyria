import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { SEASON_CHOICES } from "@/lib/launch-calculator";
import { applyToPrograms, chooseVersion, deleteVersion, savePlace, saveVersion, setGirlTier } from "@/lib/prelim-schedule-repo";

/** Horaire préliminaire d'une saison (JP et la gérante) : garder, choisir, effacer une version ; la mettre dans les programmes = JP. */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const season = typeof b?.season === "string" && SEASON_CHOICES.includes(b.season) ? b.season : null;
  if (!b || !season) return jsonError("Saison inconnue", 400);
  try {
    if (b.action === "save") return NextResponse.json({ ok: true, ...(await saveVersion(season, b)) });
    if (b.action === "tier" && typeof b.playerId === "string") return await setGirlTier(b.playerId, b.tier ?? null), NextResponse.json({ ok: true });
    if (b.action === "place" && typeof b.place === "string") return NextResponse.json({ ok: true, schedules: await savePlace(season, b.place, b.setting) });
    if (b.action === "choose") return NextResponse.json({ ok: true, schedules: await chooseVersion(season, typeof b.id === "string" ? b.id : null) });
    if (b.action === "delete" && typeof b.id === "string") return NextResponse.json({ ok: true, schedules: await deleteVersion(season, b.id) });
    if (b.action === "apply" && (await getCurrentAdminRole()) !== "admin") return jsonError("Seul JP met l'horaire dans les programmes.", 403);
    if (b.action === "apply") return NextResponse.json({ ok: true, programs: await applyToPrograms(season) });
    return jsonError("Demande invalide", 400);
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

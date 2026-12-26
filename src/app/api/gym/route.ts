import { NextResponse } from "next/server";

import { canSeeGym, closeGym, getGymDays, getGymSettings, GYM_COOKIE, saveGymDay, saveGymSettings } from "@/lib/gym-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** La gym de JP : relire, ranger une séance ou les réglages, fermer cet appareil. */
export async function GET() {
  if (!(await canSeeGym())) return jsonError("Non autorisé", 401);
  const [days, settings] = await Promise.all([getGymDays(), getGymSettings()]);
  return NextResponse.json({ days, settings });
}
export async function POST(request: Request) {
  if (!(await canSeeGym())) return jsonError("Non autorisé", 401);
  const b = await request.json().catch(() => null);
  try {
    if (b?.action === "day") return NextResponse.json({ ok: true, day: await saveGymDay(b.day) });
    if (b?.action === "settings") return NextResponse.json({ ok: true, settings: await saveGymSettings(b.settings) });
    if (b?.action === "close") {
      await closeGym();
      const res = NextResponse.json({ ok: true });
      res.cookies.delete(GYM_COOKIE);
      return res;
    }
    return jsonError("Demande invalide", 400);
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 422);
  }
}

import { after, NextResponse } from "next/server";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getSeasonYear, saveContract, syncFieldTask } from "@/lib/season-year-repo";

export const maxDuration = 60;

/** Où on en est avec un contrat de terrain (JP seulement : prix et soumissions). */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof b?.season !== "string" || !/^(Été 20\d{2}|Hiver 20\d{2}-20\d{2})$/.test(b.season) || typeof b.key !== "string" || !b.key || b.key.length > 90) return jsonError("Demande invalide", 400);
  const season = b.season;
  try {
    const record = await saveContract(season, b.key, b.record);
    after(async () => {
      try {
        const y = (await getSeasonYear(/^Été/.test(season) ? season : DEFAULT_LAUNCH_SEASON)).find((x) => x.season === season);
        if (y) await syncFieldTask(y);
      } catch (e) {
        console.error("tâche terrains", e);
      }
    });
    return NextResponse.json({ ok: true, record });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

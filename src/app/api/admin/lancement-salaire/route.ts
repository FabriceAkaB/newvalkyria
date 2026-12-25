import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { normalizePlan } from "@/lib/salary-18";
import { saveSalaryPlan } from "@/lib/salary-18-repo";
import { saveLaunchSettings } from "@/lib/season-launch-repo";

export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), plan: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("apply"), seasons: z.array(z.object({ season: z.string().trim().min(3).max(40), cents: z.number().int().min(0).max(100_000_000) })).min(1).max(3) })
]);

/** Plan de salaire de JP sur 18 mois (admin seulement) : l'enregistrer, ou mettre ses montants dans les lancements. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "save") await saveSalaryPlan(normalizePlan(b.plan));
    // L'un après l'autre : les réglages des saisons vivent dans la même ligne.
    else for (const x of b.seasons) await saveLaunchSettings(x.season, { jpSalaryCents: x.cents });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Montants invalides : vérifie les chiffres.", 400);
    console.error("salaire 18 mois", e);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

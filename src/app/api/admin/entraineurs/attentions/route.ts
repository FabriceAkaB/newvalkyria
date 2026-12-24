import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { decideAttention, saveAttentionBudget } from "@/lib/attentions-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("budget"), budget: z.object({ season: z.string().trim().min(3).max(40), totalCents: z.number().int().min(0).nullable(), maxCents: z.number().int().min(0), coachIds: z.array(z.string().uuid()).max(60), open: z.boolean() }) }),
  z.object({ action: z.literal("decide"), id: z.string().uuid(), status: z.enum(["acceptee", "refusee", "remboursee"]) })
]);

/** Budget des petites attentions et décisions : JP seulement (c'est de l'argent). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "budget") await saveAttentionBudget(b.budget);
    else await decideAttention(b.id, b.status);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides", 400);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { METRICS } from "@/lib/growth";
import { addDecision, closeDecision, removeDecision } from "@/lib/growth-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
const metric = z.string().refine((m) => METRICS.some((x) => x.id === m), "Chiffre inconnu.");
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), title: z.string().trim().min(3, "Écris la décision.").max(200), why: z.string().trim().max(500).default(""), metric: metric.nullable(), days: z.number().int().min(3).max(90), madeOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("close"), id: z.string().uuid(), final: z.enum(["garder", "couper", "neutre"]).nullable(), note: z.string().trim().max(500).default("") }),
  z.object({ action: z.literal("remove"), id: z.string().uuid() })
]);

/** Décisions et résultats : noter une décision, confirmer son verdict. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "add") await addDecision(b, role === "admin" ? "JP" : "Christine");
    else if (b.action === "close") await closeDecision(b.id, b.final, b.note);
    else await removeDecision(b.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(err.issues[0]?.message ?? "Données invalides", 422);
    return jsonError(err instanceof Error ? err.message : "Erreur", 500);
  }
}

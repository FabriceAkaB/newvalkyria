import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { MANUAL } from "@/lib/finance-file";
import { confirmCheck, freezeForecast } from "@/lib/finance-file-repo";
import { jsonError } from "@/lib/http";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { syncStripeLedger } from "@/lib/stripe-ledger-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.discriminatedUnion("action", [z.object({ action: z.literal("confirm"), key: z.enum(MANUAL), on: z.boolean() }), z.object({ action: z.literal("freeze") }), z.object({ action: z.literal("stripe") })]);

/** Dossier financier (admin seulement) : confirmer ce que le site ne peut pas voir, figer la prévision, relire Stripe. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "confirm") await confirmCheck(b.key, b.on ? torontoToday() : null);
    else if (b.action === "stripe") await syncStripeLedger();
    else await freezeForecast();
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Demande invalide.", 400);
    console.error("dossier financier", e);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

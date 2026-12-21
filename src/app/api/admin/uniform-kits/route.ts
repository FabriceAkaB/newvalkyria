import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { saveBox, saveBoxCosts, setUniformKitDelivered, type UniformKitSourceType } from "@/lib/uniform-kits-repo";

export async function PUT(request: Request) {
  if (!(await isAdminRequest())) return jsonError("Non autorisé", 401);

  const body = (await request.json().catch(() => null)) as {
    seasonKey?: string;
    sourceType?: UniformKitSourceType;
    sourceId?: string;
    delivered?: boolean;
    deliveredBy?: string | null;
  } | null;

  if (!body?.seasonKey || !body.sourceType || !body.sourceId || typeof body.delivered !== "boolean") {
    return jsonError("Paramètres invalides", 400);
  }
  if (body.delivered && !body.deliveredBy?.trim()) {
    return jsonError("Nom de la personne ayant remis l'uniforme requis", 400);
  }

  await setUniformKitDelivered(body.seasonKey, body.sourceType, body.sourceId, body.delivered, body.deliveredBy ?? null);
  return NextResponse.json({ ok: true });
}

const text = (max: number) => z.string().trim().max(max);
const boxSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("box"),
    seasonKey: z.string().min(1).max(60),
    sourceType: z.enum(["lead", "registration"]),
    sourceId: z.string().uuid(),
    box: z.object({
      shirtSize: text(20),
      shortSize: text(20),
      sockSize: text(20),
      shirtName: text(30),
      shirtNumber: z.string().trim().regex(/^\d{0,3}$/, "Le numéro est un nombre de 0 à 999."),
      address: text(200),
      note: text(300),
      ready: z.boolean(),
      deliverOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      videoReceived: z.boolean(),
      carrier: text(40),
      tracking: z.string().trim().regex(/^[A-Za-z0-9 -]{0,40}$/, "Numéro de suivi invalide.")
    })
  }),
  z.object({ action: z.literal("costs"), costs: z.record(z.string(), z.number().min(0).max(1_000_000).nullable()) })
]);

/** Boîte livrée à la maison (JP, 20 déc. 2026) : la fiche d'une fille, et le prix de chaque article (admin seulement). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = boxSchema.parse(await request.json());
    if (b.action === "costs") {
      if (role !== "admin") return jsonError("Non autorisé", 401);
      await saveBoxCosts(b.costs);
    } else await saveBox(b.seasonKey, b.sourceType, b.sourceId, b.box);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(err.issues[0]?.message ?? "Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 500);
  }
}

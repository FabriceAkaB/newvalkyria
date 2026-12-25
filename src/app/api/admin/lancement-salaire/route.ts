import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { isIsoDate } from "@/lib/launch-calculator";
import { normalizeStore } from "@/lib/pay-store";
import { addPaid, PayConflict, removePaid, savePayStore } from "@/lib/salary-18-repo";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { saveLaunchDates, saveLaunchSettings } from "@/lib/season-launch-repo";

export const dynamic = "force-dynamic";

const isoDate = z.string().refine(isIsoDate, "Date invalide.");
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), store: z.object({ rev: z.number().int().min(0), active: z.string().min(1).max(40), scenarios: z.array(z.record(z.string(), z.unknown())).min(1).max(12), mortgage: z.record(z.string(), z.unknown()) }) }),
  z.object({ action: z.literal("paid-add"), payment: z.object({ id: z.string().min(8).max(60), month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/), paidOn: isoDate, grossCents: z.number().int().min(1).max(100_000_000), netCents: z.number().int().min(1).max(100_000_000), proof: z.string().trim().min(3).max(200) }) }),
  z.object({ action: z.literal("paid-remove"), id: z.string().min(1).max(60), reason: z.string().trim().min(3, "Écris pourquoi tu la retires.").max(300) }),
  z.object({ action: z.literal("dates"), season: z.string().trim().regex(/^(Été 20\d\d|Hiver 20\d\d-20\d\d)$/), opensOn: isoDate, startsOn: isoDate, endsOn: isoDate }),
  z.object({ action: z.literal("apply"), seasons: z.array(z.object({ season: z.string().trim().min(3).max(40), cents: z.number().int().min(0).max(100_000_000) })).min(1).max(3) })
]);

/** Ma paie (admin seulement) : enregistrer le plan et ses scénarios, noter une paie déjà versée, changer les dates d'une
 *  saison ou mettre le salaire dans les lancements. Le site ne verse jamais rien. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "save") return NextResponse.json({ ok: true, rev: await savePayStore(normalizeStore(b.store)) });
    if (b.action === "paid-add") await addPaid(b.payment, torontoToday());
    else if (b.action === "paid-remove") await removePaid(b.id, b.reason);
    else if (b.action === "dates") await saveLaunchDates(b.season, b);
    // L'un après l'autre : les réglages des saisons vivent dans la même ligne.
    else for (const x of b.seasons) await saveLaunchSettings(x.season, { jpSalaryCents: x.cents });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Montants invalides : vérifie les chiffres.", 400);
    if (e instanceof PayConflict) return jsonError(e.message, 409);
    console.error("ma paie", e);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { noteStatus } from "@/lib/return-intents-repo";
import { SECTIONS, type SectionKey } from "@/lib/season-launch";
import { createSeason, LaunchConflictError, saveLaunch, saveLaunchSettings, setDeveloping, setFieldPrice, switchSeason, validateSection } from "@/lib/season-launch-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const season = z.string().trim().min(3).max(40);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), season, data: z.record(z.string(), z.unknown()), expectedUpdatedAt: z.string().max(40).nullable() }),
  z.object({ action: z.literal("validate"), season, section: z.enum(SECTIONS.map((s) => s.key) as [SectionKey, ...SectionKey[]]), on: z.boolean() }),
  z.object({ action: z.literal("settings"), season, jpSalaryCents: z.number().int().min(0).max(100_000_000).optional(), fill: z.enum(["pessimistic", "method", "full"]).optional() }),
  z.object({ action: z.literal("developing"), season, id: z.string().uuid(), on: z.boolean() }),
  z.object({ action: z.literal("field"), season, id: z.string().uuid(), cents: z.number().int().min(0).max(100_000_000) }),
  z.object({
    action: z.literal("girl"),
    season,
    project: z.string().min(2).max(60),
    girl: z.object({ key: z.string().min(2).max(120), name: z.string().trim().min(2).max(120), familyKey: z.string().max(200) }),
    bucket: z.enum(["sure", "probable", "non"]).nullable()
  }),
  z.object({ action: z.literal("create"), season, confirm: z.string().max(60) }),
  z.object({ action: z.literal("switch"), season, confirm: z.string().max(60) })
]);

/** Lancement de la prochaine saison (admin seulement) : enregistrer, valider une section, créer la saison en brouillon,
 *  puis basculer l'admin dessus. Les montants sont toujours recalculés par le serveur. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "save") return NextResponse.json({ ok: true, updatedAt: await saveLaunch(b.season, b.data, b.expectedUpdatedAt, "JP") });
    else if (b.action === "validate") await validateSection(b.season, b.section, b.on, "JP");
    else if (b.action === "settings") await saveLaunchSettings(b.season, { ...(b.jpSalaryCents === undefined ? {} : { jpSalaryCents: b.jpSalaryCents }), ...(b.fill ? { fill: b.fill } : {}) });
    else if (b.action === "developing") await setDeveloping(b.id, b.on);
    else if (b.action === "field") await setFieldPrice(b.id, b.cents);
    else if (b.action === "girl") await noteStatus(b.project, b.girl, b.bucket);
    else if (b.action === "create") return NextResponse.json({ ok: true, ...(await createSeason(b.season, b.confirm, "JP")) });
    else await switchSeason(b.season, b.confirm, "JP");
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError(e.issues[0]?.message ?? "Données invalides", 400);
    if (e instanceof LaunchConflictError) return jsonError(e.message, 409);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

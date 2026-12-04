import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { MAX_SKIP_DATES, MAX_WELCOME_ITEMS, isIsoDate } from "@/lib/launch-calculator";
import { deleteScenario, saveScenario, saveSeasonSettings } from "@/lib/launch-scenarios-repo";

export const dynamic = "force-dynamic";

const cents = z.number().int().min(0).max(100_000_000);
const hours = z.number().min(0).max(100_000);
const inputs = z.object({
  priceCents: cents,
  capacity: z.number().int().min(0).max(10_000),
  sessions: z.number().int().min(0).max(1_000),
  hoursPerSession: z.number().min(0).max(24),
  fieldMode: z.enum(["hourly", "contract"]),
  fieldHours: hours.nullable(),
  fieldHourlyCents: cents,
  fieldContractCents: cents,
  coachCount: z.number().int().min(0).max(100),
  coachHours: hours.nullable(),
  coachHourlyCents: cents,
  coachLines: z
    .array(z.object({ name: z.string().max(80), hours: hours.nullable(), hourlyCents: cents }))
    .max(20, "20 éducateurs au maximum.")
    .optional(),
  coachBudgetCents: cents.optional(),
  equipmentCents: cents,
  insuranceCents: cents,
  marketingCents: cents,
  otherFixedCents: cents,
  kitCents: cents,
  paymentsPerFamily: z.number().min(0).max(24),
  otherVariableCents: cents,
  presales: z.number().int().min(0).max(10_000).nullable(),
  startDate: z.string().refine(isIsoDate, "Date de début invalide.").nullable(),
  jpHours: hours.optional(),
  grantCents: cents.optional(),
  grantCounted: z.boolean().optional(),
  format: z.enum(["program", "camp"]).optional(),
  season: z.string().max(40).optional(),
  weeks: z.number().int().min(0).max(60).optional(),
  perWeek: z.number().int().min(0).max(2_000).optional(),
  daysPerWeek: z.number().min(0).max(7).optional(),
  installmentFeeCents: cents.optional(),
  installmentShare: z.number().min(0).max(1).optional(),
  // Horaire et accueil des nouvelles (JP, 4 déc. 2026) : sans ces lignes, zod les retirerait à l'enregistrement.
  endDate: z.string().refine(isIsoDate, "Date de fin invalide.").nullable().optional(),
  days: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Heure de début invalide.").nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Heure de fin invalide.").nullable().optional(),
  location: z.string().max(120).optional(),
  skipDates: z.array(z.string().refine(isIsoDate, "Date sans séance invalide.")).max(MAX_SKIP_DATES, `${MAX_SKIP_DATES} dates sans séance au maximum.`).optional(),
  newShare: z.number().min(0).max(1).optional(),
  welcomeItems: z
    .array(z.object({ label: z.string().max(60), cents }))
    .max(MAX_WELCOME_ITEMS, `${MAX_WELCOME_ITEMS} articles d'accueil au maximum.`)
    .optional(),
  weeksPerChild: z.number().min(1).max(60).optional()
});

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    id: z.string().uuid().nullable().optional(),
    name: z.string().trim().min(1, "Donnez un nom au scénario.").max(120, "Nom trop long (120 caractères au maximum)."),
    sourceKind: z.enum(["saison", "session"]).nullable(),
    sourceId: z.string().min(1).max(120).nullable(),
    inputs
  }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
  z.object({
    action: z.literal("season"),
    season: z.string().trim().min(1).max(40),
    settings: z.object({
      jpSalaryCents: cents,
      otherChargesCents: cents,
      fill: z.enum(["pessimistic", "method", "full"]),
      excluded: z.array(z.string().max(80)).max(200),
      jpHourValueCents: cents.optional(),
      seasonKey: z.string().max(80).nullable().optional()
    })
  })
]);

/** Calculateur de lancement (admin seulement) : enregistrer, mettre à jour ou supprimer un scénario.
 *  Les résultats sont recalculés par le serveur à partir des entrées. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    switch (b.action) {
      case "save": {
        const scenario = await saveScenario({ id: b.id ?? null, name: b.name, sourceKind: b.sourceKind, sourceId: b.sourceId, inputs: b.inputs });
        if (!scenario) return jsonError("Ce scénario n'existe plus : utilisez « Enregistrer comme nouveau ».", 404);
        return NextResponse.json({ ok: true, scenario });
      }
      case "delete":
        await deleteScenario(b.id);
        return NextResponse.json({ ok: true });
      case "season":
        return NextResponse.json({ ok: true, seasons: await saveSeasonSettings(b.season, b.settings) });
    }
  } catch (err) {
    if (err instanceof ZodError) {
      const named = err.issues.find((i) => i.path[0] === "name" || i.path[i.path.length - 1] === "startDate");
      return jsonError(named?.message ?? "Données invalides : vérifiez les montants et les nombres.", 400);
    }
    console.error("Calculateur POST failed", err);
    return jsonError(err instanceof Error ? err.message : "Erreur", 500);
  }
}

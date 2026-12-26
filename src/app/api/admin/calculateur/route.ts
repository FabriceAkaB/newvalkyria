import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { calculatorInputsSchema, centsSchema } from "@/lib/launch-inputs-schema";
import { PLAN_CHECK_KEYS } from "@/lib/launch-plan";
import { PROVEN_KEY } from "@/lib/project-credibility";
import { decideProject, deleteProject, linkProject, retainVersion, saveProject, setPlanCheck, setProjectActuals } from "@/lib/launch-project-repo";
import { ScenarioConflictError, saveSeasonSettings } from "@/lib/launch-scenarios-repo";

export const dynamic = "force-dynamic";

const cents = centsSchema;
const inputs = calculatorInputsSchema;

const id = z.string().uuid();
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    id: id.nullable().optional(),
    name: z.string().trim().min(1, "Donnez un nom au projet.").max(120, "Nom trop long (120 caractères au maximum)."),
    sourceKind: z.enum(["saison", "session"]).nullable(),
    sourceId: z.string().min(1).max(120).nullable(),
    projectKey: z.string().min(2).max(60).nullable().optional(),
    expectedUpdatedAt: z.string().max(40).nullable().optional(),
    inputs
  }),
  z.object({ action: z.literal("delete"), id }),
  z.object({ action: z.literal("decide"), id, status: z.enum(["go", "reporte", "annule"]).nullable(), note: z.string().max(300).default("") }),
  z.object({
    action: z.literal("actuals"),
    id,
    actuals: z
      .object({ signups: z.number().int().min(0).max(100_000).nullable(), revenueCents: cents.nullable(), costCents: cents.nullable(), lesson: z.string().max(600) })
      .nullable()
  }),
  z.object({ action: z.literal("check"), id, key: z.enum([PROVEN_KEY, ...PLAN_CHECK_KEYS]), done: z.boolean() }),
  z.object({ action: z.literal("link"), id, projectKey: z.string().min(2).max(60).nullable() }),
  z.object({ action: z.literal("retain"), id }),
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

/** Fiche d'un projet (admin seulement) : enregistrer, décider, bilan, plan de lancement, lien au sondage, versions,
 *  supprimer ; et les réglages des Plans de saison. Les résultats sont toujours recalculés par le serveur. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  if (role !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  try {
    const b = schema.parse(await request.json());
    switch (b.action) {
      case "save": {
        const { scenario, movedFrom } = await saveProject({
          id: b.id ?? null,
          name: b.name,
          sourceKind: b.sourceKind,
          sourceId: b.sourceId,
          inputs: b.inputs,
          projectKey: b.projectKey,
          expectedUpdatedAt: b.expectedUpdatedAt ?? null
        });
        if (!scenario) return jsonError("Cette fiche n'existe plus : utilisez « Nouvelle version ».", 404);
        return NextResponse.json({ ok: true, scenario, movedFrom });
      }
      case "delete":
        await deleteProject(b.id);
        return NextResponse.json({ ok: true });
      case "decide":
        return NextResponse.json({ ok: true, scenario: await decideProject(b.id, b.status, b.note) });
      case "actuals":
        return NextResponse.json({ ok: true, scenario: await setProjectActuals(b.id, b.actuals) });
      case "check":
        return NextResponse.json({ ok: true, scenario: await setPlanCheck(b.id, b.key, b.done) });
      case "link":
        return NextResponse.json({ ok: true, ...(await linkProject(b.id, b.projectKey)) });
      case "retain":
        return NextResponse.json({ ok: true, scenario: await retainVersion(b.id) });
      case "season":
        return NextResponse.json({ ok: true, seasons: await saveSeasonSettings(b.season, b.settings) });
    }
  } catch (err) {
    if (err instanceof ZodError) {
      const named = err.issues.find((i) => i.path[0] === "name" || i.path[i.path.length - 1] === "startDate");
      return jsonError(named?.message ?? "Données invalides : vérifiez les montants et les nombres.", 400);
    }
    if (err instanceof ScenarioConflictError) return jsonError(err.message, 409);
    console.error("Calculateur POST failed", err);
    // Les refus attendus (raison manquante, verdict absent, fiche supprimée) se lisent tels quels.
    return jsonError(err instanceof Error ? err.message : "Erreur", 400);
  }
}

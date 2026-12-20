import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { normalizeManualRegistration } from "@/lib/manual-registration";
import { countHeldPlaces, createManualPaidRegistration, findDuplicateRegistration, type PrivateProgram } from "@/lib/private-programs-repo";
import { getAllRegistrations, type SessionProgramSlug } from "@/lib/session-programs-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const ACTOR_LABEL: Record<"admin" | "gerante", string> = { admin: "JP", gerante: "Gérante" };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdminRequest())) return jsonError("Non autorisé", 401);
  const { slug } = await params;
  const registrations = await getAllRegistrations(slug as SessionProgramSlug);
  return NextResponse.json({ registrations });
}

/** Inscrire à la main un joueur qui a payé hors ligne (comptant, virement…). Aucun courriel ne part. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  const { slug } = await params;

  const { data: program } = await (getSupabaseAdminClient() as any).from("session_programs").select("*").eq("slug", slug).maybeSingle();
  if (!program) return jsonError("Programme introuvable", 404);
  const p = program as PrivateProgram;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError("Requête invalide", 400);

  const held = await countHeldPlaces(slug);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const eligibleYears = (p.eligible_birth_years ?? []).map(Number).filter((n) => Number.isInteger(n));
  const parsed = normalizeManualRegistration(body, { eligibleYears, today, actor: ACTOR_LABEL[role], remainingPlaces: p.max_capacity - held });
  if (!parsed.ok) return jsonError(parsed.error, 422);
  const v = parsed.value;

  const duplicate = await findDuplicateRegistration(slug, v.parentEmail, v.playerFirstName, v.playerLastName);
  if (duplicate) return jsonError("Ce joueur est déjà inscrit à ce programme.", 409);

  try {
    const id = await createManualPaidRegistration(slug, { ...v, listPriceCents: p.price_cents });
    await logAudit({
      actorRole: role,
      actorLabel: ACTOR_LABEL[role],
      action: "manual_registration",
      entityType: "session_program_registration",
      entityId: id,
      entityLabel: `${v.playerFirstName} ${v.playerLastName}`,
      after: { program: slug, status: "paid", amountCents: v.amountCents, method: v.method }
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur serveur", 500);
  }
}

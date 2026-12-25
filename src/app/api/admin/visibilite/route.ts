import { NextResponse } from "next/server";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { saveVisibility } from "@/lib/visibility-repo";

export const dynamic = "force-dynamic";

/** Un relevé tapé à la main (abonnés d'un compte, rang d'un mot-clé). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const r = await saveVisibility(await request.json());
    if (r.errors.length) return jsonError(r.errors[0], 422);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Erreur", 500);
  }
}

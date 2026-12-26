import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { saveCare } from "@/lib/market-repo";

/** La note de JP sur l'encadrement des filles d'un club. */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (b?.action !== "club" && b?.action !== "enlever") return jsonError("Demande invalide", 400);
  try {
    return NextResponse.json({ ok: true, care: await saveCare(b.club, b.action === "enlever") });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

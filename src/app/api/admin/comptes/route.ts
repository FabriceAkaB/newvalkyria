import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { getAcademyAccounts, saveAcademyAccounts } from "@/lib/academy-accounts-repo";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";

/** Comptes de l'académie (admin seulement) : liens, identifiants et numéros, jamais de mot de passe. */
export async function GET() {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  return NextResponse.json({ accounts: await getAcademyAccounts() });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as { accounts?: unknown } | null;
  if (!Array.isArray(b?.accounts)) return jsonError("Paramètres invalides", 400);
  try {
    const accounts = await saveAcademyAccounts(b.accounts);
    await logAudit({ actorRole: "admin", actorLabel: "JP", action: "academy_accounts_saved", entityType: "app_settings", entityId: "comptes_academie", entityLabel: `${accounts.length} comptes` }).catch(() => null);
    return NextResponse.json({ accounts });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 500);
  }
}

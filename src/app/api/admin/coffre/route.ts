import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { deleteVaultEntry, listVault, revealVaultPassword, saveVaultEntry } from "@/lib/password-vault-repo";

/** Coffre des mots de passe : admin seulement (jamais la gérante). Chaque lecture d'un mot de passe va au journal d'audit. */
export async function GET() {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  return NextResponse.json({ entries: await listVault() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as { action?: string; id?: string; entry?: Record<string, string> } | null;
  const audit = (action: string, label: string, id = "") =>
    logAudit({ actorRole: "admin", actorLabel: "JP", action, entityType: "coffre", entityId: id || "coffre", entityLabel: label }).catch(() => null);
  try {
    if (b?.action === "reveal" && b.id) {
      const r = await revealVaultPassword(b.id);
      if (!r) return jsonError("Introuvable", 404);
      await audit("vault_password_read", r.service, b.id);
      return NextResponse.json({ password: r.password }, { headers: { "Cache-Control": "no-store" } });
    }
    if (b?.action === "save" && b.entry) {
      const entries = await saveVaultEntry(b.entry);
      await audit("vault_entry_saved", String(b.entry.service ?? ""), String(b.entry.id ?? ""));
      return NextResponse.json({ entries });
    }
    if (b?.action === "delete" && b.id) {
      const entries = await deleteVaultEntry(b.id);
      await audit("vault_entry_deleted", "fiche retirée", b.id);
      return NextResponse.json({ entries });
    }
    return jsonError("Paramètres invalides", 400);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 500);
  }
}

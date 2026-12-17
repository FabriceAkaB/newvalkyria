import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { deleteMoneyItem, getMoneyItems, saveMoneyItem } from "@/lib/debts-charges-repo";
import { jsonError } from "@/lib/http";

/** Dettes, charges et revenus de JP, perso et entreprise (admin seulement, jamais la gérante). Une ligne à la fois. */
export async function GET() {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  return NextResponse.json({ items: await getMoneyItems() });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as { action?: string; item?: unknown; id?: string } | null;
  try {
    if (b?.action === "save" && b.item && typeof b.item === "object") {
      const items = await saveMoneyItem(b.item);
      const label = String((b.item as { label?: unknown }).label ?? "").slice(0, 80);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "money_item_saved", entityType: "app_settings", entityId: "dettes_charges", entityLabel: label }).catch(() => null);
      return NextResponse.json({ items });
    }
    if (b?.action === "delete" && typeof b.id === "string") {
      const items = await deleteMoneyItem(b.id);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "money_item_deleted", entityType: "app_settings", entityId: "dettes_charges", entityLabel: b.id }).catch(() => null);
      return NextResponse.json({ items });
    }
    return jsonError("Paramètres invalides", 400);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Erreur", 400);
  }
}

import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { deleteDocument, isAdminOnlyDocument } from "@/lib/documents-repo";
import { jsonError } from "@/lib/http";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("Non autorisé", 401);
  const { id } = await params;
  if ((await isAdminOnlyDocument(id)) && (await getCurrentAdminRole()) !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  await deleteDocument(id);
  return NextResponse.json({ ok: true });
}

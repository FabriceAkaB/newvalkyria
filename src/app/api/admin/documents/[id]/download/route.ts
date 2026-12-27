import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { getDocumentSignedUrl, isAdminOnlyDocument } from "@/lib/documents-repo";
import { jsonError } from "@/lib/http";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return jsonError("Non autorisé", 401);
  const { id } = await params;
  if ((await isAdminOnlyDocument(id, true)) && (await getCurrentAdminRole()) !== "admin") return jsonError("Réservé à l'administrateur.", 403);
  const signedUrl = await getDocumentSignedUrl(id);
  if (!signedUrl) return jsonError("Document introuvable", 404);
  return NextResponse.json({ signedUrl });
}

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { deleteBookFile, registerBookFile, startBookUpload } from "@/lib/venue-launch-repo";

export const dynamic = "force-dynamic";

const book = z.string().uuid();
const name = z.string().trim().min(1).max(160);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), book, name }),
  z.object({ action: z.literal("done"), book, name, group: z.string().max(40), path: z.string().max(400) }),
  z.object({ action: z.literal("delete"), book, id: z.string().uuid() })
]);

/** Fichiers d'un livre de lancement, JP et la gérante : le navigateur envoie le fichier directement au stockage privé. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "start") return NextResponse.json(await startBookUpload(b.book, b.name));
    if (b.action === "done") return NextResponse.json({ id: await registerBookFile(b.book, b) });
    await deleteBookFile(b.book, b.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Données invalides" : e instanceof Error ? e.message : "Erreur", 400);
  }
}

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { deleteLaunchFile, registerLaunchFile, startLaunchUpload } from "@/lib/launch-files-repo";

export const dynamic = "force-dynamic";

const season = z.string().trim().min(3).max(40);
const name = z.string().trim().min(1).max(160);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), season, name }),
  z.object({ action: z.literal("done"), season, name, group: z.string().max(40), path: z.string().max(400) }),
  z.object({ action: z.literal("delete"), season, id: z.string().uuid() })
]);

/** Fichiers du lancement, admin seulement : le navigateur envoie le fichier directement au stockage privé. */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "start") return NextResponse.json(await startLaunchUpload(b.season, b.name));
    if (b.action === "done") return NextResponse.json({ id: await registerLaunchFile(b.season, b) });
    await deleteLaunchFile(b.season, b.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Données invalides" : e instanceof Error ? e.message : "Erreur", 400);
  }
}

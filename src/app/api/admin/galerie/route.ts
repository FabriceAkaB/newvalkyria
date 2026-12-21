import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { addPhoto, prepareUpload, removePhoto, setGalleryOpen } from "@/lib/player-gallery-repo";

export const dynamic = "force-dynamic";

const key = z.string().min(2).max(120);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload"), key, type: z.string().max(40) }),
  z.object({ action: z.literal("add"), key, path: z.string().max(300), kind: z.enum(["photo", "affiche"]) }),
  z.object({ action: z.literal("remove"), id: z.string().uuid() }),
  z.object({ action: z.literal("open"), key, open: z.boolean() })
]);

/** Galerie des joueuses : déposer, retirer une photo (JP et la gérante) ; ouvrir la galerie à une famille (JP seulement). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Christine";
  try {
    const b = schema.parse(await request.json());
    if (b.action === "upload") return NextResponse.json({ ok: true, ...(await prepareUpload(b.key, b.type)) });
    if (b.action === "add") await addPhoto({ ...b, by });
    else if (b.action === "remove") await removePhoto(b.id);
    else {
      if (role !== "admin") return jsonError("Seul JP ouvre une galerie.", 403);
      await setGalleryOpen(b.key, b.open, by);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Demande invalide" : e instanceof Error ? e.message : "Erreur", 400);
  }
}

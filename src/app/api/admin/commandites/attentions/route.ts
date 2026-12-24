import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { addTouch, removeTouch, setTouch } from "@/lib/sponsor-care-repo";

export const dynamic = "force-dynamic";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const key = z.string().min(3).max(120);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set"), key, done: day.nullable().optional(), due: day.nullable().optional(), note: z.string().max(500).optional() }),
  z.object({ action: z.literal("add"), sponsorId: z.string().uuid(), kind: z.enum(["appel", "post", "message", "invitation", "rapport", "site"]), title: z.string().trim().min(3).max(200), due: day }),
  z.object({ action: z.literal("remove"), key })
]);

/** Suivi des attentions aux commanditaires : cocher, déplacer, ajouter. Rien n'est envoyé. */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "add") await addTouch({ sponsorId: b.sponsorId, kind: b.kind, title: b.title, due: b.due });
    else if (b.action === "remove") await removeTouch(b.key);
    else await setTouch(b.key, { ...(b.done !== undefined ? { done: b.done } : {}), ...(b.due !== undefined ? { due: b.due } : {}), ...(b.note !== undefined ? { note: b.note } : {}) });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides", 400);
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}

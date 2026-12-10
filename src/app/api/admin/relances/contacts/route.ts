import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { countHundred, getDailyContacts, markContactDone } from "@/lib/content-machine-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh") }),
  z.object({ action: z.literal("done"), key: z.string().min(3).max(200) }),
  z.object({ action: z.literal("count"), kind: z.enum(["message", "commentaire", "reponse"]), delta: z.union([z.literal(1), z.literal(-1)]) })
]);

/** Les 10 contacts du jour ($100M Leads) : refaire la liste, ou noter « C'est envoyé » (journal des relances). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Christine";
  try {
    const body = schema.parse(await request.json());
    if (body.action === "refresh") return NextResponse.json({ ok: true, items: (await getDailyContacts({ refresh: true })).items.length });
    if (body.action === "count") return NextResponse.json({ ok: true, actions: await countHundred(body.kind, body.delta) });
    await markContactDone(body.key, by);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides");
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

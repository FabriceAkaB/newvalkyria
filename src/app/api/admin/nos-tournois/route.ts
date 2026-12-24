import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { parseScore } from "@/lib/hosted-tournament";
import { createHosted, deleteHosted, getHosted, putScore, saveHosted, TournamentConflict } from "@/lib/hosted-tournament-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
const id = z.string().uuid();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(3, "Donne un nom au tournoi.").max(120), date: z.string().regex(/^\d{4}-\d\d-\d\d$/, "Choisis la date."), place: z.string().trim().max(160).default(""), from: id.nullable().default(null) }),
  z.object({ action: z.literal("save"), id, rev: z.number().int(), data: z.record(z.string(), z.unknown()), clearScores: z.boolean().default(false) }),
  z.object({ action: z.literal("score"), id, matchId: z.string().max(60), score: z.unknown() }),
  z.object({ action: z.literal("delete"), id })
]);

/** Les tournois qu'on organise : créer, enregistrer, pointer, effacer. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "create") return NextResponse.json({ ok: true, id: await createHosted(b, b.from) });
    if (b.action === "save") return NextResponse.json({ ok: true, ...(await saveHosted(b.id, b.rev, b.data, b.clearScores)) });
    if (b.action === "delete") {
      await deleteHosted(b.id);
      return NextResponse.json({ ok: true });
    }
    const rec = await getHosted(b.id);
    if (!rec) return jsonError("Ce tournoi n'existe plus.", 404);
    const score = b.score === null ? null : parseScore(b.score);
    if (b.score !== null && !score) return jsonError("Score invalide.", 422);
    await putScore(rec, b.matchId, score, role === "admin" ? "JP" : "Christine");
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(err.issues[0]?.message ?? "Données invalides", 422);
    return jsonError(err instanceof Error ? err.message : "Erreur", err instanceof TournamentConflict ? 409 : 422);
  }
}

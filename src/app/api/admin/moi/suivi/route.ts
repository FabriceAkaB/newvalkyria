import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { applyRollover, cutTask, postponeTask, putFirst, saveNumbers, saveReview, saveWeek, setField, setItem, setWeekResult, startSuivi } from "@/lib/jp-suivi-repo";
import { setTeamTaskStatus } from "@/lib/team-tasks-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const id = z.string().uuid();
const week = z.string().regex(/^20\d{2}-W\d{2}$/);
const count = z.number().int().min(0).max(10_000_000).nullable();
const field = z.enum(["a-trouver", "contacte", "prix-recu", "reserve", "signe", "laisse"]);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("rollover") }),
  z.object({ action: z.literal("done"), id, done: z.boolean() }),
  z.object({ action: z.literal("tomorrow"), id }),
  z.object({ action: z.literal("first"), id }),
  z.object({ action: z.literal("cut"), id }),
  z.object({ action: z.literal("week"), key: week, name: z.string().trim().min(2).max(80), win: z.string().trim().min(3).max(300), actions: z.array(z.object({ block: z.enum(["promouvoir", "construire", "coaching", "terrain"]), title: z.string().max(300) })).max(4) }),
  z.object({ action: z.literal("result"), key: week, result: z.enum(["gagne", "rate"]).nullable() }),
  z.object({ action: z.literal("field"), key: z.string().min(1).max(90), status: field }),
  z.object({ action: z.literal("item"), id: z.string().min(1).max(60), status: z.union([field, z.enum(["a-faire", "fait"])]).optional(), on: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).nullable().optional() }),
  z.object({ action: z.literal("review"), week, scores: z.array(z.number()).length(5), exercises: z.number(), simplification: z.string().max(600) }),
  z.object({ action: z.literal("numbers"), sold: z.record(z.string(), count), diagnostics: count, families: count, adCents: count, followers: z.record(z.string(), count) })
]);

/** Suivi et feu vert de JP : lui seulement. Rien n'est envoyé à personne d'ici. */
export async function POST(request: Request) {
  if ((await getCurrentAdminRole()) !== "admin") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    if (b.action === "start") return NextResponse.json({ ok: true, added: await startSuivi() });
    if (b.action === "rollover") return NextResponse.json({ ok: true, ...(await applyRollover()) });
    if (b.action === "done") await setTeamTaskStatus({ id: b.id, status: b.done ? "fait" : "a_faire", by: "JP" });
    else if (b.action === "tomorrow") await postponeTask(b.id);
    else if (b.action === "first") await putFirst(b.id);
    else if (b.action === "cut") await cutTask(b.id);
    else if (b.action === "week") await saveWeek(b);
    else if (b.action === "result") await setWeekResult(b.key, b.result);
    else if (b.action === "field") await setField(b.key, b.status);
    else if (b.action === "item") await setItem(b.id, b);
    else if (b.action === "review") await saveReview(b);
    else await saveNumbers(b);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides", 400);
    console.error("Suivi de JP", e);
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { closeBook, LIST_KEYS, normalizeMark, normalizeMethod, openBook, PHASES, PROGRAM_KINDS, putItem, removeItem, reopenBook, setFields, type ListKey, type PhaseKey, type ProgramKind } from "@/lib/venue-launch";
import { addBook, changeBook, changeMethod, getMethod } from "@/lib/venue-launch-repo";

export const dynamic = "force-dynamic";

const uuid = z.string().uuid();
const key = z.string().regex(/^[a-z0-9-]{1,40}$/i);
const loose = z.record(z.string(), z.unknown());
const list = z.enum(LIST_KEYS as [ListKey, ...ListKey[]]);
const program = z.enum(PROGRAM_KINDS.map((p) => p.key) as [ProgramKind, ...ProgramKind[]]);
const phase = z.enum(PHASES.map((p) => p.key) as [PhaseKey, ...PhaseKey[]]);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), id: uuid, name: z.string().trim().min(1).max(100), city: z.string().max(80), address: z.string().max(200).optional(), program, legacy: z.boolean().optional(), openedOn: z.string().nullable().optional() }),
  z.object({ action: z.literal("set"), id: uuid, fields: loose }),
  z.object({ action: z.literal("item"), id: uuid, list, item: loose }),
  z.object({ action: z.literal("remove"), id: uuid, list, itemId: key }),
  z.object({ action: z.literal("step"), id: uuid, key, mark: loose }),
  z.object({ action: z.literal("open"), id: uuid, on: z.string() }),
  z.object({ action: z.literal("close"), id: uuid, why: z.string().max(600) }),
  z.object({ action: z.literal("reopen"), id: uuid }),
  z.object({ action: z.literal("method-step"), step: z.object({ key, phase, label: z.string().trim().min(1).max(160), how: z.string().max(600), must: z.boolean(), off: z.boolean() }) }),
  z.object({ action: z.literal("method-camp"), camp: loose })
]);

/** Livres de lancement et méthode (JP, 24 déc. 2026), ouverts au complet à la gérante (JP, 26 déc. 2026). Refaire deux fois le même envoi ne change rien :
 *  chaque ligne porte son identifiant. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    const log = (action: string, id: string, label: string, after: object) => logAudit({ actorRole: role, actorLabel: role === "admin" ? "JP" : "Christine", action, entityType: "venue_book", entityId: id, entityLabel: label, before: null, after });
    if (b.action === "method-step") {
      const { step } = b;
      const method = await changeMethod((m) => ({ ...m, steps: m.steps.some((s) => s.key === step.key) ? m.steps.map((s) => (s.key === step.key ? step : s)) : [...m.steps, step] }));
      return NextResponse.json({ method });
    }
    if (b.action === "method-camp") {
      const method = await changeMethod((m) => normalizeMethod({ ...m, camp: { ...m.camp, ...b.camp } }));
      return NextResponse.json({ method });
    }
    if (b.action === "create") {
      const book = await addBook(b);
      await log("venue_book_create", book.id, book.name, { program: book.program, legacy: book.legacy });
      return NextResponse.json({ book });
    }
    const method = b.action === "open" ? await getMethod() : null;
    const book = await changeBook(b.id, (x, today) => {
      switch (b.action) {
        case "set": return setFields(x, b.fields, today);
        case "item": return putItem(x, b.list, b.item, today);
        case "remove": return removeItem(x, b.list, b.itemId);
        case "step": return { ...x, steps: { ...x.steps, [b.key]: normalizeMark(b.mark) } };
        case "open": return openBook(x, method!, b.on, today);
        case "close": return closeBook(x, b.why, today);
        case "reopen": return reopenBook(x);
      }
    });
    if (b.action === "open" || b.action === "close" || b.action === "reopen") await log(`venue_book_${b.action}`, book.id, book.name, { state: book.state, reached: book.reachedAtOpening });
    return NextResponse.json({ book });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Données invalides" : e instanceof Error ? e.message : "Erreur", 400);
  }
}

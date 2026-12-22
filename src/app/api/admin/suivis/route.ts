import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { addFollowUp, addGift, changeCampaign, newId, removeGift, saveFundIdea, updateFollowUp } from "@/lib/follow-ups-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), title: z.string().trim().min(2).max(200), details: z.string().trim().max(2000).optional(), due: date.optional() }),
  z.object({ action: z.literal("update"), id: z.string().uuid(), note: z.string().trim().max(2000).optional(), due: date.optional(), done: z.boolean().optional() }),
  z.object({ action: z.literal("gift"), ideaId: z.string().min(1).max(40), cents: z.number().int().min(1).max(100_000_000), on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().trim().max(160) }),
  z.object({ action: z.literal("girl-add"), name: z.string().trim().min(2).max(60) }),
  z.object({ action: z.literal("girl-left"), id: z.string().min(1).max(40), on: date }),
  z.object({ action: z.literal("meeting"), id: z.string().max(40).optional(), on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^(\d{2}:\d{2})?$/), place: z.string().trim().max(120), topic: z.string().trim().max(160), notes: z.string().trim().max(1000) }),
  z.object({ action: z.literal("meeting-remove"), id: z.string().min(1).max(40) }),
  z.object({ action: z.literal("gift-remove"), ideaId: z.string().min(1).max(40), giftId: z.string().min(1).max(40) }),
  z.object({ action: z.literal("idea"), idea: z.record(z.string(), z.unknown()) })
]);

/** Suivis de Christine et idées de financement : JP et la gérante. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Christine";
  try {
    const b = schema.parse(await request.json());
    if (b.action === "add") await addFollowUp({ ...b, by });
    else if (b.action === "update") await updateFollowUp(b.id, { note: b.note || undefined, due: b.due, done: b.done, by });
    else if (b.action === "gift") await addGift(b.ideaId, { cents: b.cents, on: b.on, note: b.note, by });
    else if (b.action === "girl-add") {
      const same = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toLowerCase().trim();
      await changeCampaign((c) => {
        if (c.girls.some((g) => same(g.name) === same(b.name))) throw new Error(`${b.name} est déjà dans la liste.`);
        return { ...c, girls: [...c.girls, { id: newId(), name: b.name, leftOn: null }] };
      });
    } else if (b.action === "girl-left") await changeCampaign((c) => ({ ...c, girls: c.girls.map((g) => (g.id === b.id ? { ...g, leftOn: b.on } : g)) }));
    else if (b.action === "meeting") {
      const m = { id: b.id || newId(), on: b.on, time: b.time, place: b.place, topic: b.topic, notes: b.notes };
      await changeCampaign((c) => ({ ...c, meetings: [...c.meetings.filter((x) => x.id !== m.id), m] }));
    } else if (b.action === "meeting-remove") await changeCampaign((c) => ({ ...c, meetings: c.meetings.filter((m) => m.id !== b.id) }));
    else if (b.action === "gift-remove") await removeGift(b.ideaId, b.giftId);
    else await saveFundIdea({ ...b.idea, by: b.idea.by || by });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e instanceof ZodError ? "Il manque une information." : e instanceof Error ? e.message : "Erreur", 400);
  }
}

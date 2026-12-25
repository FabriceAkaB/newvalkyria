import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { addPayout, createPartner, markAsked, markMessageSent, sendPartnerKit, setCredit, removePayout, setPartnerNotify, setPartnerTransfer, setPartnerStatus, setPartnerTerms } from "@/lib/club-partners-repo";
import { jsonError } from "@/lib/http";
import { setClubPlace } from "@/lib/match-opponents-repo";

export const dynamic = "force-dynamic";

const key = z.string().min(1).max(120);
const rate = z.number().min(0).max(0.6);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), orgName: z.string().trim().min(1).max(120), contactName: z.string().trim().max(120).default(""), contactEmail: z.string().trim().max(160).default(""), contactPhone: z.string().trim().max(40).default(""), city: z.string().trim().max(80).default("") }),
  z.object({ action: z.literal("status"), key, status: z.enum(["a-proposer", "propose", "accepte", "refuse", "termine"]) }),
  z.object({ action: z.literal("terms"), key, terms: z.object({ rateFirst: rate, rateNext: rate, months: z.number().int().min(1).max(24), capCents: z.number().int().min(0).max(200000), creditRate: z.number().min(0).max(0.8), heldPlaces: z.number().int().min(0).max(30), heldUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }), reward: z.enum(["argent", "credit"]), extras: z.array(z.string().trim().min(1).max(300)).max(8) }),
  z.object({ action: z.literal("notify"), key, notify: z.boolean() }),
  z.object({ action: z.literal("transfer"), key, transfer: z.boolean() }),
  z.object({ action: z.literal("kit_send"), key }),
  z.object({ action: z.literal("asked"), key }),
  z.object({ action: z.literal("credit"), key, registrationId: z.string().uuid(), on: z.boolean() }),
  z.object({ action: z.literal("message_sent"), key, on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("payout"), key, cents: z.number().int().min(1).max(5_000_000), on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().trim().max(200).default("") }),
  z.object({ action: z.literal("payout_remove"), key, id: z.string().min(1).max(60) })
]);

/** Académies partenaires : préparer l'offre, son statut, ses conditions et les parts déjà versées (admin seulement). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const actor = role === "admin" ? "JP" : "Christine";
  try {
    const b = schema.parse(await request.json());
    if (b.action === "create") {
      const r = await createPartner({ ...b, actor });
      if (b.city) await setClubPlace(r.key, { city: b.city, lat: null, lng: null }, actor);
      return NextResponse.json({ ok: true, ...r });
    }
    if (b.action === "status") await setPartnerStatus(b.key, b.status, actor);
    else if (b.action === "notify") await setPartnerNotify(b.key, b.notify, actor);
    else if (b.action === "transfer") await setPartnerTransfer(b.key, b.transfer, actor);
    else if (b.action === "credit") await setCredit(b.key, b.registrationId, b.on, actor);
    else if (b.action === "asked") await markAsked(b.key, actor);
    else if (b.action === "message_sent") await markMessageSent(b.key, b.on, actor);
    else {
      if (role !== "admin") return jsonError("Seul JP envoie l'entente, change les conditions et note les versements.", 403);
      if (b.action === "kit_send") await sendPartnerKit(b.key, actor);
      else if (b.action === "terms") await setPartnerTerms(b.key, b, actor);
      else if (b.action === "payout") await addPayout(b.key, b, actor);
      else await removePayout(b.key, b.id, actor);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 422);
  }
}

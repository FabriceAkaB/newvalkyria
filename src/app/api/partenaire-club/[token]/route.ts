import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { answerOffer, getPartnerByToken, markMessageSent, markPartnerViewed } from "@/lib/club-partners-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez une date.");
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("view") }),
  z.object({ action: z.literal("answer"), accept: z.boolean(), reward: z.enum(["argent", "credit"]).default("argent"), name: z.string().trim().min(2, "Écrivez votre nom.").max(120), note: z.string().trim().max(1000).default(""), messageOn: day.nullable().default(null) }),
  z.object({ action: z.literal("sent"), on: day })
]);

/** L'académie ouvre sa page d'offre, ou y répond. Le lien personnel sert de clé. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const b = schema.parse(await request.json());
    if (b.action === "view") {
      // Une visite de JP ou de Christine ne compte pas.
      const p = (await getCurrentAdminRole()) ? null : await getPartnerByToken(token);
      if (p) await markPartnerViewed(p.key);
    } else if (b.action === "sent") {
      const p = await getPartnerByToken(token);
      if (!p) return jsonError("Ce lien n'est plus valide.", 404);
      await markMessageSent(p.key, b.on, p.name);
    } else await answerOffer(token, b);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(err.issues[0]?.message ?? "Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 422);
  }
}

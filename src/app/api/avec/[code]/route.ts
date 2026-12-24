import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { parsePartnerCode } from "@/lib/club-partners";
import { jsonError } from "@/lib/http";
import { clientIp, isLimited, recordAttempt } from "@/lib/login-guard";
import { countVisit, PartnerFormError, saveDraft, startLead, submitTrial } from "@/lib/partner-trial-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const token = z.string().max(40);
const draft = z.record(z.string(), z.unknown());
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("visit"), par: z.string().max(12).nullish() }),
  z.object({
    action: z.literal("start"),
    name: z.string().trim().min(3, "Écrivez votre prénom et votre nom.").max(120),
    email: z.string().trim().email("Votre courriel n'est pas complet.").max(160),
    phone: z.string().trim().refine((p) => p.replace(/\D/g, "").length >= 10, "Votre numéro doit avoir 10 chiffres.").max(40),
    /** Champ caché : un robot le remplit, une famille ne le voit pas. */
    site: z.string().max(200).optional(),
    /** Code de l'amie qui a envoyé le lien. */
    invite: z.string().max(20).nullish(),
    /** Le moyen qui l'a amenée : courriel, texto, photo, site. */
    par: z.string().max(12).nullish()
  }),
  z.object({ action: z.literal("draft"), token, draft }),
  z.object({ action: z.literal("submit"), token, draft, consent: z.literal(true, { message: "Cochez la case pour réserver l'essai." }) })
]);

/** La page d'une académie partenaire : visite, coordonnées, chaque réponse au fur et à mesure, puis l'essai. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const code = parsePartnerCode((await params).code);
    if (!code) return jsonError("Lien inconnu.", 404);
    const b = schema.parse(await request.json());
    if (b.action === "visit") {
      // JP ou Christine qui regarde la page ne compte pas.
      if (!(await getCurrentAdminRole())) await countVisit(code, b.par);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "draft") {
      await saveDraft(code, b.token, b.draft);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "submit") return NextResponse.json({ ok: true, ...(await submitTrial(code, b.token, b.draft)) });
    if (b.site) return NextResponse.json({ ok: true, token: "x".repeat(24) });
    const key = `avec:ip:${clientIp(request)}`;
    if (await isLimited(key, 12)) return jsonError("Trop d'essais : attendez 15 minutes, ou écrivez-nous à info@newvalkyria.com.", 429);
    await recordAttempt([key], false);
    return NextResponse.json({ ok: true, token: await startLead(code, b) });
  } catch (err) {
    if (err instanceof ZodError) {
      const m = err.issues[0]?.message ?? "";
      return jsonError(m && !/^(invalid|too|expected|required)/i.test(m) ? m : "Vérifiez vos réponses.", 422);
    }
    if (err instanceof PartnerFormError) return jsonError(err.message, 422);
    console.error("Page partenaire", err);
    return jsonError("Ça n'a pas fonctionné de notre côté. Réessayez dans un instant.", 500);
  }
}
